import {
  HYPARQUET_CDN,
  FZSTD_CDN,
  HYPARQUET_COMPRESSORS_CDN,
  LOCAL_FILES_MAX,
  LOCAL_FRESH_MS,
} from "./config.js";
import { ALL_SENSOR_COLS, COL_FALLBACK } from "./data.js";

const BUILT_IN_CODECS = new Set(["UNCOMPRESSED", "SNAPPY"]);
const TIME_TYPES = new Set(["TIMESTAMP_MILLIS", "TIMESTAMP_MICROS", "DATE"]);
const REMOTE_FOOTER_BYTES = 64 * 1024;
const MONTHS_KEY = "wx_months";
const STAMP_RE =
  /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(\.\d+)?)?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;

function floorMs(value, den) {
  const q = value / den;
  return Number(value % den < 0n ? q - 1n : q);
}

const PARSERS = {
  timestampFromMilliseconds: (v) => Number(v),
  timestampFromMicroseconds: (v) => floorMs(v, 1000n),
  timestampFromNanoseconds: (v) => floorMs(v, 1000000n),
  dateFromDays: (d) => Number(d) * 86400000,
};

let _lib = null;
let _zstd = null;
let _more = null;

export function warmReader() {
  if (!_lib) {
    _lib = import(HYPARQUET_CDN);
    _lib.catch(() => {
      _lib = null;
    });
  }
  return _lib;
}

function loadZstd() {
  if (!_zstd) {
    _zstd = import(FZSTD_CDN);
    _zstd.catch(() => {
      _zstd = null;
    });
  }
  return _zstd;
}

function loadMore() {
  if (!_more) {
    _more = import(HYPARQUET_COMPRESSORS_CDN);
    _more.catch(() => {
      _more = null;
    });
  }
  return _more;
}

async function compressorsFor(meta) {
  const need = new Set();
  for (const rg of meta.row_groups || []) {
    for (const c of rg.columns || []) {
      const codec = c.meta_data && c.meta_data.codec;
      if (codec && !BUILT_IN_CODECS.has(codec)) need.add(codec);
    }
  }
  if (!need.size) return undefined;
  if (need.size === 1 && need.has("ZSTD")) {
    const z = await loadZstd();
    return { ZSTD: (input, length) => z.decompress(input, new Uint8Array(length)) };
  }
  const m = await loadMore();
  return m.compressors;
}

export async function fileFrom(buf, url) {
  const lib = await warmReader();
  const meta = lib.parquetMetadata(buf, { parsers: PARSERS });
  const top = new Map();
  for (const child of lib.parquetSchema(meta).children) {
    top.set(child.element.name, child.element);
  }
  return { url: url || "", buf, meta, top, size: buf.byteLength };
}

export async function openRemote(url) {
  const head = await fetch(url, { method: "HEAD", credentials: "omit", cache: "no-cache" });
  if (!head.ok) return null;
  const size = Number(head.headers.get("Content-Length"));
  const lib = await warmReader();
  const buf = await lib.asyncBufferFromUrl({
    url,
    byteLength: Number.isFinite(size) && size > 0 ? size : undefined,
    requestInit: { credentials: "omit" },
  });
  const meta = await lib.parquetMetadataAsync(buf, {
    parsers: PARSERS,
    initialFetchSize: REMOTE_FOOTER_BYTES,
  });
  const top = new Map();
  for (const child of lib.parquetSchema(meta).children) {
    top.set(child.element.name, child.element);
  }
  return { url, buf, meta, top, size: buf.byteLength };
}

export function monthRanges(file, months) {
  if (!months || !months.size) return null;
  let list;
  try {
    list = JSON.parse(kvMeta(file)[MONTHS_KEY] || "null");
  } catch (e) {
    return null;
  }
  const groups = file.meta.row_groups || [];
  if (!Array.isArray(list) || list.length !== groups.length) return null;
  const out = [];
  let at = 0;
  for (let i = 0; i < groups.length; i++) {
    const n = Number(groups[i].num_rows);
    if (months.has(Number(list[i]))) {
      const last = out[out.length - 1];
      if (last && last[1] === at) last[1] = at + n;
      else out.push([at, at + n]);
    }
    at += n;
  }
  return out;
}

const _files = new Map();
const _jobs = new Map();

function stampOf(res, size) {
  const tag = res.headers.get("ETag");
  const modified = res.headers.get("Last-Modified");
  if (!tag && !modified) return null;
  return [tag || "", modified || "", size].join("|");
}

function keep(url, entry) {
  _files.delete(url);
  _files.set(url, entry);
  while (_files.size > LOCAL_FILES_MAX) _files.delete(_files.keys().next().value);
}

async function pull(url) {
  const held = _files.get(url);
  try {
    const res = await fetch(url, { credentials: "omit", cache: "no-cache" });
    if (!res.ok) return held ? held.file : null;
    const buf = await res.arrayBuffer();
    const stamp = stampOf(res, buf.byteLength);
    if (held && stamp !== null && held.stamp === stamp) {
      held.pulled = Date.now();
      keep(url, held);
      return held.file;
    }
    const file = await fileFrom(buf, url);
    keep(url, { file, stamp, pulled: Date.now() });
    return file;
  } catch (e) {
    void e;
    return held ? held.file : null;
  }
}

export function loadFile(url, fresh) {
  const hit = _files.get(url);
  if (hit && !fresh && Date.now() - hit.pulled <= LOCAL_FRESH_MS) {
    keep(url, hit);
    return Promise.resolve(hit.file);
  }
  const running = _jobs.get(url);
  if (running) return running;
  const job = pull(url).finally(() => {
    if (_jobs.get(url) === job) _jobs.delete(url);
  });
  _jobs.set(url, job);
  return job;
}

export function expireFiles(urls) {
  for (const u of urls || []) {
    const hit = _files.get(u);
    if (hit) hit.pulled = 0;
  }
}

export function dropFiles() {
  _files.clear();
}

export function kvMeta(file) {
  const out = {};
  for (const kv of file.meta.key_value_metadata || []) {
    if (kv && kv.key) out[kv.key] = kv.value;
  }
  return out;
}

export function columnSet(file) {
  return new Set(file.top.keys());
}

function timeKind(element) {
  if (!element) return "none";
  const ctype = element.converted_type;
  const ltype = element.logical_type && element.logical_type.type;
  if (TIME_TYPES.has(ctype) || ltype === "TIMESTAMP" || ltype === "DATE") return "ms";
  if (element.type === "INT96" && !ctype) return "ms";
  if (element.type === "BYTE_ARRAY") return "text";
  return "none";
}

function parseStamp(s) {
  const m = STAMP_RE.exec(String(s).trim());
  if (!m) return NaN;
  const frac = m[7] ? Math.floor(Number(m[7]) * 1000) : 0;
  let ms = Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4] || 0),
    Number(m[5] || 0),
    Number(m[6] || 0),
    frac
  );
  const zone = m[8];
  if (zone && zone.toUpperCase() !== "Z") {
    const sign = zone[0] === "-" ? -1 : 1;
    const digits = zone.slice(1).replace(":", "");
    const offset = Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2) || 0);
    ms -= sign * offset * 60000;
  }
  return ms;
}

function toMs(v, kind) {
  if (v === null || v === undefined) return NaN;
  if (kind === "ms") {
    if (v instanceof Date) return v.getTime();
    return Number(v);
  }
  if (kind === "text") return parseStamp(v);
  return NaN;
}

export function toFloat(v) {
  if (v === null || v === undefined) return NaN;
  let x;
  if (typeof v === "number") x = v;
  else if (typeof v === "bigint") x = Number(v);
  else if (typeof v === "boolean") x = v ? 1 : 0;
  else if (typeof v === "string") {
    const s = v.trim();
    x = s ? Number(s) : NaN;
  } else return NaN;
  const f = Math.fround(x);
  return Number.isFinite(x) && !Number.isFinite(f) ? NaN : f;
}

async function readColumns(file, names, ranges) {
  const total = Number(file.meta.num_rows);
  const spans = ranges || [[0, total]];
  const offsets = [];
  let n = 0;
  for (const [a, b] of spans) {
    offsets.push(n);
    n += b - a;
  }
  const want = Array.from(new Set(names)).filter((c) => file.top.has(c));
  const out = {};
  if (!want.length || !n) return { n, columns: out };
  const lib = await warmReader();
  const compressors = await compressorsFor(file.meta);
  const chunks = new Map();
  for (const c of want) chunks.set(c, []);
  await Promise.all(
    spans.map(([a, b], k) =>
      lib.parquetRead({
        file: file.buf,
        metadata: file.meta,
        columns: want,
        rowStart: a,
        rowEnd: b,
        compressors,
        parsers: PARSERS,
        onChunk: (chunk) => {
          const list = chunks.get(chunk.columnName);
          if (list) list.push({ chunk, k });
        },
      })
    )
  );
  for (const [c, list] of chunks) {
    if (
      list.length === 1 &&
      spans.length === 1 &&
      spans[0][0] === 0 &&
      list[0].chunk.rowStart === 0 &&
      list[0].chunk.columnData.length === n
    ) {
      out[c] = list[0].chunk.columnData;
      continue;
    }
    const arr = new Array(n);
    for (const { chunk, k } of list) {
      const data = chunk.columnData;
      const [a, b] = spans[k];
      const base = offsets[k] - a;
      const from = Math.max(a, chunk.rowStart);
      const to = Math.min(b, chunk.rowStart + data.length);
      for (let r = from; r < to; r++) arr[base + r] = data[r - chunk.rowStart];
    }
    out[c] = arr;
  }
  return { n, columns: out };
}

function canonicalMap() {
  const canonical = {};
  for (const c of ALL_SENSOR_COLS) {
    canonical[c] = c;
    for (const fb of COL_FALLBACK[c] || []) canonical[fb] = c;
  }
  return canonical;
}

export function openStation(files, station) {
  const cols = new Set();
  const live = new Set();
  const canonical = canonicalMap();
  for (const f of files) {
    for (const name of f.top.keys()) cols.add(name);
    for (const rg of f.meta.row_groups || []) {
      for (const c of rg.columns || []) {
        const md = c.meta_data;
        if (!md || !md.path_in_schema) continue;
        const canon = canonical[md.path_in_schema.join(".")];
        if (!canon) continue;
        const stats = md.statistics;
        const nulls = stats && stats.null_count !== undefined ? Number(stats.null_count) : 0;
        if (Number(md.num_values) - nulls > 0) live.add(canon);
      }
    }
  }
  const pick = {};
  for (const c of ALL_SENSOR_COLS) {
    let name = null;
    if (cols.has(c)) name = c;
    else {
      for (const fb of COL_FALLBACK[c] || []) {
        if (cols.has(fb)) {
          name = fb;
          break;
        }
      }
    }
    if (name) pick[c] = name;
  }
  const sensors = ALL_SENSOR_COLS.filter((c) => pick[c] && live.has(c));
  return {
    files,
    station,
    pick,
    columns: ["DATE_TIME_PARSED", "YEAR"].concat(sensors),
  };
}

export async function stationSeries(source, cols, limit, range) {
  const allowed = new Set(source.columns);
  const want = [];
  for (const c of cols || []) {
    if (c && allowed.has(c) && source.pick[c] && !want.includes(c)) want.push(c);
  }
  const ranged = !!range && Number.isFinite(range[0]) && Number.isFinite(range[1]);
  const lo = ranged ? Math.floor(range[0] / 1000) * 1000 : -Infinity;
  const hi = ranged ? Math.floor(range[1] / 1000) * 1000 : Infinity;
  const reads = [];
  const hitT = [];
  const hitF = [];
  const hitR = [];
  for (let fi = 0; fi < source.files.length; fi++) {
    const f = source.files[fi];
    const names = ["STATION_NAME", "DATE_TIME_PARSED"].concat(want.map((c) => source.pick[c]));
    const read = await readColumns(f, names);
    reads.push(read);
    const sn = read.columns.STATION_NAME;
    const ts = read.columns.DATE_TIME_PARSED;
    if (!sn || !ts) continue;
    const kind = timeKind(f.top.get("DATE_TIME_PARSED"));
    for (let i = 0; i < read.n; i++) {
      if (sn[i] !== source.station) continue;
      const t = toMs(ts[i], kind);
      if (ranged && !(t >= lo && t <= hi)) continue;
      hitT.push(t);
      hitF.push(fi);
      hitR.push(i);
    }
  }
  const order = new Array(hitT.length);
  for (let i = 0; i < order.length; i++) order[i] = i;
  order.sort((a, b) => {
    const x = hitT[a];
    const y = hitT[b];
    if (Number.isNaN(x)) return Number.isNaN(y) ? 0 : 1;
    if (Number.isNaN(y)) return -1;
    return x - y;
  });
  const n = Math.min(order.length, Math.floor(limit || order.length));
  const out = { n, t: new Float64Array(n) };
  for (const c of want) out[c] = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const h = order[k];
    out.t[k] = hitT[h];
    const read = reads[hitF[h]];
    const r = hitR[h];
    for (const c of want) {
      const col = read.columns[source.pick[c]];
      out[c][k] = col ? toFloat(col[r]) : NaN;
    }
  }
  out.cols = want;
  return out;
}

export async function coalescedSeries(file, have, plan, limit, ranges) {
  const names = ["DATE_TIME_PARSED"];
  for (const list of plan) for (const name of list) names.push(name);
  const read = await readColumns(file, names, ranges);
  const ts = read.columns.DATE_TIME_PARSED;
  if (!ts) return null;
  const kind = timeKind(file.top.get("DATE_TIME_PARSED"));
  const rows = [];
  const times = [];
  for (let i = 0; i < read.n && rows.length < limit; i++) {
    const t = toMs(ts[i], kind);
    if (Number.isNaN(t)) continue;
    rows.push(i);
    times.push(t);
  }
  const n = rows.length;
  if (!n) return null;
  const out = { n, t: Float64Array.from(times), cols: have };
  for (let j = 0; j < have.length; j++) {
    const sources = plan[j].map((name) => read.columns[name]).filter(Boolean);
    const arr = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const r = rows[k];
      let v = NaN;
      for (const src of sources) {
        v = toFloat(src[r]);
        if (!Number.isNaN(v)) break;
      }
      arr[k] = v;
    }
    out[have[j]] = arr;
  }
  return out;
}

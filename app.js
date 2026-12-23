const DATA_BASE = (window.WX_DATA_BASE || "./data").replace(/\/+$/, "") + "/";

const BUCKET_BASE = DATA_BASE;
const CONFIG_BASE = DATA_BASE;

const CHART_WINDOWS = [24, 48, 72, 168, 336, 720, 1440, 2160, 4380];

const MOBILE_QUERY = window.matchMedia("(max-width: 768px)");
const isMobile = () => MOBILE_QUERY.matches;

const HEIGHT_BASE_PX = 900;

const VIVID_SAT_GAIN = 1.35;

const VIVID_SAT_LIFT = 0.06;

const VIVID_SAT_MIN = 0.12;

const VIVID_FILL_GAIN = 1.5;

const VIVID_FILL_MAX = 0.5;

const VIVID_OPACITY_FLOOR = 0.85;

const vividCache = new Map();

const vividMade = new Set();

function vividParse(c) {
  const s = c.trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) {
    const h = m[1];
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), null];
  }
  m = /^#([0-9a-f]{6})$/i.exec(s);
  if (m) {
    const h = m[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), null];
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const p = m[1].split(",").map((v) => Number(v.trim()));
    if (p.length < 3 || p.slice(0, 3).some((v) => !Number.isFinite(v))) return null;
    return [p[0], p[1], p[2], p.length > 3 && Number.isFinite(p[3]) ? p[3] : null];
  }
  return null;
}

function vividColor(c, fill) {
  if (typeof c !== "string") return c;
  if (vividMade.has(c)) return c;
  const key = (fill ? "f:" : "c:") + c;
  if (vividCache.has(key)) return vividCache.get(key);
  const rgb = vividParse(c);
  let out = c;
  if (rgb) {
    const r = rgb[0] / 255;
    const g = rgb[1] / 255;
    const b = rgb[2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    let a = rgb[3];
    if (fill && a !== null && a < 0.4) a = Math.min(VIVID_FILL_MAX, a * VIVID_FILL_GAIN);
    let rr = rgb[0];
    let gg = rgb[1];
    let bb = rgb[2];
    if (sat >= VIVID_SAT_MIN && l > 0.04 && l < 0.97) {
      let h = 0;
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
      const s2 = Math.min(1, sat * VIVID_SAT_GAIN + VIVID_SAT_LIFT);
      const c2 = (1 - Math.abs(2 * l - 1)) * s2;
      const x = c2 * (1 - Math.abs(((h / 60) % 2) - 1));
      const m2 = l - c2 / 2;
      const seg = Math.floor(h / 60) % 6;
      const parts = [[c2, x, 0], [x, c2, 0], [0, c2, x], [0, x, c2], [x, 0, c2], [c2, 0, x]][seg];
      rr = Math.round((parts[0] + m2) * 255);
      gg = Math.round((parts[1] + m2) * 255);
      bb = Math.round((parts[2] + m2) * 255);
    }
    out = a === null ? `rgb(${rr}, ${gg}, ${bb})` : `rgba(${rr}, ${gg}, ${bb}, ${+a.toFixed(3)})`;
  }
  vividCache.set(key, out);
  vividMade.add(out);
  return out;
}

function vividValue(v, fill) {
  if (typeof v === "string") return vividColor(v, fill);
  if (Array.isArray(v) && v.length && v.some((x) => typeof x === "string")) {
    return v.map((x) => vividColor(x, fill));
  }
  return v;
}

function vividScale(scale) {
  if (!Array.isArray(scale)) return scale;
  return scale.map((st) => (Array.isArray(st) && st.length === 2 ? [st[0], vividColor(st[1], false)] : st));
}

function vividPart(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj;
  const out = Object.assign({}, obj);
  if ("color" in out) out.color = vividValue(out.color, false);
  if ("colorscale" in out) out.colorscale = vividScale(out.colorscale);
  if (out.line && typeof out.line === "object" && !Array.isArray(out.line)) {
    out.line = Object.assign({}, out.line);
    if ("color" in out.line) out.line.color = vividValue(out.line.color, false);
  }
  return out;
}

function vividTrace(tr) {
  if (!tr || typeof tr !== "object") return tr;
  const out = Object.assign({}, tr);
  if (out.marker) {
    out.marker = vividPart(out.marker);
    const op = out.marker && out.marker.opacity;
    if (typeof op === "number" && op > 0 && op < VIVID_OPACITY_FLOOR) {
      out.marker.opacity = Math.min(VIVID_OPACITY_FLOOR, op * VIVID_FILL_GAIN);
    }
  }
  if (out.line) out.line = vividPart(out.line);
  if ("fillcolor" in out) out.fillcolor = vividValue(out.fillcolor, true);
  if ("colorscale" in out) out.colorscale = vividScale(out.colorscale);
  return out;
}

function vividData(data) {
  return Array.isArray(data) ? data.map(vividTrace) : data;
}

function vividLayout(layout) {
  if (!layout || typeof layout !== "object") return layout;
  const out = Object.assign({}, layout);
  if (Array.isArray(out.colorway)) out.colorway = out.colorway.map((c) => vividColor(c, false));
  if (Array.isArray(out.shapes)) {
    out.shapes = out.shapes.map((sh) => {
      if (!sh || typeof sh !== "object") return sh;
      const next = Object.assign({}, sh);
      if ("fillcolor" in next) next.fillcolor = vividValue(next.fillcolor, true);
      if (next.line && typeof next.line === "object") {
        next.line = Object.assign({}, next.line);
        if ("color" in next.line) next.line.color = vividValue(next.line.color, false);
      }
      return next;
    });
  }
  return out;
}

function vividUpdate(update) {
  if (!update || typeof update !== "object") return update;
  const out = {};
  for (const k of Object.keys(update)) {
    const v = update[k];
    if (/colorscale$/i.test(k)) out[k] = Array.isArray(v) && Array.isArray(v[0]) && Array.isArray(v[0][0]) ? v.map(vividScale) : vividScale(v);
    else if (/color$/i.test(k)) out[k] = Array.isArray(v) && v.some(Array.isArray) ? v.map((x) => vividValue(x, /fillcolor$/i.test(k))) : vividValue(v, /fillcolor$/i.test(k));
    else out[k] = v;
  }
  return out;
}

function installVivid() {
  const P = window.Plotly;
  if (!P || P._wxVivid) return;
  P._wxVivid = true;
  for (const name of ["newPlot", "react"]) {
    const orig = P[name];
    if (typeof orig !== "function") continue;
    P[name] = function (gd, data, layout, config) {
      if (data && !Array.isArray(data) && typeof data === "object" && Array.isArray(data.data)) {
        const fig = Object.assign({}, data, { data: vividData(data.data), layout: vividLayout(data.layout) });
        return orig.call(this, gd, fig, layout, config);
      }
      return orig.call(this, gd, vividData(data), vividLayout(layout), config);
    };
  }
  const restyle = P.restyle;
  if (typeof restyle === "function") {
    P.restyle = function (gd, update, a, b) {
      if (typeof update === "string") {
        const fixed = vividUpdate({ [update]: a });
        return restyle.call(this, gd, update, fixed[update], b);
      }
      return restyle.call(this, gd, vividUpdate(update), a, b);
    };
  }
}

installVivid();

const HEIGHT_SCALE_MAX = 1.6;

function heightScale() {
  if (isMobile()) return 1;
  const h = window.innerHeight || 0;
  const raw = Math.min(HEIGHT_SCALE_MAX, Math.max(1, h / HEIGHT_BASE_PX));
  return Math.round(raw * 100) / 100;
}

const _taskQueue = [];

const _taskChannel =
  typeof MessageChannel === "function" ? new MessageChannel() : null;

if (_taskChannel) {
  _taskChannel.port1.onmessage = () => {
    const fn = _taskQueue.shift();
    if (fn) fn();
  };
}

function nextTask(fn) {
  if (!_taskChannel) {
    setTimeout(fn, 0);
    return;
  }
  _taskQueue.push(fn);
  _taskChannel.port2.postMessage(0);
}

function afterFrame(fn) {
  requestAnimationFrame(() => nextTask(fn));
}

function afterPaint() {
  return new Promise((resolve) => afterFrame(resolve));
}

function whenIdle(fn, timeout) {
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(fn, { timeout: timeout });
  } else {
    setTimeout(fn, 32);
  }
}

function inputPending() {
  const s = typeof navigator !== "undefined" ? navigator.scheduling : null;
  if (!s || typeof s.isInputPending !== "function") return false;
  try {
    return s.isInputPending();
  } catch (e) {
    return false;
  }
}

const PREBUILD_HOLD_MS = 1400;

const PREBUILD_RECHECK_MS = 200;

const TAB_INTENT_HOLD_MS = 700;

const FREE_IDLE_TIMEOUT_MS = 1500;

let _prebuildHoldUntil = 0;

function holdPrebuild(msAhead) {
  const until = performance.now() + (msAhead || PREBUILD_HOLD_MS);
  if (until > _prebuildHoldUntil) _prebuildHoldUntil = until;
}

const CONTROL_OPEN_MAX_MS = 15000;

let _controlOpenUntil = 0;

function controlOpen() {
  return performance.now() < _controlOpenUntil;
}

function held() {
  return controlOpen() || performance.now() < _prebuildHoldUntil;
}

function whenFree(fn) {
  const attempt = () => {
    if (controlOpen()) {
      setTimeout(attempt, PREBUILD_RECHECK_MS);
      return;
    }
    const wait = _prebuildHoldUntil - performance.now();
    if (wait > 0) {
      setTimeout(attempt, Math.min(wait + 20, PREBUILD_RECHECK_MS));
      return;
    }
    whenIdle(() => {
      if (held() || inputPending()) {
        attempt();
        return;
      }
      fn();
    }, FREE_IDLE_TIMEOUT_MS);
  };
  attempt();
}

function resolveChartWindow(hours) {
  for (const w of CHART_WINDOWS) if (w >= hours) return w;
  return null;
}

function safeFc(fcName) {
  return fcName.trim().replace(/[^A-Za-z0-9_-]/g, "_");
}

const memCache = new Map();

const memStamp = new Map();

const MEM_CACHE_MAX = 15;

const MEM_CACHE_TTL_MS = 10 * 60 * 1000;

const MEM_SWEEP_MS = 60 * 1000;

let _memSweep = 0;

function sweepMem() {
  _memSweep = 0;
  const now = Date.now();
  for (const name of Array.from(memCache.keys())) {
    if (now - (memStamp.get(name) || 0) <= MEM_CACHE_TTL_MS) continue;
    memCache.delete(name);
    memStamp.delete(name);
  }
  for (const name of Array.from(rawCache.keys())) {
    if (now - (rawStamp.get(name) || 0) > MEM_CACHE_TTL_MS) rawForget(name);
  }
  if (memCache.size || rawCache.size) scheduleMemSweep();
}

function scheduleMemSweep() {
  if (!_memSweep) _memSweep = setTimeout(sweepMem, MEM_SWEEP_MS);
}

const GL_POOL_DRAIN_MS = 5 * 1000;

function keepNothing() {
  return 0;
}

function drainGlPool() {
  const pool = window.__TYPEDARRAY_POOL;
  if (!pool || typeof pool !== "object") return;
  for (const key of Object.keys(pool)) {
    const list = pool[key];
    if (!Array.isArray(list)) continue;
    for (const bucket of list) {
      if (!Array.isArray(bucket)) continue;
      bucket.length = 0;
      if (bucket.push !== keepNothing) bucket.push = keepNothing;
    }
  }
}

setInterval(drainGlPool, GL_POOL_DRAIN_MS);

function memFresh(filename) {
  if (!memCache.has(filename)) return false;
  if (Date.now() - (memStamp.get(filename) || 0) <= MEM_CACHE_TTL_MS) return true;
  memCache.delete(filename);
  memStamp.delete(filename);
  return false;
}

function memPut(filename, data) {
  memCache.delete(filename);
  memCache.set(filename, data);
  memStamp.set(filename, Date.now());
  while (memCache.size > MEM_CACHE_MAX) {
    const oldest = memCache.keys().next().value;
    memCache.delete(oldest);
    memStamp.delete(oldest);
  }
  scheduleMemSweep();
}

const rawCache = new Map();

const rawStamp = new Map();

const RAW_CACHE_MAX = 24;

function rawForget(filename) {
  rawCache.delete(filename);
  rawStamp.delete(filename);
}

const GL_TRACE_TYPES = {
  scattergl: "scatter",
  scatterpolargl: "scatterpolar",
  heatmapgl: "heatmap",
};

function stripWebgl(bundle) {
  if (!bundle || typeof bundle !== "object" || Array.isArray(bundle)) {
    return bundle;
  }
  for (const key of Object.keys(bundle)) {
    const fig = bundle[key];
    if (!fig || typeof fig !== "object" || !Array.isArray(fig.data)) continue;
    for (const tr of fig.data) {
      if (!tr || typeof tr !== "object") continue;
      const swap = GL_TRACE_TYPES[tr.type];
      if (swap && !(tr.meta && tr.meta.keep_gl)) tr.type = swap;
    }
  }
  return bundle;
}

function timeAxis(enc) {
  const n = Math.max(0, enc.n | 0);
  const t0 = stampMs(enc.t0);
  const dt = Number(enc.dt);
  const skip = Array.isArray(enc.skip) ? enc.skip : [];
  const out = new Array(n);
  let j = 0;
  let off = 0;
  for (let i = 0; i < n; i++) {
    while (j < skip.length && skip[j] === i) {
      off += skip[j + 1];
      j += 2;
    }
    out[i] = t0 + (i + off) * dt;
  }
  return out;
}

function sharedTimeAxis(cache, enc) {
  const skip = Array.isArray(enc.skip) ? enc.skip.join(",") : "";
  const key = (enc.n | 0) + "|" + stampMs(enc.t0) + "|" + Number(enc.dt) + "|" + skip;
  const hit = cache.get(key);
  if (hit) return hit;
  const out = timeAxis(enc);
  cache.set(key, out);
  return out;
}

function unpackBundle(bundle) {
  if (!bundle || typeof bundle !== "object" || Array.isArray(bundle)) {
    return bundle;
  }
  const templates = Array.isArray(bundle._wx_templates) ? bundle._wx_templates : null;
  const arrays = Array.isArray(bundle._wx_arrays) ? bundle._wx_arrays : null;
  delete bundle._wx_templates;
  delete bundle._wx_arrays;
  const axes = new Map();
  const seen = new Map();
  for (const key of Object.keys(bundle)) {
    const fig = bundle[key];
    if (!fig || typeof fig !== "object" || !Array.isArray(fig.data)) continue;
    const layout = fig.layout;
    const tpl = layout && layout.template;
    if (tpl && typeof tpl.wx_tpl === "number") {
      if (templates && templates[tpl.wx_tpl]) layout.template = templates[tpl.wx_tpl];
      else delete layout.template;
    }
    const dated = new Set();
    for (const tr of fig.data) {
      if (!tr || typeof tr !== "object") continue;
      if (arrays) {
        for (const k of Object.keys(tr)) {
          const v = tr[k];
          if (v && typeof v === "object" && typeof v.wx_ref === "number" && arrays[v.wx_ref]) {
            tr[k] = arrays[v.wx_ref];
          }
        }
      }
      if (tr.wx_x && typeof tr.wx_x === "object") {
        tr.x = sharedTimeAxis(axes, tr.wx_x);
        delete tr.wx_x;
        dated.add(axisLayoutKey(tr.xaxis, "x"));
      }
    }
    if (layout) {
      for (const k of dated) {
        if (!layout[k] || !layout[k].type) {
          layout[k] = Object.assign({}, layout[k], { type: "date" });
        }
      }
    }
    inflateArrays(fig, seen);
  }
  return bundle;
}

function bdataArray(v) {
  if (typeof v.bdata !== "string" || typeof v.dtype !== "string") return null;
  if (v.shape !== undefined && String(v.shape).indexOf(",") >= 0) return null;
  const Ctor = TYPED_ARRAY_CTORS[v.dtype];
  if (!Ctor) return null;
  try {
    const bin = atob(v.bdata);
    if (bin.length % Ctor.BYTES_PER_ELEMENT !== 0) return null;
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Ctor(bytes.buffer);
  } catch (e) {
    return null;
  }
}

function inflateArrays(node, seen) {
  if (Array.isArray(node)) {
    const first = node.find((x) => x !== null && x !== undefined);
    if (first === undefined || typeof first !== "object") return;
  }
  for (const k of Object.keys(node)) {
    const v = node[k];
    if (!v || typeof v !== "object" || ArrayBuffer.isView(v)) continue;
    if (seen.has(v)) {
      node[k] = seen.get(v);
      continue;
    }
    const typed = Array.isArray(v) ? null : bdataArray(v);
    if (typed) {
      seen.set(v, typed);
      node[k] = typed;
      continue;
    }
    seen.set(v, v);
    inflateArrays(v, seen);
  }
}

const inflight = new Map();

function fetchBody(filename) {
  const hit = rawCache.get(filename);
  if (hit && Date.now() - (rawStamp.get(filename) || 0) <= MEM_CACHE_TTL_MS) return hit;
  const job = fetch(BUCKET_BASE + filename, { cache: "no-cache" }).then((res) =>
    res.ok ? res.text() : null
  );
  rawCache.delete(filename);
  rawCache.set(filename, job);
  rawStamp.set(filename, Date.now());
  while (rawCache.size > RAW_CACHE_MAX) rawForget(rawCache.keys().next().value);
  scheduleMemSweep();
  job.catch(() => {
    if (rawCache.get(filename) === job) rawForget(filename);
  });
  return job;
}

function warmFile(filename) {
  if (!filename) return;
  if (memFresh(filename) || inflight.has(filename) || rawCache.has(filename)) {
    return;
  }
  fetchBody(filename).catch(() => null);
}

let _dataEpoch = 0;

function fetchShared(filename, parse, onError) {
  if (memFresh(filename)) return Promise.resolve(memCache.get(filename));
  const hit = inflight.get(filename);
  if (hit) return hit;
  const epoch = _dataEpoch;
  const job = (async () => {
    try {
      const body = await fetchBody(filename);
      const data = body === null ? null : parse(body);
      if (epoch === _dataEpoch) memPut(filename, data);
      return data;
    } catch (e) {
      if (onError) onError(e);
      return null;
    } finally {
      inflight.delete(filename);
      rawForget(filename);
    }
  })();
  inflight.set(filename, job);
  return job;
}

function fetchJson(filename) {
  return fetchShared(
    filename,
    (body) => stripWebgl(unpackBundle(JSON.parse(body))),
    (e) => console.warn("fetchJson failed", filename, e)
  );
}

function fetchText(filename) {
  return fetchShared(filename, (body) => body, null);
}

function chartOfFc(name, fc) {
  const prefix = safeFc(fc) + "_";
  return name.indexOf(prefix) === 0 && /^\d+h_/.test(name.slice(prefix.length));
}

function dropOtherFcCharts(fc) {
  _dataEpoch++;
  for (const name of Array.from(memCache.keys())) {
    if (chartOfFc(name, fc)) continue;
    memCache.delete(name);
    memStamp.delete(name);
  }
  for (const name of Array.from(rawCache.keys())) {
    if (!chartOfFc(name, fc)) rawForget(name);
  }
}

function chartFile(fc, hours, suffix) {
  const w = resolveChartWindow(hours);
  return w === null ? null : `${safeFc(fc)}_${w}h_${suffix}.json`;
}

function textFile(fc, hours, suffix) {
  const w = resolveChartWindow(hours);
  return w === null ? null : `${safeFc(fc)}_${w}h_${suffix}.txt`;
}

function peekCharts(fc, hours, suffix) {
  const file = chartFile(fc, hours, suffix);
  if (file === null) return null;
  const hit = memFresh(file) ? memCache.get(file) : undefined;
  return hit && typeof hit.then !== "function" ? hit : null;
}

function loadCharts(fc, hours, suffix) {
  const file = chartFile(fc, hours, suffix);
  if (file === null) return Promise.resolve(null);
  return fetchJson(file);
}

function loadText(fc, hours, suffix) {
  const file = textFile(fc, hours, suffix);
  if (file === null) return Promise.resolve(null);
  return fetchText(file);
}

async function loadInsights(fc, hours, tab) {
  const suffix = `insights_${tab}`;
  const payload = await loadCharts(fc, hours, suffix);
  if (payload && !Array.isArray(payload) && typeof payload.text === "string") {
    return { text: payload.text, rows: Array.isArray(payload.rows) ? payload.rows : [] };
  }
  if (Array.isArray(payload)) {
    return { text: await loadText(fc, hours, suffix), rows: payload };
  }
  return { text: null, rows: null };
}

async function extractDateRange(fc, hours) {
  for (const suffix of ["data", "rh", "wind", "temp", "rn1", "power"]) {
    const c = await loadCharts(fc, hours, suffix);
    if (!c) continue;
    if (c._date_min && c._date_max) return [c._date_min, c._date_max];
  }
  return [null, null];
}

function el(tag, className, html) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (html !== undefined) n.innerHTML = html;
  return n;
}

function deepClone(obj) {
  if (typeof structuredClone === "function") {
    try { return structuredClone(obj); } catch (e) {}
  }
  return JSON.parse(JSON.stringify(obj));
}

const TYPED_ARRAY_CTORS = {
  f8: Float64Array,
  f4: Float32Array,
  i4: Int32Array,
  u4: Uint32Array,
  i2: Int16Array,
  u2: Uint16Array,
  i1: Int8Array,
  u1: Uint8Array,
};

function decodeArray(v) {
  if (Array.isArray(v)) return v;
  if (ArrayBuffer.isView(v)) return Array.from(v);
  if (!v || typeof v !== "object") return null;
  if (typeof v.bdata !== "string" || typeof v.dtype !== "string") return null;
  if (v.shape !== undefined && String(v.shape).indexOf(",") >= 0) return null;
  const Ctor = TYPED_ARRAY_CTORS[v.dtype];
  if (!Ctor) return null;
  try {
    const bin = atob(v.bdata);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (bytes.byteLength % Ctor.BYTES_PER_ELEMENT !== 0) return null;
    return Array.from(new Ctor(bytes.buffer, 0, bytes.byteLength / Ctor.BYTES_PER_ELEMENT));
  } catch (e) {
    return null;
  }
}

function isHeatmap(tr) {
  return !!tr && (tr.type === "heatmap" || tr.type === "heatmapgl");
}

function hoverStation(s) {
  if (typeof s !== "string") return null;
  const m = /^<b>(.*?)<\/b>/.exec(s);
  return m ? m[1].trim() : null;
}

function traceStationLabels(tr) {
  if (!tr || isHeatmap(tr)) return null;
  const txt = decodeArray(tr.text) || decodeArray(tr.hovertext);
  if (!txt || !txt.length) return null;
  const labels = txt.map(hoverStation);
  return labels.some(Boolean) ? labels : null;
}

function heatmapStationRows(tr) {
  const y = decodeArray(tr.y);
  if (!y || !y.length) return null;
  return y.every(v => typeof v === "string") ? y : null;
}

function heatmapDefaultRows(tr) {
  if (!tr || !tr.meta || typeof tr.meta !== "object") return null;
  const rows = tr.meta.default_rows;
  if (!Array.isArray(rows) || !rows.length) return null;
  return rows.every(v => typeof v === "string") ? rows : null;
}

function pointArray(v, n) {
  if (v === undefined || v === null) return { skip: true };
  if (Array.isArray(v)) {
    return v.length === n ? { arr: v } : { abort: true };
  }
  if (typeof v === "object") {
    if (typeof v.bdata !== "string" && !ArrayBuffer.isView(v)) return { skip: true };
    const arr = decodeArray(v);
    if (!arr || arr.length !== n) return { abort: true };
    return { arr: arr };
  }
  return { skip: true };
}

function filterPointTrace(tr, sel) {
  const labels = traceStationLabels(tr);
  if (!labels) return tr;
  const n = labels.length;
  const keep = labels.map(s => !!s && sel.has(s));
  if (keep.every(Boolean)) return tr;

  const take = (arr) => arr.filter((_v, i) => keep[i]);
  const out = Object.assign({}, tr);

  for (const key of ["x", "y", "z", "text", "hovertext", "customdata", "ids"]) {
    const res = pointArray(tr[key], n);
    if (res.abort) return tr;
    if (res.arr) out[key] = take(res.arr);
  }

  if (tr.marker && typeof tr.marker === "object") {
    const marker = Object.assign({}, tr.marker);
    for (const key of ["color", "size", "opacity", "symbol"]) {
      const res = pointArray(marker[key], n);
      if (res.abort) return tr;
      if (res.arr) marker[key] = take(res.arr);
    }
    if (marker.line && typeof marker.line === "object") {
      const line = Object.assign({}, marker.line);
      for (const key of ["color", "width"]) {
        const res = pointArray(line[key], n);
        if (res.abort) return tr;
        if (res.arr) line[key] = take(res.arr);
      }
      marker.line = line;
    }
    out.marker = marker;
  }
  return out;
}

function filterHeatmapTrace(tr, sel) {
  const rows = heatmapStationRows(tr);
  if (!rows) return { trace: tr, rows: null };
  const keep = rows.map(s => sel.has(s));
  const kept = rows.filter((_v, i) => keep[i]);
  if (kept.length === rows.length) return { trace: tr, rows: kept };

  const out = Object.assign({}, tr, { y: kept });
  for (const key of ["z", "text", "hovertext", "customdata"]) {
    const v = tr[key];
    if (v === undefined || v === null) continue;
    if (!Array.isArray(v) || v.length !== rows.length) return { trace: tr, rows: null };
    out[key] = v.filter((_v, i) => keep[i]);
  }
  return { trace: out, rows: kept };
}

function axisLayoutKey(ref, kind) {
  const id = typeof ref === "string" && ref ? ref : kind;
  return (kind === "x" ? "xaxis" : "yaxis") + id.slice(1);
}

const FOCUS_VEIL = "rgba(255,255,255,0.35)";

const FOCUS_INK = "#000000";

const FOCUS_EDGE = "#2d2d2d";

const FOCUS_THICK = [-2, -1, 0, 1, 2];

const FOCUS_THICK_STEP = 0.004;

function focusKeyOf(v) {
  if (v === null || v === undefined) return "";
  return neighbourKey(String(v).replace(/<[^>]*>/g, "").replace(/\s*\(\d+\)\s*$/, ""));
}

function focusAxisPairs(data) {
  const pairs = new Map();
  for (const tr of data) {
    if (!tr) continue;
    const xa = typeof tr.xaxis === "string" && tr.xaxis ? tr.xaxis : "x";
    const ya = typeof tr.yaxis === "string" && tr.yaxis ? tr.yaxis : "y";
    if (!pairs.has(xa)) pairs.set(xa, ya);
    if (!pairs.has(ya)) pairs.set(ya, xa);
  }
  return pairs;
}

function focusCategories(data, layout) {
  const out = new Map();
  const add = (id, cats, positions, explicit) => {
    if (!cats || !cats.length || out.has(id)) return;
    out.set(id, { cats: cats, positions: positions, explicit: explicit });
  };
  for (const key of Object.keys(layout)) {
    const m = /^([xy])axis(\d*)$/.exec(key);
    const ax = layout[key];
    if (!m || !ax || typeof ax !== "object") continue;
    const id = m[1] + m[2];
    const arr = decodeArray(ax.categoryarray);
    if (ax.categoryorder === "array" && arr && arr.length && arr.every((v) => typeof v === "string")) {
      add(id, arr.slice(), arr.map((_v, i) => i), true);
      continue;
    }
    const vals = decodeArray(ax.tickvals);
    const text = decodeArray(ax.ticktext);
    if (vals && text && vals.length === text.length && vals.every((v) => Number.isFinite(Number(v)))) {
      add(id, Array.from(text, String), Array.from(vals, Number), false);
    }
  }
  const seen = new Map();
  for (const tr of data) {
    if (!tr || tr.type === "parcoords") continue;
    for (const letter of ["x", "y"]) {
      const id = typeof tr[letter + "axis"] === "string" && tr[letter + "axis"] ? tr[letter + "axis"] : letter;
      if (out.has(id)) continue;
      const vals = decodeArray(tr[letter]);
      if (!vals || !vals.length || !vals.every((v) => typeof v === "string")) continue;
      if (vals.some((v) => /^\d{4}-\d{2}-\d{2}/.test(v))) continue;
      if (!seen.has(id)) seen.set(id, []);
      const list = seen.get(id);
      for (const v of vals) if (list.indexOf(v) < 0) list.push(v);
    }
  }
  for (const [id, list] of seen) add(id, list, list.map((_v, i) => i), false);
  return out;
}

function subsetValue(v, keep, n) {
  if (Array.isArray(v)) return v.length === n ? v.filter((_x, i) => keep[i]) : v;
  if (v && typeof v === "object" && (typeof v.bdata === "string" || ArrayBuffer.isView(v))) {
    const arr = decodeArray(v);
    return arr && arr.length === n ? Array.from(arr).filter((_x, i) => keep[i]) : v;
  }
  return v;
}

function subsetTrace(tr, keep) {
  const n = keep.length;
  const out = {};
  for (const key of Object.keys(tr)) {
    const v = tr[key];
    if (key === "marker" || key === "line") {
      if (v && typeof v === "object") {
        const sub = {};
        for (const sk of Object.keys(v)) {
          const sv = v[sk];
          if (sk === "line" && sv && typeof sv === "object" && !Array.isArray(sv)) {
            const inner = {};
            for (const ik of Object.keys(sv)) inner[ik] = subsetValue(sv[ik], keep, n);
            sub[sk] = inner;
          } else {
            sub[sk] = subsetValue(sv, keep, n);
          }
        }
        out[key] = sub;
      } else {
        out[key] = v;
      }
      continue;
    }
    out[key] = subsetValue(v, keep, n);
  }
  return out;
}

function strongFill(color) {
  const m = /^rgba\(([^)]+)\)$/i.exec(String(color || "").trim());
  if (!m) return color;
  const p = m[1].split(",").map((s) => s.trim());
  const a = Math.min(1, Math.max(Number(p[3]) || 0, 0.2) * 2.2);
  return `rgba(${p[0]}, ${p[1]}, ${p[2]}, ${a})`;
}

function boldTrace(tr, overlay) {
  const out = Object.assign({}, tr);
  if (overlay) {
    out.showlegend = false;
    out.hoverinfo = "skip";
    delete out.hovertemplate;
  }
  const type = tr.type || "scatter";
  if (type === "box") {
    const line = Object.assign({}, tr.line);
    const w = Number(line.width);
    line.width = Math.max(2.6, (Number.isFinite(w) ? w : 2) * 2.2);
    out.line = line;
    if (tr.fillcolor) out.fillcolor = strongFill(tr.fillcolor);
    return out;
  }
  if (type === "bar") {
    const marker = Object.assign({}, tr.marker);
    marker.line = Object.assign({}, marker.line, { width: 2, color: FOCUS_EDGE });
    out.marker = marker;
    return out;
  }
  const mode = String(tr.mode || "markers");
  if (mode.indexOf("lines") >= 0 && tr.line && typeof tr.line === "object") {
    const w = Number(tr.line.width);
    out.line = Object.assign({}, tr.line, { width: (Number.isFinite(w) ? w : 2) * 2 });
  }
  if (tr.marker && typeof tr.marker === "object") {
    const marker = Object.assign({}, tr.marker);
    if (typeof marker.opacity === "number") marker.opacity = 1;
    const edge = marker.line && typeof marker.line === "object" ? Number(marker.line.width) : 0;
    if (Number.isFinite(edge) && edge > 0) {
      marker.line = Object.assign({}, marker.line, { width: edge * 2 });
    }
    out.marker = marker;
  }
  return out;
}

function thickParcoords(tr, dims, row) {
  const n = decodeArray(dims[0].values).length;
  const extra = FOCUS_THICK.length;
  const outDims = dims.map((d) => {
    const vals = Array.from(decodeArray(d.values) || []);
    if (vals.length !== n) return d;
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of vals) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const range = Array.isArray(d.range) && d.range.length === 2 ? d.range : [lo, hi];
    const step = (Number(range[1]) - Number(range[0])) * FOCUS_THICK_STEP || FOCUS_THICK_STEP;
    const base = vals[row];
    const next = Object.assign({}, d, {
      values: vals.concat(FOCUS_THICK.map((k) => base + k * step)),
    });
    delete next.constraintrange;
    return next;
  });
  const line = Object.assign({}, tr.line);
  const raw = decodeArray(line.color);
  let colors;
  let cmin;
  let cmax;
  let scale;
  if (raw && raw.length === n) {
    colors = Array.from(raw);
    cmin = Number.isFinite(Number(line.cmin)) ? Number(line.cmin) : Math.min(...colors);
    cmax = Number.isFinite(Number(line.cmax)) ? Number(line.cmax) : Math.max(...colors);
    const base = Array.isArray(line.colorscale) ? line.colorscale : [[0, FOCUS_EDGE], [1, FOCUS_EDGE]];
    scale = line.reversescale ? base.map(([p, c]) => [1 - p, c]).reverse() : base;
  } else {
    const flat = typeof line.color === "string" ? line.color : FOCUS_EDGE;
    colors = new Array(n).fill(0);
    cmin = 0;
    cmax = 1;
    scale = [[0, flat], [1, flat]];
  }
  const span = cmax - cmin || 1;
  const top = cmax + span * 0.1;
  const f = (cmax - cmin) / (top - cmin);
  const remapped = scale.map(([p, c]) => [Number(p) * f, c]);
  remapped.push([Math.min(1, f + 1e-6), FOCUS_INK]);
  remapped.push([1, FOCUS_INK]);
  line.color = colors.concat(new Array(extra).fill(top));
  line.colorscale = remapped;
  line.cmin = cmin;
  line.cmax = top;
  line.reversescale = false;
  line.showscale = false;
  return Object.assign({}, tr, { dimensions: outDims, line: line });
}

function focusFigure(data, layout, key) {
  const src = Array.isArray(data) ? data : [];
  const lay = layout || {};
  if (!key) return { present: false, data: src, layout: lay };
  const cats = focusCategories(src, lay);
  const pairs = focusAxisPairs(src);
  const hits = new Map();
  const shapes = [];
  const axisPatch = {};
  for (const [id, info] of cats) {
    const at = [];
    info.cats.forEach((c, i) => {
      if (focusKeyOf(c) === key) at.push(info.positions[i]);
    });
    if (!at.length) continue;
    hits.set(id, new Set(at));
    const lo = Math.min(...info.positions);
    const hi = Math.max(...info.positions);
    const p0 = Math.min(...at);
    const p1 = Math.max(...at);
    const letter = id.charAt(0);
    const other = pairs.get(id) || (letter === "x" ? "y" : "x");
    const band = (a, b) => {
      if (!(b > a)) return;
      const rect = { type: "rect", layer: "above", fillcolor: FOCUS_VEIL, line: { width: 0 } };
      if (letter === "x") {
        Object.assign(rect, { xref: id, x0: a, x1: b, yref: other + " domain", y0: 0, y1: 1 });
      } else {
        Object.assign(rect, { yref: id, y0: a, y1: b, xref: other + " domain", x0: 0, x1: 1 });
      }
      shapes.push(rect);
    };
    band(lo - 0.5, p0 - 0.5);
    band(p1 + 0.5, hi + 0.5);
    const akey = (letter === "x" ? "xaxis" : "yaxis") + id.slice(1);
    const ax = Object.assign({}, lay[akey]);
    const bold = (t) =>
      focusKeyOf(t) === key
        ? '<span style="color:' + FOCUS_INK + '"><b>' + String(t) + "</b></span>"
        : String(t);
    const own = decodeArray(ax.ticktext);
    if (!info.explicit && own && own.length) {
      ax.ticktext = Array.from(own, bold);
    } else {
      ax.tickmode = "array";
      ax.tickvals = info.cats.slice();
      ax.ticktext = info.cats.map(bold);
    }
    axisPatch[akey] = ax;
  }
  let present = hits.size > 0;
  const out = [];
  const overlays = [];
  const missed = [];
  const missedAxes = new Set();
  for (const tr of src) {
    if (!tr) {
      out.push(tr);
      continue;
    }
    if (tr.type === "parcoords" && Array.isArray(tr.dimensions)) {
      let row = -1;
      for (const d of tr.dimensions) {
        const text = d && decodeArray(d.ticktext);
        const vals = d && decodeArray(d.tickvals);
        const values = d && decodeArray(d.values);
        if (!text || !vals || !values || text.length !== vals.length) continue;
        const i = Array.from(text).findIndex((t) => focusKeyOf(t) === key);
        if (i < 0) continue;
        const v = Number(vals[i]);
        row = Array.from(values).findIndex((x) => Number(x) === v);
        break;
      }
      if (row >= 0) {
        present = true;
        out.push(thickParcoords(tr, tr.dimensions, row));
      } else {
        out.push(tr);
      }
      continue;
    }
    const xa = typeof tr.xaxis === "string" && tr.xaxis ? tr.xaxis : "x";
    const ya = typeof tr.yaxis === "string" && tr.yaxis ? tr.yaxis : "y";
    const flat = /3d$/.test(String(tr.type || ""));
    const onAxis = flat ? null : hits.has(xa) ? "x" : hits.has(ya) ? "y" : null;
    if (onAxis) {
      out.push(tr);
      if (isHeatmap(tr)) continue;
      const vals = decodeArray(tr[onAxis]);
      const wanted = hits.get(onAxis === "x" ? xa : ya);
      if (!vals || !vals.length) continue;
      const keep = Array.from(vals, (v) =>
        typeof v === "string" ? focusKeyOf(v) === key : wanted.has(Number(v))
      );
      if (!keep.some(Boolean)) continue;
      overlays.push(boldTrace(subsetTrace(tr, keep), true));
      continue;
    }
    if (isHeatmap(tr)) {
      if (heatmapStationRows(tr)) {
        missed.push(out.length);
        missedAxes.add(ya);
      }
      out.push(tr);
      continue;
    }
    const labels = traceStationLabels(tr);
    if (!labels) {
      out.push(tr);
      continue;
    }
    const keep = labels.map((s) => !!s && focusKeyOf(s) === key);
    if (!keep.some(Boolean)) continue;
    if (!(tr.meta && tr.meta.wxContext)) present = true;
    out.push(boldTrace(keep.every(Boolean) ? tr : subsetTrace(tr, keep), false));
  }
  if (present) {
    for (const i of missed) {
      out[i] = Object.assign({}, out[i], { opacity: 0, hoverinfo: "skip", showscale: false });
      delete out[i].text;
      delete out[i].texttemplate;
      delete out[i].hovertemplate;
    }
    for (const id of missedAxes) {
      const akey = "yaxis" + id.slice(1);
      axisPatch[akey] = Object.assign({}, lay[akey], axisPatch[akey], { showticklabels: false });
    }
  }
  const outLayout = Object.assign({}, lay, axisPatch);
  if (shapes.length) outLayout.shapes = (Array.isArray(lay.shapes) ? lay.shapes : []).concat(shapes);
  return { present: present, data: out.concat(overlays), layout: outLayout };
}

function stationAxisLike(cats) {
  if (!cats || !cats.length) return false;
  let known = 0;
  for (const c of cats) {
    const name = String(c).replace(/<[^>]*>/g, "").replace(/\s*\(\d+\)\s*$/, "").trim();
    if (stationCoord(name)) known++;
  }
  return known * 2 >= cats.length;
}

function blankFigure(data, layout, text, station) {
  const label = station ? "<b>" + String(station) + "</b>" : "";
  const out = (Array.isArray(data) ? data : []).map((tr) => {
    if (!tr || typeof tr !== "object") return tr;
    const next = Object.assign({}, tr, { opacity: 0, hoverinfo: "skip", showlegend: false, showscale: false });
    delete next.hovertemplate;
    delete next.text;
    delete next.texttemplate;
    if (next.type === "parcoords") {
      next.line = { color: [], showscale: false };
      if (Array.isArray(next.dimensions)) {
        next.dimensions = next.dimensions.map((d) => {
          if (!d) return d;
          const vals = Array.from(decodeArray(d.values) || []).filter((v) => Number.isFinite(Number(v)));
          const lo = vals.length ? Math.min(...vals) : 0;
          const hi = vals.length ? Math.max(...vals) : 1;
          const dim = Object.assign({}, d, {
            values: [],
            range: Array.isArray(d.range) && d.range.length === 2 ? d.range : [lo, hi === lo ? lo + 1 : hi],
          });
          delete dim.constraintrange;
          const text = decodeArray(d.ticktext);
          const ticks = decodeArray(d.tickvals);
          if (station && text && ticks && text.length && stationAxisLike(Array.from(text))) {
            dim.tickvals = [ticks[Math.floor(ticks.length / 2)]];
            dim.ticktext = [String(station)];
          }
          return dim;
        });
      }
    }
    if (next.marker && typeof next.marker === "object") {
      next.marker = Object.assign({}, next.marker, { showscale: false });
    }
    return next;
  });
  const lay = Object.assign({}, layout || {});
  lay.showlegend = false;
  const cards = new Set();
  for (const tr of Array.isArray(data) ? data : []) {
    if (!tr || !isHeatmap(tr)) continue;
    const xs = decodeArray(tr.x);
    if (!xs || !xs.length || !xs.every((v) => typeof v === "string") || xs.some((v) => /^\d{4}-\d{2}-\d{2}/.test(v))) continue;
    cards.add(typeof tr.yaxis === "string" && tr.yaxis ? tr.yaxis : "y");
  }
  if (label && lay.meta && lay.meta.wxSkeleton) {
    lay.yaxis = Object.assign({}, lay.yaxis, { tickmode: "array", tickvals: [0], ticktext: [label] });
  }
  if (label) {
    for (const [id, info] of focusCategories(Array.isArray(data) ? data : [], layout || {})) {
      if (!stationAxisLike(info.cats)) continue;
      const akey = (id.charAt(0) === "x" ? "xaxis" : "yaxis") + id.slice(1);
      if (cards.has(id)) {
        lay[akey] = Object.assign({}, lay[akey], { showticklabels: false });
        continue;
      }
      const mid = Math.floor(info.cats.length / 2);
      const at = Number(info.positions[mid]);
      lay[akey] = Object.assign({}, lay[akey], {
        range: [at - 0.5, at + 0.5],
        autorange: false,
        tickmode: "array",
        tickvals: [decodeArray((layout || {})[akey] && layout[akey].ticktext) && !info.explicit ? info.positions[mid] : info.cats[mid]],
        ticktext: [label],
      });
    }
  }
  for (const akey of Object.keys(lay)) {
    if (!/^[xy]axis\d*$/.test(akey)) continue;
    const ax = lay[akey];
    if (!ax || typeof ax !== "object" || Array.isArray(ax.range) || ax.type === "date") continue;
    const ticks = decodeArray(ax.tickvals);
    if (!ticks || ticks.length < 2 || !Array.from(ticks).every((v) => Number.isFinite(Number(v)))) continue;
    const nums = Array.from(ticks, Number);
    lay[akey] = Object.assign({}, ax, { range: [Math.min(...nums), Math.max(...nums)], autorange: false });
  }
  const centred = (a) =>
    a && a.xref === "paper" && a.yref === "paper" && Number(a.x) === 0.5 && Number(a.y) === 0.5;
  lay.annotations = (Array.isArray(lay.annotations) ? lay.annotations.filter((a) => !centred(a)) : []).concat([{
    text: text,
    xref: "paper",
    yref: "paper",
    x: 0.5,
    y: 0.5,
    xanchor: "center",
    yanchor: "middle",
    showarrow: false,
    font: { size: 13, color: "#474543" },
    bgcolor: "rgba(255,255,255,0.9)",
  }]);
  return { data: out, layout: lay };
}

function withFocusRows(defaults, rows, focus) {
  if (!defaults) return null;
  if (!focus || !rows) return defaults;
  const extra = rows.filter((r) => focusKeyOf(r) === focus && defaults.indexOf(r) < 0);
  return extra.length ? defaults.concat(extra) : defaults;
}

function applyStationFilter(fig, sel, focus) {
  const data = (fig && fig.data) || [];
  const layout = (fig && fig.layout) || {};
  const active = sel && sel.size ? sel : null;
  const hasDefaults = data.some(tr => isHeatmap(tr) && heatmapDefaultRows(tr));
  if (!active && !hasDefaults) return { data: data, layout: layout };

  const outData = [];
  const axisPatch = {};

  for (const tr of data) {
    if (isHeatmap(tr)) {
      const rows = heatmapStationRows(tr);
      const defaults = heatmapDefaultRows(tr);
      if (!rows || (!active && !defaults)) {
        outData.push(tr);
        continue;
      }
      const keepSet = active || new Set(withFocusRows(defaults, rows, focus));
      const res = filterHeatmapTrace(tr, keepSet);
      if (!res.rows) {
        outData.push(tr);
        continue;
      }
      const ykey = axisLayoutKey(tr.yaxis, "y");
      const xkey = axisLayoutKey(tr.xaxis, "x");
      if (!res.rows.length) {
        axisPatch[ykey] = Object.assign({}, layout[ykey], { visible: false });
        axisPatch[xkey] = Object.assign({}, layout[xkey], { visible: false });
        continue;
      }
      outData.push(res.trace);
      if (layout[ykey] && Array.isArray(layout[ykey].categoryarray)) {
        axisPatch[ykey] = Object.assign({}, layout[ykey], { categoryarray: res.rows });
      }
      continue;
    }
    outData.push(active ? filterPointTrace(tr, active) : tr);
  }

  const outLayout = Object.keys(axisPatch).length
    ? Object.assign({}, layout, axisPatch)
    : layout;

  return { data: outData, layout: outLayout };
}

function ensureStationFilterStyles() {
  if (document.getElementById("wx-stnf-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-stnf-styles";
  st.textContent = [
    ".wx-stnf{position:relative;display:flex;justify-content:flex-end;align-items:center;",
    "z-index:1;}",
    ".wx-stnf.open{z-index:1100;}",
    ".wx-stnf-inline{height:18px;margin:0 0 -4px 0;}",
    ".wx-stnf-float{position:absolute;top:14px;right:8px;}",
    ".wx-stnf-btn{font-family:inherit;font-size:12px;font-weight:400;",
    "color:var(--text-muted);background:transparent;border:none;border-radius:0;",
    "padding:0;cursor:pointer;display:inline-flex;align-items:center;gap:4px;",
    "max-width:100%;line-height:1.4;}",
    ".wx-stnf-btn:hover{color:var(--text);}",
    ".wx-stnf-btn.on{color:var(--text);}",
    ".wx-stnf-btn > span:first-child{overflow:hidden;text-overflow:ellipsis;",
    "white-space:nowrap;max-width:190px;}",
    ".wx-stnf-btn .caret{display:inline-flex;flex:0 0 auto;opacity:.75;}",
    ".wx-stnf-btn .caret svg{width:10px;height:10px;fill:none;stroke:currentColor;",
    "stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;",
    "transition:transform .15s ease;}",
    ".wx-stnf.open .wx-stnf-btn .caret svg{transform:rotate(180deg);}",
    ".wx-stnf-menu{position:absolute;top:calc(100% + 5px);right:0;width:220px;z-index:1100;",
    "background:var(--surface);border:1px solid var(--line);border-radius:4px;",
    "box-shadow:var(--shadow-float);padding:5px;display:none;}",
    ".wx-stnf-menu.open{display:block;}",
    ".wx-stnf-menu .wx-stnf-search{width:100%;box-sizing:border-box;font-family:inherit;",
    "font-size:12px;line-height:1.4;color:var(--text);background:transparent;",
    "border:none;border-bottom:1px solid var(--grid);border-radius:0;",
    "padding:3px 6px 6px 6px;margin:0 0 5px 0;}",
    ".wx-stnf-menu .wx-stnf-search::placeholder{color:var(--text-muted);opacity:.6;}",
    ".wx-stnf-menu .wx-stnf-search:focus{outline:none;",
    "border-bottom-color:var(--line);}",
    ".wx-stnf-list{max-height:210px;overflow-y:auto;margin-top:3px;}",
    ".wx-stnf-opt{padding:5px 6px;border-radius:3px;font-size:12px;font-weight:400;",
    "color:var(--text-muted);cursor:pointer;white-space:nowrap;overflow:hidden;",
    "text-overflow:ellipsis;}",
    ".wx-stnf-opt:hover{background:var(--bg);color:var(--text);}",
    ".wx-stnf-opt.sel{color:var(--text);font-weight:400;background:var(--hover);}",
    ".wx-stnf-opt.dis{opacity:.38;cursor:default;}",
    ".wx-stnf-opt.dis:hover{background:transparent;color:var(--text-muted);}",
    ".wx-stnf-sep{height:1px;background:var(--line);margin:5px 2px;}",
    ".wx-stnf-none{padding:6px;font-size:12px;color:var(--text-muted);}",
    "@media (max-width:768px){.wx-stnf-menu{width:210px;}",
    ".wx-stnf-menu .wx-stnf-search{font-size:16px;}.wx-stnf-opt{padding:8px 6px;}",
    ".wx-stnf-btn > span:first-child{max-width:130px;}}",
  ].join("");
  document.head.appendChild(st);
}

function captureView(plotDiv) {
  const full = plotDiv && plotDiv._fullLayout;
  if (!full) return null;

  const skip = new Set();
  for (const tr of plotDiv.data || []) {
    if (!isHeatmap(tr)) continue;
    skip.add(axisLayoutKey(tr.xaxis, "x"));
    skip.add(axisLayoutKey(tr.yaxis, "y"));
  }

  const view = {};
  for (const key of Object.keys(full)) {
    if (/^[xy]axis\d*$/.test(key)) {
      const ax = full[key];
      if (!ax || skip.has(key) || ax.type === "category") continue;
      if (!Array.isArray(ax.range)) continue;
      view[key] = { range: ax.range.slice(), autorange: false };
    } else if (/^scene\d*$/.test(key)) {
      const sc = full[key];
      if (!sc) continue;
      const patch = {};
      if (sc.camera) patch.camera = deepClone(sc.camera);
      for (const ak of ["xaxis", "yaxis", "zaxis"]) {
        const a = sc[ak];
        if (a && Array.isArray(a.range) && a.type !== "category") {
          patch[ak] = { range: a.range.slice(), autorange: false };
        }
      }
      if (Object.keys(patch).length) view[key] = patch;
    }
  }
  return Object.keys(view).length ? view : null;
}

function mergeView(layout, view) {
  if (!view) return layout;
  const out = Object.assign({}, layout);
  for (const key of Object.keys(view)) {
    const patch = view[key];
    if (/^scene\d*$/.test(key)) {
      const scene = Object.assign({}, out[key]);
      for (const pk of Object.keys(patch)) {
        scene[pk] = (pk === "xaxis" || pk === "yaxis" || pk === "zaxis")
          ? Object.assign({}, scene[pk], patch[pk])
          : patch[pk];
      }
      out[key] = scene;
    } else {
      out[key] = Object.assign({}, out[key], patch);
    }
  }
  return out;
}

const NEIGHBOUR_SHOW = "Show neighbours";

const NEIGHBOUR_PALETTE = [
  "#332288", "#88ccee", "#44aa99", "#117733",
  "#999933", "#ddcc77", "#cc6677", "#882255",
];

const NEIGHBOUR_LINE_WIDTH = 1.3;

const NEIGHBOUR_LINE_OPACITY = 0.9;

const NEIGHBOUR_MUTED_OPACITY = 0.55;

const OVERLAY_FOCUS_COLOR = "#2d2d2d";

const HIST_LINE_COLOR = "#2d2d2d";

const OVERLAY_FOCUS_WIDTH = 2.2;

const NEIGHBOUR_OVERLAY_ROWS = 1;

const NEIGHBOUR_LEGEND_MARGIN = 24;

const NEIGHBOUR_LEGEND_COLS = 5;

const NEIGHBOUR_LEGEND_ROW_PX = 16;

const OVERLAY_LABEL = "Overlay";

const CUMULATIVE_LABEL = "Cumulative";

const CUMULATIVE_HOVER_RE = /(<\/b><br>[A-Za-z0-9_]+):/;

const CHECK_ICON =
  '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">' +
  '<path d="M2.4 6.3 4.8 8.7 9.6 3.5"/></svg>';

const DETAIL_HOVER_TIME = "%m-%d %H:%M";

const DETAIL_HOVER_BG = "white";

const DETAIL_HOVER_BORDER = "#d8d8d8";

const DETAIL_HOVER_TEXT = "#2d2d2d";

const DETAIL_FONT_SIZE = 11;

const DETAIL_FONT_COLOR = "#474543";

function applyDetailHoverStyle(layout) {
  if (!layout) return layout;
  layout.hovermode = "x unified";
  layout.hoverlabel = {
    bgcolor: DETAIL_HOVER_BG,
    bordercolor: DETAIL_HOVER_BORDER,
    font: { color: DETAIL_HOVER_TEXT },
    align: "left",
  };
  layout.font = Object.assign({}, layout.font, {
    size: DETAIL_FONT_SIZE,
    color: DETAIL_FONT_COLOR,
  });
  for (const key of Object.keys(layout)) {
    if (!/^xaxis\d*$/.test(key)) continue;
    const ax = layout[key];
    if (ax) ax.hoverformat = DETAIL_HOVER_TIME;
  }
  return layout;
}

let _nbGroups = null;

function neighbourKey(name) {
  return String(name == null ? "" : name)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

let _nbCoords = null;

let _nbWarm = null;

function warmNeighbours(done) {
  if (_nbGroups && _nbCoords) {
    if (typeof done === "function") done();
    return;
  }
  if (!_nbWarm) {
    _nbWarm = detailModule()
      .then((m) =>
        Promise.all([
          typeof m.neighbourGroups === "function" ? m.neighbourGroups() : null,
          typeof m.stationCoords === "function" ? m.stationCoords() : null,
        ])
      )
      .then(([map, coords]) => {
        if (map && map.size) _nbGroups = map;
        if (coords && coords.size) _nbCoords = coords;
      })
      .catch(() => {})
      .then(() => {
        _nbWarm = null;
      });
  }
  if (typeof done === "function") _nbWarm.then(done, done);
}

function stationCoord(name) {
  if (!_nbCoords || !name) return null;
  return _nbCoords.get(neighbourKey(name)) || null;
}

function neighboursFor(station, pool) {
  if (!_nbGroups || !station || !pool || !pool.length) return [];
  const ranked = _nbGroups.get(neighbourKey(station));
  if (!ranked || !ranked.length) return [];
  const index = new Map();
  for (const name of pool) {
    const key = neighbourKey(name);
    if (key && !index.has(key)) index.set(key, name);
  }
  const out = [];
  for (const name of ranked) {
    const hit = index.get(neighbourKey(name));
    if (hit) {
      if (out.indexOf(hit) < 0) out.push(hit);
      continue;
    }
    const at = stationCoord(name);
    const far = at && at.fc ? at.name || name : null;
    if (far && out.indexOf(far) < 0) out.push(far);
  }
  return out;
}

function nearbyStations() {
  if (!_nbCoords) return [];
  const out = [];
  for (const at of _nbCoords.values()) {
    if (!at || !at.name || !at.fc || at.enabled === false) continue;
    out.push(at);
  }
  return out;
}

const FC_INITIALS = {
  "Kamloops Fire Centre": "KFC",
  "Northwest Fire Centre": "NWFC",
  "Cariboo Fire Centre": "CaFC",
  "Coastal Fire Centre": "CoFC",
  "Southeast Fire Centre": "SEFC",
  "Prince George Fire Centre": "PGFC",
};

function mapStationName(name) {
  const at = stationCoord(name);
  if (!at || !at.fc || at.fc === state.fc) return name;
  const tag = FC_INITIALS[at.fc];
  return tag ? `${name} (${tag})` : name;
}

function inCurrentFc(name) {
  const at = stationCoord(name);
  return !at || (at.fc || UNASSIGNED_FC) === state.fc;
}

let _candCache = null;

function mapCandidates() {
  const fc = state.fc;
  if (_candCache && _candCache.fc === fc && _candCache.coords === _nbCoords &&
      _candCache.groups === _nbGroups) {
    return _candCache.list;
  }
  const list = nearbyStations().filter((at) => (at.fc || UNASSIGNED_FC) === fc);
  _candCache = { fc: fc, coords: _nbCoords, groups: _nbGroups, list: list };
  return list;
}

function stationFilterControl(stations, onChange, floating, neighbours) {
  ensureStationFilterStyles();

  const selected = new Set();
  const wrap = el("div", "wx-stnf " + (floating ? "wx-stnf-float" : "wx-stnf-inline"));
  const btn = el("button", "wx-stnf-btn");
  btn.type = "button";
  const btnText = el("span");
  const caret = el(
    "span",
    "caret",
    '<svg viewBox="0 0 10 10" aria-hidden="true" focusable="false">' +
      '<path d="M2 3.6 5 6.6 8 3.6"/></svg>'
  );
  btn.appendChild(btnText);
  btn.appendChild(caret);

  const menu = el("div", "wx-stnf-menu");
  const search = el("input", "wx-stnf-search");
  search.type = "text";
  search.placeholder = "Filter stations";

  const allOpt = el("div", "wx-stnf-opt sel", "All stations");

  const nbOpt = neighbours ? el("div", "wx-stnf-opt", NEIGHBOUR_SHOW) : null;
  let nbOn = false;
  let nbPrev = null;
  let nbStation = null;
  let nbOrder = null;
  const nbAdded = new Set();
  const nbRemoved = new Set();

  const nbList = () => {
    if (!neighbours) return [];
    const station = neighbours.focus();
    return station ? neighbours.resolve(station) : [];
  };

  const sep = el("div", "wx-stnf-sep");
  const list = el("div", "wx-stnf-list");
  const empty = el("div", "wx-stnf-none", "No match");
  empty.style.display = "none";

  const rows = [];
  for (const name of stations) {
    const opt = el("div", "wx-stnf-opt");
    opt.textContent = name;
    list.appendChild(opt);
    rows.push({ opt: opt, name: name });
  }
  list.appendChild(empty);

  let open = false;
  let shownCount = null;

  const sync = () => {
    const n = nbOn && shownCount !== null ? shownCount : selected.size;
    if (nbOn && nbAdded.size) {
      btnText.textContent = n === 1 ? "1 station" : `${n} stations`;
    } else if (nbOn) {
      btnText.textContent = n === 1 ? "1 neighbour" : `${n} neighbours`;
    } else {
      btnText.textContent = n === 0
        ? "All stations"
        : (n === 1 ? Array.from(selected)[0] : `${n} stations`);
    }
    btn.className = "wx-stnf-btn" + (n ? " on" : "");
    allOpt.className = "wx-stnf-opt" + (n ? "" : " sel");
    allOpt.style.display = neighbours && neighbours.focus() ? "none" : "";
    if (nbOpt) {
      nbOpt.textContent = NEIGHBOUR_SHOW;
      nbOpt.style.display = nbOn ? "none" : "";
      const off = !nbList().length;
      nbOpt.className = "wx-stnf-opt" + (off ? " dis" : "");
    }
    for (const r of rows) {
      r.opt.className = "wx-stnf-opt" + (selected.has(r.name) ? " sel" : "");
    }
  };

  const nbCancel = () => {
    nbOn = false;
    nbPrev = null;
    nbStation = null;
    nbOrder = null;
    nbAdded.clear();
    nbRemoved.clear();
  };

  const nbRestore = () => {
    const prev = nbPrev;
    nbCancel();
    selected.clear();
    if (prev) for (const name of prev) selected.add(name);
  };

  const emit = (fresh) => {
    sync();
    onChange(
      selected.size ? new Set(selected) : null,
      nbOn && nbOrder ? nbOrder.slice() : null,
      nbOn ? nbStation : null,
      !!fresh
    );
  };

  const outside = (ev) => {
    if (!wrap.contains(ev.target)) setOpen(false);
  };

  const onKey = (ev) => {
    if (ev.key === "Escape") setOpen(false);
  };

  function setOpen(next) {
    if (open === next) return;
    open = next;
    menu.className = "wx-stnf-menu" + (open ? " open" : "");
    wrap.classList.toggle("open", open);
    if (open && nbOpt) sync();
    if (open) showRows(search.value.trim().toLowerCase());
    if (open) {
      document.addEventListener("mousedown", outside, true);
      document.addEventListener("keydown", onKey, true);
      search.focus();
    } else {
      document.removeEventListener("mousedown", outside, true);
      document.removeEventListener("keydown", onKey, true);
      clearSearch();
    }
  }

  function showRows(q) {
    let shown = 0;
    for (const r of rows) {
      const hit = inCurrentFc(r.name) && (!q || r.name.toLowerCase().indexOf(q) >= 0);
      r.opt.style.display = hit ? "block" : "none";
      if (hit) shown++;
    }
    empty.style.display = shown ? "none" : "block";
  }

  function clearSearch() {
    search.value = "";
    showRows("");
  }

  btn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    setOpen(!open);
  });

  allOpt.addEventListener("click", () => {
    setOpen(false);
    if (!selected.size && !nbOn) return;
    nbCancel();
    selected.clear();
    emit();
  });

  if (nbOpt) {
    nbOpt.addEventListener("click", () => {
      if (nbOn) return;
      const station = neighbours.focus();
      const picks = station ? neighbours.resolve(station) : [];
      if (!picks.length) return;
      setOpen(false);
      nbPrev = new Set(selected);
      nbStation = station;
      nbOrder = picks.slice();
      nbAdded.clear();
      nbRemoved.clear();
      selected.clear();
      for (const name of picks) selected.add(name);
      nbOn = true;
      emit(true);
    });
  }

  for (const r of rows) {
    r.opt.addEventListener("click", () => {
      if (nbOn && wrap._wxNbToggle(r.name)) return;
      if (
        !nbOn && !selected.size && neighbours &&
        typeof neighbours.open === "function"
      ) {
        const now = neighbours.focus();
        if (now && neighbourKey(now) === neighbourKey(r.name)) {
          setOpen(false);
          return;
        }
        if (neighbours.open(r.name)) {
          setOpen(false);
          return;
        }
      }
      nbCancel();
      if (selected.has(r.name)) selected.delete(r.name);
      else selected.add(r.name);
      emit();
    });
  }

  search.addEventListener("input", () => {
    showRows(search.value.trim().toLowerCase());
  });

  menu.appendChild(search);
  menu.appendChild(allOpt);
  if (nbOpt) menu.appendChild(nbOpt);
  menu.appendChild(sep);
  menu.appendChild(list);
  wrap.appendChild(btn);
  wrap.appendChild(menu);
  wrap._wxClear = () => {
    if (nbOn) {
      nbRestore();
      emit();
      return true;
    }
    if (!selected.size) return false;
    selected.clear();
    emit();
    return true;
  };
  wrap._wxNbToggle = (name) => {
    if (!nbOn || !name) return false;
    if (selected.has(name)) {
      if (selected.size <= 1) return false;
      selected.delete(name);
      if (nbAdded.has(name)) nbAdded.delete(name);
      else nbRemoved.add(name);
      nbOrder = (nbOrder || []).filter((n) => n !== name);
    } else {
      selected.add(name);
      if (nbRemoved.has(name)) nbRemoved.delete(name);
      else nbAdded.add(name);
      nbOrder = (nbOrder || []).concat([name]);
    }
    emit();
    return true;
  };
  wrap._wxNbAdded = (name) => nbAdded.has(name);
  wrap._wxNbActive = () => nbOn;
  wrap._wxShown = (n) => {
    const next = Number.isFinite(n) ? n : null;
    if (next === shownCount) return;
    shownCount = next;
    sync();
  };
  wrap._wxNbEdited = () => nbOn && (nbAdded.size > 0 || nbRemoved.size > 0);
  wrap._wxNbExtra = () => nbOn && nbAdded.size > 0;
  wrap._wxNbReset = () => {
    if (!nbOn || !neighbours || !nbStation) return false;
    const picks = neighbours.resolve(nbStation);
    if (!picks.length) return false;
    nbOrder = picks.slice();
    nbAdded.clear();
    nbRemoved.clear();
    selected.clear();
    for (const name of picks) selected.add(name);
    emit();
    return true;
  };
  wrap._wxState = (withNeighbours) => {
    if (nbOn && withNeighbours && nbStation) {
      return {
        selected: Array.from(selected),
        nb: {
          station: nbStation,
          prev: nbPrev ? Array.from(nbPrev) : [],
          added: Array.from(nbAdded),
          removed: Array.from(nbRemoved),
        },
      };
    }
    return { selected: Array.from(selected), nb: null };
  };
  wrap._wxRestore = (st) => {
    if (!st) return false;
    const local = new Set(stations);
    const known = (name) => local.has(name) || !!stationCoord(name);
    nbCancel();
    selected.clear();
    if (st.nb && neighbours) {
      const picks = neighbours.resolve(st.nb.station);
      if (picks.length) {
        nbOn = true;
        nbStation = st.nb.station;
        nbOrder = picks.slice();
        nbPrev = new Set(st.nb.prev.filter((name) => local.has(name)));
        const gone = new Set(st.nb.removed || []);
        for (const name of picks) {
          if (gone.has(name) && picks.length - nbRemoved.size > 1) {
            nbRemoved.add(name);
            continue;
          }
          selected.add(name);
        }
        nbOrder = nbOrder.filter((n) => selected.has(n));
        for (const name of st.nb.added || []) {
          if (selected.has(name) || !known(name)) continue;
          selected.add(name);
          nbAdded.add(name);
          nbOrder.push(name);
        }
        emit();
        return true;
      }
    }
    for (const name of st.selected) if (known(name)) selected.add(name);
    if (!selected.size) return false;
    emit();
    return true;
  };
  let replacePicks = false;
  wrap._wxReplacePicks = () => {
    replacePicks = true;
  };
  wrap._wxNbRetarget = () => {
    const replacing = replacePicks;
    replacePicks = false;
    if (!neighbours) return false;
    if (!nbOn) {
      const focus = neighbours.focus();
      let cleared = false;
      if (focus && selected.size === 1) {
        const only = selected.values().next().value;
        if (neighbourKey(only) === neighbourKey(focus)) {
          selected.clear();
          cleared = true;
        }
      }
      const done = () => {
        if (cleared) emit();
        return cleared;
      };
      if ((selected.size && !replacing) || isMobile()) return done();
      const around = focus ? neighbours.resolve(focus) : [];
      if (!around.length) return done();
      selected.clear();
      nbPrev = new Set();
      nbStation = focus;
      nbOrder = around.slice();
      nbAdded.clear();
      nbRemoved.clear();
      for (const name of around) selected.add(name);
      nbOn = true;
      emit(true);
      return true;
    }
    const station = neighbours.focus();
    if (!station || station === nbStation) return false;
    const picks = neighbours.resolve(station);
    if (!picks.length) {
      nbRestore();
      emit();
      return true;
    }
    nbStation = station;
    nbOrder = picks.slice();
    nbAdded.clear();
    nbRemoved.clear();
    selected.clear();
    for (const name of picks) selected.add(name);
    emit();
    return true;
  };
  sync();
  return wrap;
}

function usedAxisIds(data) {
  const ids = new Set();
  for (const tr of data || []) {
    if (tr.scene) ids.add(tr.scene);
    else if (tr.type === "scatter3d" || tr.type === "surface" || tr.type === "mesh3d") ids.add("scene");
    else ids.add(tr.xaxis || "x");
  }
  return ids;
}

function collectPanels(layout, used) {
  const panels = [];
  const filter = used && used.size ? used : null;
  for (const key of Object.keys(layout)) {
    if (/^xaxis\d*$/.test(key)) {
      const ax = layout[key];
      if (!ax || !Array.isArray(ax.domain)) continue;
      const idx = key === "xaxis" ? "" : key.slice(5);
      let ykey = "yaxis" + idx;
      if (typeof ax.anchor === "string" && /^y\d*$/.test(ax.anchor)) {
        ykey = "yaxis" + ax.anchor.slice(1);
      }
      const ay = layout[ykey];
      if (!ay || !Array.isArray(ay.domain)) continue;
      if (ax.visible === false || ay.visible === false) continue;
      if (filter && !filter.has("x" + idx)) continue;
      panels.push({
        type: "xy",
        xkey: key,
        ykey: ykey,
        axisId: "x" + idx,
        x0: ax.domain[0], x1: ax.domain[1],
        y0: ay.domain[0], y1: ay.domain[1],
      });
    } else if (/^scene\d*$/.test(key)) {
      const sc = layout[key];
      if (!sc || !sc.domain || !Array.isArray(sc.domain.x) || !Array.isArray(sc.domain.y)) continue;
      if (filter && !filter.has(key)) continue;
      panels.push({
        type: "scene",
        skey: key,
        axisId: key,
        x0: sc.domain.x[0], x1: sc.domain.x[1],
        y0: sc.domain.y[0], y1: sc.domain.y[1],
      });
    }
  }
  return panels;
}

function columnStarts(panels) {
  const starts = [];
  for (const p of panels) {
    if (!starts.some(v => Math.abs(v - p.x0) < 0.01)) starts.push(p.x0);
  }
  starts.sort((a, b) => a - b);
  return starts;
}

function legendEntryCount(data) {
  let n = 0;
  for (const tr of data || []) {
    if (tr.showlegend === false) continue;
    if (!tr.name) continue;
    if (tr.type === "heatmap" || tr.type === "heatmapgl") continue;
    n++;
  }
  return n;
}

function colorbarTraces(data) {
  const out = [];
  for (const tr of data || []) {
    if (tr.showscale === true || (tr.colorbar && tr.showscale !== false)) out.push(tr);
  }
  return out;
}

function remapPoint(x, y, from, to) {
  const fx = (from.x1 - from.x0) || 1;
  const fy = (from.y1 - from.y0) || 1;
  return [
    to.x0 + ((x - from.x0) / fx) * (to.x1 - to.x0),
    to.y0 + ((y - from.y0) / fy) * (to.y1 - to.y0),
  ];
}

function panelIndexForPoint(boxes, x, y) {
  const pad = 0.05;
  let above = -1;
  let aboveGap = Infinity;
  let inside = -1;
  let insideDist = Infinity;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x < b.x0 - pad || x > b.x1 + pad) continue;
    if (y >= b.y1 - 0.001) {
      const gap = y - b.y1;
      if (gap < aboveGap) { aboveGap = gap; above = i; }
    } else if (y >= b.y0 - pad) {
      const d = Math.abs(y - (b.y0 + b.y1) / 2);
      if (d < insideDist) { insideDist = d; inside = i; }
    }
  }
  if (above >= 0 && aboveGap <= 0.12) return above;
  if (inside >= 0) return inside;
  return above;
}

function tuneFonts(layout, panelCount) {
  layout.font = Object.assign({}, layout.font, { size: 11 });

  if (layout.title) {
    const t = typeof layout.title === "string" ? { text: layout.title } : Object.assign({}, layout.title);
    t.font = Object.assign({}, t.font, { size: 12 });
    t.x = 0;
    t.xanchor = "left";
    t.xref = "paper";
    t.y = 1;
    t.yanchor = "top";
    t.yref = "container";
    t.pad = { t: 6, l: 0, r: 0, b: 0 };
    t.automargin = true;
    layout.title = t;
  }

  for (const key of Object.keys(layout)) {
    if (!/^[xy]axis\d*$/.test(key)) continue;
    const ax = layout[key];
    if (!ax) continue;
    const size = (ax.tickfont && ax.tickfont.size) || 10;
    ax.tickfont = Object.assign({}, ax.tickfont, { size: Math.min(size, 11) });
    if (panelCount <= 6) ax.automargin = true;
    if (ax.title) {
      const at = typeof ax.title === "string" ? { text: ax.title } : Object.assign({}, ax.title);
      at.font = Object.assign({}, at.font, { size: 11 });
      if (key.charAt(0) === "x") at.standoff = 14;
      ax.title = at;
    }
  }

  if (Array.isArray(layout.annotations)) {
    for (const a of layout.annotations) {
      const size = (a.font && a.font.size) || 11;
      a.font = Object.assign({}, a.font, { size: Math.min(size, 12) });
    }
  }
}

function applyLegend(layout) {
  const legend = Object.assign({}, layout.legend);
  legend.orientation = "h";
  legend.x = 0;
  legend.xanchor = "left";
  legend.y = 1;
  legend.yanchor = "bottom";
  legend.font = Object.assign({}, legend.font, { size: 11 });
  legend.entrywidth = 0.5;
  legend.entrywidthmode = "fraction";
  legend.tracegroupgap = 3;
  layout.legend = legend;
}

function applyColorbars(fig, panels, bottomPanel, plotAreaPx) {
  let needsRoom = false;
  const offset = Math.min(0.35, 66 / Math.max(plotAreaPx, 120));
  for (const tr of colorbarTraces(fig.data)) {
    const axisId = tr.xaxis || "x";
    const panel = panels.find(p => p.axisId === axisId) || bottomPanel;
    const old = tr.colorbar || {};
    const titleText = typeof old.title === "string" ? old.title : (old.title && old.title.text) || "";
    const bar = {
      orientation: "h",
      x: 0.5,
      xanchor: "center",
      len: 0.75,
      thickness: 10,
      tickfont: { size: 11 },
      outlinewidth: 0,
    };
    if (old.tickformat) bar.tickformat = old.tickformat;
    if (old.tickvals) bar.tickvals = old.tickvals;
    if (titleText) bar.title = { text: titleText, side: "top", font: { size: 11 } };

    const atBottom = panel && bottomPanel && panel.axisId === bottomPanel.axisId;
    if (!panel || atBottom) {
      bar.y = (panel ? panel.y0 : 0) - offset;
      bar.yanchor = "top";
      needsRoom = true;
    } else {
      bar.y = panel.y1 + 0.015;
      bar.yanchor = "bottom";
    }
    tr.colorbar = bar;
  }
  return needsRoom;
}

function buildMobileFigure(figDict, opts) {
  const fig = deepClone(figDict);
  const layout = fig.layout || (fig.layout = {});
  const origHeight = opts.height || layout.height || 420;
  const origMargin = Object.assign({ l: 50, r: 50, t: 60, b: 60 }, layout.margin);

  delete layout.width;
  layout.autosize = true;
  layout.dragmode = false;
  for (const key of Object.keys(layout)) {
    if (/^scene\d*$/.test(key) && layout[key]) layout[key].dragmode = false;
  }

  const panels = collectPanels(layout, usedAxisIds(fig.data));
  const cols = columnStarts(panels);
  const canReflow = panels.length > 1 && cols.length > 1;

  const entries = layout.showlegend === false ? 0 : legendEntryCount(fig.data);
  const legendRows = entries > 0 ? Math.min(4, Math.ceil(entries / 2)) : 0;
  if (legendRows) applyLegend(layout);

  tuneFonts(layout, panels.length || 1);

  const titleText = layout.title && layout.title.text ? String(layout.title.text) : "";
  const titleLines = titleText
    ? Math.min(3, Math.max(1, Math.ceil(titleText.replace(/<[^>]*>/g, "").length / 42)))
    : 0;
  const titlePx = titleLines ? 10 + titleLines * 16 : 0;
  const legendPx = legendRows ? legendRows * 15 + 10 : 0;
  const subplotTitlePx = (canReflow && Array.isArray(layout.annotations) && layout.annotations.length) ? 16 : 0;
  const marginTop = Math.max(14, titlePx + legendPx + subplotTitlePx);
  const marginLeft = Math.max(38, Math.min(origMargin.l, 52));
  const marginRight = 12;
  let marginBottom = 56;

  let height;
  let ordered = panels;
  let bottomPanel = null;

  if (canReflow) {
    ordered = panels.slice().sort((a, b) => {
      const ca = cols.findIndex(v => Math.abs(v - a.x0) < 0.01);
      const cb = cols.findIndex(v => Math.abs(v - b.x0) < 0.01);
      if (ca !== cb) return ca - cb;
      return b.y0 - a.y0;
    });

    const boxes = ordered.map(p => ({ x0: p.x0, x1: p.x1, y0: p.y0, y1: p.y1 }));
    const plotArea = Math.max(80, origHeight - origMargin.t - origMargin.b);
    const baseCell = Math.max.apply(null, ordered.map(p => plotArea * (p.y1 - p.y0)));
    const n = ordered.length;

    let cellPx;
    let gapPx;
    if (baseCell < 140) {
      cellPx = n > 10 ? 44 : Math.max(48, Math.min(baseCell, 62));
      gapPx = n > 10 ? 10 : 14;
    } else {
      cellPx = n >= 3 ? 320 : Math.max(300, Math.min(baseCell, 420));
      const rotated = ordered.slice(0, -1).some(p => {
        const ax = p.type === "xy" ? layout[p.xkey] : null;
        return !!(ax && ax.tickangle);
      });
      gapPx = rotated ? 120 : 90;
    }

    const plotPx = n * cellPx + (n - 1) * gapPx;
    const step = (cellPx + gapPx) / plotPx;
    const cellFrac = cellPx / plotPx;

    ordered.forEach((p, i) => {
      p.newY1 = 1 - i * step;
      p.newY0 = p.newY1 - cellFrac;
      p.newX0 = 0;
      p.newX1 = 1;
    });

    if (Array.isArray(layout.annotations)) {
      for (const a of layout.annotations) {
        if (a.xref !== "paper" || a.yref !== "paper") continue;
        if (typeof a.x !== "number" || typeof a.y !== "number") continue;
        const idx = panelIndexForPoint(boxes, a.x, a.y);
        if (idx < 0) continue;
        const p = ordered[idx];
        const to = { x0: p.newX0, x1: p.newX1, y0: p.newY0, y1: p.newY1 };
        const pt = remapPoint(a.x, a.y, boxes[idx], to);
        a.x = pt[0];
        a.y = pt[1];
      }
    }

    if (Array.isArray(layout.shapes)) {
      for (const s of layout.shapes) {
        if (s.xref !== "paper" || s.yref !== "paper") continue;
        const sx0 = Math.min(s.x0, s.x1);
        const sx1 = Math.max(s.x0, s.x1);
        const sy0 = Math.min(s.y0, s.y1);
        const sy1 = Math.max(s.y0, s.y1);
        const hits = [];
        for (let i = 0; i < boxes.length; i++) {
          const b = boxes[i];
          const cx = (b.x0 + b.x1) / 2;
          const cy = (b.y0 + b.y1) / 2;
          if (cx >= sx0 && cx <= sx1 && cy >= sy0 && cy <= sy1) hits.push(ordered[i]);
        }
        if (!hits.length) continue;
        s.x0 = 0;
        s.x1 = 1;
        s.y0 = Math.max(0, Math.min.apply(null, hits.map(p => p.newY0)) - 0.004);
        s.y1 = Math.min(1, Math.max.apply(null, hits.map(p => p.newY1)) + 0.004);
      }
    }

    for (const p of ordered) {
      if (p.type === "xy") {
        layout[p.xkey].domain = [p.newX0, p.newX1];
        layout[p.ykey].domain = [p.newY0, p.newY1];
      } else {
        layout[p.skey].domain = { x: [p.newX0, p.newX1], y: [p.newY0, p.newY1] };
      }
      p.x0 = p.newX0;
      p.x1 = p.newX1;
      p.y0 = p.newY0;
      p.y1 = p.newY1;
    }

    height = plotPx + marginTop + marginBottom;
    bottomPanel = ordered[ordered.length - 1];
  } else {
    height = Math.round(Math.max(origHeight, 300) * 1.15);
    if (panels.length === 1) {
      const p = panels[0];
      const box = { x0: p.x0, x1: p.x1, y0: p.y0, y1: p.y1 };
      if (box.x0 > 0.001 || box.x1 < 0.999 || box.y0 > 0.001 || box.y1 < 0.999) {
        const to = { x0: 0, x1: 1, y0: 0, y1: 1 };
        if (Array.isArray(layout.annotations)) {
          for (const a of layout.annotations) {
            if (a.xref !== "paper" || a.yref !== "paper") continue;
            if (typeof a.x !== "number" || typeof a.y !== "number") continue;
            const pt = remapPoint(a.x, a.y, box, to);
            a.x = pt[0];
            a.y = pt[1];
          }
        }
        if (Array.isArray(layout.shapes)) {
          for (const sh of layout.shapes) {
            if (sh.xref !== "paper" || sh.yref !== "paper") continue;
            const p0 = remapPoint(sh.x0, sh.y0, box, to);
            const p1 = remapPoint(sh.x1, sh.y1, box, to);
            sh.x0 = p0[0]; sh.y0 = p0[1];
            sh.x1 = p1[0]; sh.y1 = p1[1];
          }
        }
        if (p.type === "xy") {
          layout[p.xkey].domain = [0, 1];
          layout[p.ykey].domain = [0, 1];
        } else {
          layout[p.skey].domain = { x: [0, 1], y: [0, 1] };
        }
        p.x0 = 0; p.x1 = 1; p.y0 = 0; p.y1 = 1;
      }
    }
    bottomPanel = panels.length
      ? panels.reduce((a, b) => (a.y0 <= b.y0 ? a : b))
      : null;
  }

  const plotAreaPx = Math.max(120, height - marginTop - marginBottom);
  if (applyColorbars(fig, ordered, bottomPanel, plotAreaPx)) {
    marginBottom += 84;
    height += 84;
  }

  layout.margin = { l: marginLeft, r: marginRight, t: marginTop, b: marginBottom };
  layout.height = Math.round(height);

  return fig;
}

function traceHidden(tr) {
  return !!tr && (tr.visible === false || tr.visible === "legendonly");
}

function legendStationSet(data) {
  const found = new Set();
  let labeled = 0;
  let hidden = 0;
  for (const tr of data || []) {
    if (isHeatmap(tr)) continue;
    const labels = traceStationLabels(tr);
    if (!labels) continue;
    labeled++;
    if (traceHidden(tr)) {
      hidden++;
      continue;
    }
    for (const s of labels) if (s) found.add(s);
  }
  if (!labeled || !hidden) return null;
  return found;
}

function sameRows(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function prepareScorecards(filtered, source, focus) {
  const data = [];
  const layout = Object.assign({}, (filtered && filtered.layout) || {});
  const cards = [];
  const srcByAxis = new Map();
  for (const tr of source || []) {
    if (!isHeatmap(tr) || !heatmapStationRows(tr)) continue;
    const key = (tr.yaxis || "y") + "|" + (tr.xaxis || "x");
    if (!srcByAxis.has(key)) srcByAxis.set(key, tr);
  }
  ((filtered && filtered.data) || []).forEach((tr, i) => {
    if (!isHeatmap(tr) || !heatmapStationRows(tr)) {
      data.push(tr);
      return;
    }
    data.push(deepClone(tr));
    const ykey = axisLayoutKey(tr.yaxis, "y");
    const ax = layout[ykey];
    let catKey = null;
    if (ax && Array.isArray(ax.categoryarray)) {
      layout[ykey] = deepClone(ax);
      catKey = ykey + ".categoryarray";
    }
    const key = (tr.yaxis || "y") + "|" + (tr.xaxis || "x");
    const full = source ? (srcByAxis.get(key) || tr) : tr;
    cards.push({
      index: i,
      trace: deepClone(full),
      catKey: catKey,
      defaults: source
        ? withFocusRows(heatmapDefaultRows(full), heatmapStationRows(full), focus)
        : null,
    });
  });
  return { data: data, layout: layout, cards: cards };
}

function pointStats(data) {
  const stats = new Map();
  let usable = false;
  for (const tr of data || []) {
    if (isHeatmap(tr) || traceHidden(tr)) continue;
    const labels = traceStationLabels(tr);
    if (!labels) continue;
    const rates = decodeArray(tr.customdata);
    if (!rates || rates.length !== labels.length) continue;
    usable = true;
    const flagged = !!(tr.meta && tr.meta.scorecard_flag);
    for (let i = 0; i < labels.length; i++) {
      const stn = labels[i];
      const v = Number(rates[i]);
      if (!stn || !isFinite(v)) continue;
      let s = stats.get(stn);
      if (!s) {
        s = { peak_pos: 0, peak_neg: 0, flag_count: 0, total: 0, n_pos: 0, n_neg: 0 };
        stats.set(stn, s);
      }
      s.total++;
      if (v > 0) s.n_pos++;
      else if (v < 0) s.n_neg++;
      if (flagged) s.flag_count++;
      if (v > s.peak_pos) s.peak_pos = v;
      if (v < s.peak_neg) s.peak_neg = v;
    }
  }
  return usable ? stats : null;
}

function metricValue(stat, kind) {
  if (kind === "peak_pos") return stat.peak_pos;
  if (kind === "peak_neg") return stat.peak_neg;
  if (kind === "flag_count") return stat.flag_count;
  return 0;
}

function metricText(value, kind) {
  if (!value) return "";
  if (kind === "flag_count") return String(Math.round(value));
  const n = Math.round(value);
  return kind === "peak_pos" && n > 0 ? "+" + n : String(n);
}

function rebuildScorecard(src, stats, rows) {
  const kinds = src && src.meta && src.meta.metric_kinds;
  if (!Array.isArray(kinds) || !kinds.length) return null;
  if (src.customdata !== undefined) return null;
  const spec = src.meta && src.meta.hover_spec;
  if (src.hovertext !== undefined && !spec) return null;
  const labels = (decodeArray(src.x) || []).map((l) => String(l).replace(/\n/g, " "));

  const keep = rows.filter(stn => stats.has(stn));
  keep.sort((a, b) => {
    const sa = stats.get(a);
    const sb = stats.get(b);
    const ma = Math.max(Math.abs(sa.peak_pos), Math.abs(sa.peak_neg));
    const mb = Math.max(Math.abs(sb.peak_pos), Math.abs(sb.peak_neg));
    if (mb !== ma) return mb - ma;
    if (sb.flag_count !== sa.flag_count) return sb.flag_count - sa.flag_count;
    if (sb.total !== sa.total) return sb.total - sa.total;
    return a.localeCompare(b);
  });

  const z = [];
  const text = [];
  const hover = spec ? [] : null;
  for (const stn of keep) {
    const s = stats.get(stn);
    const zRow = [];
    const tRow = [];
    const hRow = [];
    kinds.forEach((kind, j) => {
      const v = metricValue(s, kind);
      const shown = metricText(v, kind);
      zRow.push(Math.abs(v));
      tRow.push(shown);
      if (hover) hRow.push(scorecardHover(stn, labels[j] || "", shown, j, s, spec));
    });
    z.push(zRow);
    text.push(tRow);
    if (hover) hover.push(hRow);
  }
  const out = { rows: keep, z: z, text: text };
  if (hover) out.hovertext = hover;
  return out;
}

function scorecardRate(v) {
  return (Math.round(v * 10) / 10).toFixed(1);
}

function scorecardHover(stn, label, shown, j, s, spec) {
  if (!shown) return `<b>${stn}</b><br>${label}<br>None`;
  const units = Array.isArray(spec.units) ? spec.units : [];
  const rate = spec.rate || "";
  return (
    `<b>${stn}</b><br>` +
    `${label}: ${shown}${units[j] || ""}<br>` +
    `${spec.pos}: ${s.n_pos} (peak +${scorecardRate(s.peak_pos)}${rate})<br>` +
    `${spec.neg}: ${s.n_neg} (peak ${scorecardRate(s.peak_neg)}${rate})<br>` +
    `${spec.flag}: ${s.flag_count}`
  );
}

function sameCells(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const ra = a[i];
    const rb = b[i];
    if (Array.isArray(ra) !== Array.isArray(rb)) return false;
    if (Array.isArray(ra)) {
      if (ra.length !== rb.length) return false;
      for (let j = 0; j < ra.length; j++) if (String(ra[j]) !== String(rb[j])) return false;
    } else if (String(ra) !== String(rb)) {
      return false;
    }
  }
  return true;
}

const SCORE_GAP_PAD_PX = 14;

const SCORE_GAP_MAX_SHARE = 0.45;

const SCORE_GAP_TOL = 0.002;

const SCORE_GAP_FONT = '"BC Sans", "Noto Sans", Verdana, Arial, sans-serif';

let _gapCtx = null;

function gapTextWidth(text, size, family) {
  if (!_gapCtx) {
    const cv = document.createElement("canvas");
    _gapCtx = cv.getContext ? cv.getContext("2d") : null;
    if (!_gapCtx) return 0;
  }
  _gapCtx.font = size + "px " + family;
  return _gapCtx.measureText(String(text).replace(/<[^>]*>/g, "")).width;
}

function panelDomainX(layout, key) {
  const v = layout && layout[key];
  if (!v) return null;
  const d = /^scene/.test(key) ? v.domain && v.domain.x : v.domain;
  if (!Array.isArray(d) || d.length !== 2) return null;
  const a = Number(d[0]);
  const b = Number(d[1]);
  return isFinite(a) && isFinite(b) && b > a ? [a, b] : null;
}

function scoreGapBase(data, layout) {
  if (!layout) return null;
  const tpl = (layout.template && layout.template.layout && layout.template.layout.font) || {};
  const font = Object.assign({}, tpl, layout.font);
  const out = [];
  const seen = new Set();
  for (const tr of data || []) {
    if (!isHeatmap(tr)) continue;
    const rows = heatmapStationRows(tr);
    if (!rows) continue;
    const xkey = axisLayoutKey(tr.xaxis, "x");
    if (seen.has(xkey)) continue;
    const heat = panelDomainX(layout, xkey);
    if (!heat || heat[0] <= SCORE_GAP_TOL) continue;
    const left = [];
    let edge = -Infinity;
    for (const key of Object.keys(layout)) {
      if (key === xkey || !/^(xaxis\d*|scene\d*)$/.test(key)) continue;
      const d = panelDomainX(layout, key);
      if (!d || d[1] > heat[0] + SCORE_GAP_TOL) continue;
      if (d[1] > edge + SCORE_GAP_TOL) {
        left.length = 0;
        edge = d[1];
      }
      if (Math.abs(d[1] - edge) <= SCORE_GAP_TOL) left.push([key, d]);
    }
    if (!left.length) continue;
    seen.add(xkey);
    const ay = layout[axisLayoutKey(tr.yaxis, "y")] || {};
    const tf = ay.tickfont || {};
    out.push({
      heatKey: xkey,
      heat: heat,
      left: left,
      leftX0: Math.min.apply(null, left.map((l) => l[1][0])),
      leftX1: edge,
      rows: rows.slice(),
      size: Number(tf.size) || Number(font.size) || 12,
      family: tf.family || font.family || SCORE_GAP_FONT,
    });
  }
  return out.length ? out : null;
}

function scoreGapPatch(base, width) {
  const patch = {};
  if (!base || !(width > 0)) return patch;
  for (const g of base) {
    let label = 0;
    for (const r of g.rows) label = Math.max(label, gapTextWidth(r, g.size, g.family));
    const span = g.heat[1] - g.leftX0;
    const leftW = g.leftX1 - g.leftX0;
    const heatW = g.heat[1] - g.heat[0];
    if (!(span > 0) || !(leftW > 0) || !(heatW > 0)) continue;
    const want = Math.min(
      (Math.ceil(label) + SCORE_GAP_PAD_PX) / width,
      span * SCORE_GAP_MAX_SHARE
    );
    const gap = Math.max(g.heat[0] - g.leftX1, want);
    const x1 = g.leftX0 + (span - gap) * (leftW / (leftW + heatW));
    patch[g.heatKey] = [x1 + gap, g.heat[1]];
    for (const [key, d] of g.left) {
      patch[key] = [d[0], Math.max(d[0] + SCORE_GAP_TOL, x1 - (g.leftX1 - d[1]))];
    }
  }
  return patch;
}

function applyScoreGap(layout, base, width) {
  if (!layout || !base) return;
  const patch = scoreGapPatch(base, width);
  for (const key of Object.keys(patch)) {
    const v = layout[key];
    if (!v) continue;
    layout[key] = /^scene/.test(key)
      ? Object.assign({}, v, { domain: Object.assign({}, v.domain, { x: patch[key] }) })
      : Object.assign({}, v, { domain: patch[key] });
  }
}

function plotAreaWidth(pd, layout) {
  const fl = pd && pd._fullLayout;
  const w = pd ? pd.clientWidth : 0;
  if (fl && fl._size && fl._size.w > 0 && Math.abs((fl.width || 0) - w) <= 1) {
    return fl._size.w;
  }
  return w ? Math.max(0, w - marginSide(layout || {}, "l") - marginSide(layout || {}, "r")) : 0;
}

function fitScoreGap(pd) {
  const base = pd && pd._wxGapBase;
  const fl = pd && pd._fullLayout;
  if (!base || !fl || !fl._size || !pd.layout) return;
  const patch = scoreGapPatch(base, fl._size.w);
  const rel = {};
  for (const key of Object.keys(patch)) {
    const cur = panelDomainX(pd.layout, key);
    const next = patch[key];
    if (
      cur &&
      Math.abs(cur[0] - next[0]) < SCORE_GAP_TOL &&
      Math.abs(cur[1] - next[1]) < SCORE_GAP_TOL
    ) {
      continue;
    }
    rel[/^scene/.test(key) ? key + ".domain.x" : key + ".domain"] = next;
  }
  if (!Object.keys(rel).length) return;
  try {
    const p = Plotly.relayout(pd, rel);
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch (e) {
    void e;
  }
}

const SCORECARD_ROW_MIN_PX = 22;

const SCORECARD_ROW_PX = 24;

function fitScorecardRows(pd) {
  const fl = pd && pd._fullLayout;
  const fitted = new Set();
  if (!fl || !Array.isArray(pd.data) || pd._wxBlank) return fitted;
  const patch = {};
  for (const tr of pd.data) {
    if (!isHeatmap(tr) || traceHidden(tr)) continue;
    const rows = heatmapStationRows(tr);
    if (!rows || !rows.length) continue;
    const key = axisLayoutKey(tr.yaxis, "y");
    if (fitted.has(key)) continue;
    const ax = fl[key];
    const len = ax && ax._length;
    if (!len || !isFinite(len)) continue;
    fitted.add(key);
    const n = rows.length;
    const slots = Math.max(n, len / SCORECARD_ROW_PX);
    const reversed = Array.isArray(ax.range) && ax.range[0] > ax.range[1];
    const range = reversed ? [slots - 0.5, -0.5] : [n - 0.5 - slots, n - 0.5];
    if (
      Array.isArray(ax.range) &&
      Math.abs(ax.range[0] - range[0]) < 0.01 &&
      Math.abs(ax.range[1] - range[1]) < 0.01
    ) {
      continue;
    }
    patch[key + ".range"] = range;
    patch[key + ".autorange"] = false;
  }
  if (Object.keys(patch).length) {
    try {
      Plotly.relayout(pd, patch);
    } catch (e) {}
  }
  return fitted;
}

function scorecardRowBudget(pd, tr) {
  if (!pd || !pd._fullLayout) return Infinity;
  const ax = pd._fullLayout[axisLayoutKey(tr.yaxis, "y")];
  const len = ax && ax._length;
  if (!len || !isFinite(len)) return Infinity;
  return Math.max(1, Math.floor(len / SCORECARD_ROW_MIN_PX));
}

function truncateScorecard(next, budget) {
  if (!next || !Array.isArray(next.rows)) return next;
  if (!isFinite(budget) || next.rows.length <= budget) return next;
  if (next.z !== undefined && !Array.isArray(next.z)) return next;
  if (next.text !== undefined && !Array.isArray(next.text)) return next;
  const cut = (arr) => (Array.isArray(arr) ? arr.slice(0, budget) : arr);
  const out = { rows: next.rows.slice(0, budget) };
  if (next.z !== undefined) out.z = cut(next.z);
  if (next.text !== undefined) out.text = cut(next.text);
  if (Array.isArray(next.hovertext)) out.hovertext = cut(next.hovertext);
  if (next.source) {
    const src = {};
    for (const key of ["hovertext", "customdata"]) {
      const v = next.source[key];
      if (v === undefined) continue;
      if (!Array.isArray(v)) return next;
      src[key] = cut(v);
    }
    out.source = src;
  }
  return out;
}

function scorecardUpdates(cards, current, pd) {
  const sel = legendStationSet(current);
  const stats = sel ? pointStats(current) : null;
  const jobs = [];
  const layoutPatch = {};
  for (const card of cards || []) {
    const src = card.trace;
    const rows = heatmapStationRows(src);
    if (!rows) continue;

    let next = stats ? rebuildScorecard(src, stats, rows) : null;
    if (!next) {
      const keepSet = sel || (card.defaults ? new Set(card.defaults) : null);
      const res = keepSet
        ? filterHeatmapTrace(src, keepSet)
        : { trace: src, rows: rows };
      if (!res.rows) continue;
      next = {
        rows: res.rows,
        z: res.trace.z,
        text: res.trace.text,
        source: res.trace,
      };
    }

    next = truncateScorecard(next, scorecardRowBudget(pd, src));

    const cur = current && current[card.index];
    if (cur && sameRows(heatmapStationRows(cur), next.rows) && sameCells(cur.text, next.text)) {
      continue;
    }

    const upd = { y: [next.rows.slice()] };
    if (next.z !== undefined) upd.z = [deepClone(next.z)];
    if (next.text !== undefined) upd.text = [deepClone(next.text)];
    if (next.hovertext !== undefined) upd.hovertext = [deepClone(next.hovertext)];
    if (next.source) {
      for (const key of ["hovertext", "customdata"]) {
        if (next.source[key] !== undefined) upd[key] = [deepClone(next.source[key])];
      }
    }
    jobs.push({ index: card.index, update: upd });
    if (card.catKey) layoutPatch[card.catKey] = next.rows.slice();
  }
  return { jobs: jobs, layout: layoutPatch };
}

const FIT_ROW_MAX_PX = 60;
const FIT_ROW_SLACK = 0.03;
const FIT_CBAR_FRACTION = 0.92;
const FIT_CBAR_EDGE_PX = 12;
const FIT_CBAR_MIN_PX = 70;
const FIT_CBAR_MAX_PX = 240;

function fitRowAxis(pd) {
  const fl = pd._fullLayout;
  if (!fl || !fl.yaxis || fl.yaxis2 || pd._wxBlank) return;
  const ya = fl.yaxis;
  const len = ya._length;
  if (!len || len < 60) return;

  let n = 0;
  if (ya.type === "category") {
    n = (ya._categories && ya._categories.length) || 0;
  } else if (Array.isArray(ya.tickvals)) {
    n = ya.tickvals.length;
  }
  if (!n || n > 60) return;

  const reversed = Array.isArray(ya.range) && ya.range[0] > ya.range[1];
  const key = n + "|" + Math.round(len) + "|" + (reversed ? 1 : 0);
  if (pd._wxRowFit === key) return;
  pd._wxRowFit = key;

  const range = rowFitRange(n, len, reversed);
  const slack = Math.abs(range[1] - range[0]) * FIT_ROW_SLACK;
  if (
    Array.isArray(ya.range) &&
    Math.abs(ya.range[0] - range[0]) <= slack &&
    Math.abs(ya.range[1] - range[1]) <= slack
  ) {
    return;
  }
  try {
    Plotly.relayout(pd, { "yaxis.range": range });
  } catch (e) {}
}

function rowFitRange(n, len, reversed) {
  const slots = Math.max(n, len / FIT_ROW_MAX_PX);
  const pad = (slots - n) / 2;
  const lo = -0.5 - pad;
  const hi = n - 0.5 + pad;
  return reversed ? [hi, lo] : [lo, hi];
}

function colorbarTarget(len) {
  return Math.round(Math.max(
    FIT_CBAR_MIN_PX,
    Math.min(len * FIT_CBAR_FRACTION, FIT_CBAR_MAX_PX)
  ));
}

function colorbarFraction(len) {
  const px = len * FIT_CBAR_FRACTION;
  return px >= FIT_CBAR_MIN_PX + FIT_CBAR_EDGE_PX && px <= FIT_CBAR_MAX_PX - FIT_CBAR_EDGE_PX;
}

function colorbarFitted(cb, len) {
  if (!cb || cb.y !== 0.5 || cb.yanchor !== "middle") return false;
  if (cb.lenmode === "pixels") return cb.len === colorbarTarget(len);
  if (cb.lenmode !== "fraction" || cb.len !== FIT_CBAR_FRACTION) return false;
  const px = len * FIT_CBAR_FRACTION;
  return px >= FIT_CBAR_MIN_PX && px <= FIT_CBAR_MAX_PX;
}

const PLOTLY_MARGIN = { l: 80, r: 80, t: 100, b: 80 };

function marginSide(layout, side) {
  const own = layout.margin && layout.margin[side];
  if (typeof own === "number") return own;
  const tpl = layout.template && layout.template.layout && layout.template.layout.margin;
  if (tpl && typeof tpl[side] === "number") return tpl[side];
  return PLOTLY_MARGIN[side];
}

function rowCount(data, ax) {
  if (Array.isArray(ax.tickvals) && (ax.tickmode === "array" || ax.tickmode === undefined)) {
    return ax.type === "category" ? 0 : ax.tickvals.length;
  }
  const seen = new Set(Array.isArray(ax.categoryarray) ? ax.categoryarray : []);
  let strings = seen.size > 0;
  for (const tr of data) {
    if (!tr || (tr.yaxis && tr.yaxis !== "y")) continue;
    if (!Array.isArray(tr.y)) {
      if (tr.y && typeof tr.y === "object") return 0;
      continue;
    }
    for (const v of tr.y) {
      if (typeof v === "string") {
        seen.add(v);
        strings = true;
      } else if (v !== null && v !== undefined) {
        return 0;
      }
    }
  }
  return strings ? seen.size : 0;
}

function preSettle(plotDiv, prepared) {
  const layout = prepared.layout;
  const w = plotDiv.clientWidth;
  const h = plotDiv.clientHeight;
  if (!w || !h || !plotDiv.isConnected) return;
  if (Math.abs(h - (layout.height || 0)) > 1) layout.height = h;

  const xa = layout.xaxis;
  if (
    xa && xa.tickangle && xa.automargin !== "bottom" &&
    (xa.type === "category" || Array.isArray(xa.categoryarray))
  ) {
    layout.margin = Object.assign({}, layout.margin, {
      r: marginSide(layout, "r") + TICK_OVERHANG_PAD,
    });
    plotDiv._wxTickPre = true;
  }

  const ya = layout.yaxis;
  if (!ya || layout.yaxis2 || plotDiv._wxBlank) return;
  const len = h - marginSide(layout, "t") - marginSide(layout, "b");
  if (len < 60) return;

  const n = rowCount(prepared.data, ya);
  if (n && n <= 60) {
    const reversed =
      ya.autorange === "reversed" ||
      (Array.isArray(ya.range) && ya.range[0] > ya.range[1]);
    layout.yaxis = Object.assign({}, ya, { range: rowFitRange(n, len, reversed) });
    delete layout.yaxis.autorange;
  }

  const fit = colorbarFraction(len)
    ? { lenmode: "fraction", len: FIT_CBAR_FRACTION }
    : { lenmode: "pixels", len: colorbarTarget(len) };
  prepared.data = prepared.data.map((tr) =>
    tr && tr.colorbar && !colorbarFitted(tr.colorbar, len)
      ? Object.assign({}, tr, {
        colorbar: Object.assign({}, tr.colorbar, fit, { y: 0.5, yanchor: "middle" }),
      })
      : tr
  );
}

function fitColorbars(pd) {
  const fl = pd._fullLayout;
  if (!fl) return;
  const ya = fl.yaxis;
  const len = (ya && ya._length) || fl.height;
  if (!len) return;

  const idx = [];
  (pd.data || []).forEach((tr, i) => {
    if (tr && tr.colorbar) idx.push(i);
  });
  if (!idx.length) return;

  const target = colorbarTarget(len);
  const key = target + "|" + idx.join(",");
  if (pd._wxCbarFit === key) return;
  pd._wxCbarFit = key;
  if (idx.every((i) => colorbarFitted(pd.data[i].colorbar, len))) return;

  try {
    Plotly.restyle(pd, {
      "colorbar.lenmode": "pixels",
      "colorbar.len": target,
      "colorbar.y": 0.5,
      "colorbar.yanchor": "middle",
    }, idx);
  } catch (e) {}
}

const TICK_OVERHANG_PAD = 8;

function settleAngledTicks(pd) {
  if (pd._wxTickFix) return;
  const fl = pd._fullLayout;
  if (!fl || !fl.xaxis) return;
  const xa = fl.xaxis;
  if (xa.type !== "category" || !xa.tickangle) return;
  pd._wxTickFix = true;
  if (xa.automargin === "bottom") return;
  if (!plotRoomy(pd)) return;
  const size = fl._size || {};
  if (pd._wxTickPre && pd.layout) {
    pd.layout.xaxis = Object.assign({}, pd.layout.xaxis, { automargin: "bottom" });
    pd.layout.margin = Object.assign({}, pd.layout.margin, {
      r: Math.max((fl.margin && fl.margin.r) || 0, size.r || 0),
    });
    return;
  }
  const r = Math.max(
    (fl.margin && fl.margin.r) || 0,
    (size.r || 0) + TICK_OVERHANG_PAD
  );
  try {
    Plotly.relayout(pd, { "xaxis.automargin": "bottom", "margin.r": r });
  } catch (e) {}
}

const PLOT_AREA_MIN = 24;

function plotFloor(pd) {
  const m = pd && pd._fullLayout && pd._fullLayout.margin;
  if (!m) return PLOT_AREA_MIN;
  return Math.round((m.t || 0) + (m.b || 0)) + PLOT_AREA_MIN;
}

function plotRoomy(pd) {
  if (!pd || !pd._fullLayout || !pd.isConnected) return false;
  if (!pd.clientWidth) return false;
  return pd.clientHeight >= plotFloor(pd);
}

function fitPlot(pd) {
  if (!pd || !pd._wxDrawn || !plotRoomy(pd)) return;
  fitScoreGap(pd);
  const fitted = fitScorecardRows(pd);
  if (!fitted.has("yaxis")) fitRowAxis(pd);
  fitColorbars(pd);
}

function paneIsActive(node) {
  const pane = node && node.closest ? node.closest(".tab-pane") : null;
  return !pane || pane.classList.contains("active");
}

function settlePlot(pd) {
  if (!pd || !pd._wxSettlePending) return;
  pd._wxSettlePending = false;
  if (!pd.isConnected) return;
  settleAngledTicks(pd);
  syncSize(pd);
  fitPlot(pd);
}

function needsResize(pd) {
  if (!plotRoomy(pd)) return false;
  const w = pd.clientWidth;
  const h = pd.clientHeight;
  return (
    Math.abs(Math.round(pd._fullLayout.width || 0) - w) > 1 ||
    Math.abs(Math.round(pd._fullLayout.height || 0) - h) > 1
  );
}

function syncSize(pd) {
  if (!needsResize(pd)) return false;
  const lay = pd.layout;
  if (lay && lay.width && lay.height) return false;
  if (pd._redrawTimer) {
    clearTimeout(pd._redrawTimer);
    pd._redrawTimer = null;
  }
  if (lay) {
    delete lay.width;
    delete lay.height;
  }
  try {
    const p = Plotly.relayout(pd, { autosize: true });
    if (p && typeof p.catch === "function") p.catch(() => {});
  } catch (e) {
    void e;
  }
  return true;
}

const MOUNT_BUDGET_MS = 8;

const MOUNT_MARGIN_PX = 700;

const MOUNT_IDLE_MS = 250;

const MOUNT_ORPHAN_MS = 20000;

const _mountQueue = [];

let _mountFront = false;

let _mountPoll = 0;

let _mountKick = 0;

function mountRank(job) {
  const pane = job.node.closest ? job.node.closest(".tab-pane") : null;
  if (!pane) return 0;
  return pane.classList.contains("active") ? 0 : 1;
}

function staleShift() {
  if (!_stalePane || !_stalePane.isConnected) return 0;
  const pane = activePane();
  if (!pane) return 0;
  const extra = _stalePane.offsetHeight - pane.offsetHeight;
  if (extra <= 0) return 0;
  const doc = document.scrollingElement || document.documentElement;
  const max = Math.max(0, doc.scrollHeight - extra - (window.innerHeight || 0));
  return Math.max(0, (window.scrollY || 0) - max);
}

function mountNear(node) {
  const r = node.getBoundingClientRect();
  if (!r.height && !r.width) return false;
  const h = window.innerHeight || 0;
  const margin = _stalePane ? 0 : MOUNT_MARGIN_PX;
  const shift = staleShift();
  return r.bottom + shift > -margin && r.top < h + margin;
}

function nextMountIndex(liteOnly) {
  for (let i = 0; i < _mountQueue.length; i++) {
    const job = _mountQueue[i];
    if (!job.node.isConnected) continue;
    if (liteOnly && !job.node._wxLite) continue;
    if (mountRank(job) !== 0) continue;
    if (!job.node.clientWidth) continue;
    if (!mountNear(job.node)) continue;
    return i;
  }
  return -1;
}

function activeMountsPending() {
  for (const job of _mountQueue) {
    if (job.node.isConnected && mountRank(job) === 0) return true;
  }
  return false;
}

function pruneMounts() {
  const now = performance.now();
  for (let i = _mountQueue.length - 1; i >= 0; i--) {
    const job = _mountQueue[i];
    if (job.node.isConnected) continue;
    if (now - job.born < MOUNT_ORPHAN_MS) continue;
    _mountQueue.splice(i, 1);
  }
}

function runMount(idx) {
  const job = _mountQueue.splice(idx, 1)[0];
  try {
    job.run();
  } catch (e) {
    void e;
  }
}

let _mountHold = null;

let _mountHoldTimer = 0;

const MOUNT_HOLD_POLL_MS = 40;

const DETAIL_FIRST_MS = 1500;

function holdMountsUntil(ready, ms) {
  const until = performance.now() + ms;
  _mountHold = () => performance.now() >= until || ready();
}

const MOUNT_INTENT_MS = 450;

const MOUNT_INTENT_CAP_MS = 3000;

let _mountIntentUntil = 0;

let _mountIntentSince = 0;

function noteDetailIntent() {
  const now = performance.now();
  if (now > _mountIntentUntil) _mountIntentSince = now;
  _mountIntentUntil = now + MOUNT_INTENT_MS;
  holdPrebuild(MOUNT_INTENT_MS);
}

function intentHeld() {
  const now = performance.now();
  return now < _mountIntentUntil && now - _mountIntentSince < MOUNT_INTENT_CAP_MS;
}

function pollMounts() {
  if (_mountHoldTimer) return;
  _mountHoldTimer = setTimeout(() => {
    _mountHoldTimer = 0;
    kickMounts();
  }, MOUNT_HOLD_POLL_MS);
}

function mountsHeld() {
  if (_mountHold) {
    if (!_mountHold()) {
      pollMounts();
      return true;
    }
    _mountHold = null;
    if (_stalePane && staleReady(activePane())) {
      dropStalePane();
      kickMounts();
      return true;
    }
  }
  if (intentHeld()) {
    pollMounts();
    return true;
  }
  return false;
}

function watchDetailIntent() {
  const onDetail = (ev) => {
    const t = ev.target;
    if (!t || !t.closest) return false;
    if (t.closest(".tab-pane.active .wx-ov-chart")) return true;
    return !!(_stalePane && $panes && $panes.contains(t));
  };
  const note = (ev) => {
    if (ev.pointerType && ev.pointerType !== "mouse") return;
    if (onDetail(ev)) noteDetailIntent();
  };
  document.addEventListener("pointermove", note, { passive: true, capture: true });
  document.addEventListener("pointerdown", note, { passive: true, capture: true });
  document.addEventListener("wheel", note, { passive: true, capture: true });
}

watchDetailIntent();

function drainLiteMounts() {
  const start = performance.now();
  for (;;) {
    if (inputPending()) break;
    const idx = nextMountIndex(true);
    if (idx < 0) break;
    runMount(idx);
    if (performance.now() - start >= MOUNT_BUDGET_MS) {
      pollMounts();
      break;
    }
  }
}

function drainMounts() {
  _mountFront = false;
  if (mountsHeld()) {
    drainLiteMounts();
    return;
  }
  const start = performance.now();
  let yielded = false;
  for (;;) {
    if (inputPending()) {
      yielded = true;
      break;
    }
    const idx = nextMountIndex();
    if (idx < 0) break;
    runMount(idx);
    if (performance.now() - start >= MOUNT_BUDGET_MS) {
      yielded = true;
      break;
    }
  }
  pruneMounts();
  if (!_mountQueue.length) return;
  if (yielded) {
    kickMounts();
    return;
  }
  scheduleMountPoll();
}

function scheduleMountPoll() {
  if (_mountPoll || !activeMountsPending()) return;
  _mountPoll = setTimeout(() => {
    _mountPoll = 0;
    kickMounts();
  }, MOUNT_IDLE_MS);
}

function kickMounts() {
  if (!_mountQueue.length || _mountFront) return;
  _mountFront = true;
  afterFrame(drainMounts);
}

function kickMountsSoon() {
  if (_mountKick) return;
  _mountKick = requestAnimationFrame(() => {
    _mountKick = 0;
    kickMounts();
    catchUpResize();
  });
}

function mountWithin(root) {
  if (!root) return;
  for (let i = 0; i < _mountQueue.length; ) {
    const job = _mountQueue[i];
    if (job.node.isConnected && root.contains(job.node)) runMount(i);
    else i++;
  }
}

function queueMount(node, run) {
  _mountQueue.push({ node: node, run: run, born: performance.now() });
  kickMounts();
}

document.addEventListener("scroll", kickMountsSoon, true);

window.addEventListener("resize", kickMountsSoon);

function ensureStationPickStyles() {
  if (document.getElementById("wx-stnpick-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-stnpick-styles";
  st.textContent = [
    ".js-plotly-plot.wx-stn-hot .nsewdrag,",
    ".js-plotly-plot.wx-stn-hot .draglayer .drag{cursor:pointer!important;}",
  ].join("");
  document.head.appendChild(st);
}

function plainLabel(v) {
  if (typeof v !== "string") return null;
  const head = v.split(/<br\s*\/?>/i)[0];
  const text = head.replace(/<[^>]*>/g, "").trim();
  return text || null;
}

function arrayAt(v, i) {
  if (v === undefined || v === null || typeof i !== "number") return undefined;
  if (typeof v === "string") return v;
  const arr = decodeArray(v);
  return arr ? arr[i] : undefined;
}

function tickLabelAt(pd, axisId, v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const key = !axisId || axisId === "y" ? "yaxis" : "yaxis" + axisId.slice(1);
  const ax = pd && pd.layout ? pd.layout[key] : null;
  if (!ax) return null;
  const vals = decodeArray(ax.tickvals);
  const text = decodeArray(ax.ticktext);
  if (!vals || !text || vals.length !== text.length) return null;
  for (let i = 0; i < vals.length; i++) {
    if (Number(vals[i]) === n) return plainLabel(String(text[i]));
  }
  return null;
}

function pointStationCandidates(pd, pt) {
  const out = [];
  const add = (v) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) {
      for (const x of v) add(x);
      return;
    }
    if (typeof v !== "string") return;
    const bold = hoverStation(v);
    const plain = plainLabel(v);
    for (const c of [bold, plain]) {
      if (!c) continue;
      out.push(c);
      const bare = c.replace(/\s*\([^)]*\)\s*$/, "").trim();
      if (bare && bare !== c) out.push(bare);
    }
  };
  if (!pt) return out;
  const tr = pt.data || {};
  const i = typeof pt.pointNumber === "number" ? pt.pointNumber : null;
  add(pt.hovertext);
  add(pt.text);
  if (i !== null) {
    add(arrayAt(tr.hovertext, i));
    add(arrayAt(tr.text, i));
  }
  add(pt.customdata);
  if (typeof pt.y === "string") add(pt.y);
  else {
    const tick = tickLabelAt(pd, tr.yaxis, pt.y);
    if (tick) out.push(tick);
  }
  if (typeof pt.x === "string") add(pt.x);
  add(tr.name);
  add(tr.legendgroup);
  return out;
}

function pickTarget(pd) {
  const pane = pd && pd.closest ? pd.closest(".tab-pane") : null;
  if (!pane) return null;
  const tab = pane.dataset.tab || state.activeTab;
  if (!CARRY_TABS.has(tab)) return null;
  const panel = pane.querySelector(".wx-ov-chart");
  const grid = activeGrid(pane);
  if (!panel || !grid) return null;
  return { pane: pane, tab: tab, panel: panel, grid: grid };
}

function stationAtEvent(pd, ev) {
  const target = pickTarget(pd);
  if (!target) return null;
  const known = new Map();
  for (const name of target.grid._wxStations || []) known.set(neighbourKey(name), name);
  if (!known.size) return null;
  const found = new Set();
  for (const pt of (ev && ev.points) || []) {
    for (const cand of pointStationCandidates(pd, pt)) {
      const hit = known.get(neighbourKey(cand));
      if (hit) {
        found.add(hit);
        break;
      }
    }
  }
  if (found.size !== 1) return null;
  return { name: found.values().next().value, target: target };
}

function openStationFromChart(target, name) {
  const panel = target.panel;
  if (panel.style.display !== "none" && panel._wxStation === name) {
    showPanel(panel);
    return;
  }
  openOverviewChart(panel, { station: name, tab: target.tab }, null);
}

const SINGLE_CLICK_MS = 180;

function singleClick(pd) {
  let timer = 0;
  const cancel = () => {
    if (!timer) return false;
    clearTimeout(timer);
    timer = 0;
    return true;
  };
  pd.on("plotly_doubleclick", cancel);
  return (fn) => {
    const ctx = pd._context || {};
    if (ctx.doubleClick === false) {
      fn();
      return;
    }
    if (cancel()) return;
    timer = setTimeout(() => {
      timer = 0;
      fn();
    }, SINGLE_CLICK_MS);
  };
}

function wireStationPick(pd) {
  if (!pd || typeof pd.on !== "function" || pd._wxStationPickWired) return;
  pd._wxStationPickWired = true;
  ensureStationPickStyles();
  let hot = null;
  const setHot = (name) => {
    if (name === hot) return;
    hot = name;
    pd.classList.toggle("wx-stn-hot", !!name);
    pd.style.cursor = name ? "pointer" : "";
  };
  const once = singleClick(pd);
  const solid = (ev) =>
    !!(ev && Array.isArray(ev.points) && ev.points.some((p) => p && p.data && /3d$/.test(String(p.data.type || ""))));
  pd.on("plotly_click", (ev) => {
    if (solid(ev)) return;
    const hit = stationAtEvent(pd, ev);
    if (!hit) return;
    once(() => {
      cancelPrefetch();
      openStationFromChart(hit.target, hit.name);
    });
  });
  pd.on("plotly_hover", (ev) => {
    if (solid(ev)) {
      setHot(null);
      return;
    }
    const hit = stationAtEvent(pd, ev);
    setHot(hit ? hit.name : null);
    if (hit) prefetchDetail(hit.name, hit.target.tab);
  });
  pd.on("plotly_unhover", () => {
    setHot(null);
    cancelPrefetch();
  });
}

const HEAT_LABEL_PAD = 4;

const HEAT_LABEL_MIN = 8;

function heatGaps(group) {
  const cd = group && group.__data__;
  const tr = cd && cd[0] && cd[0].trace;
  return { x: Number(tr && tr.xgap) || 0, y: Number(tr && tr.ygap) || 0 };
}

function minStep(values) {
  const sorted = Array.from(new Set(values.filter(Number.isFinite))).sort((a, b) => a - b);
  let step = Infinity;
  for (let i = 1; i < sorted.length; i++) step = Math.min(step, sorted[i] - sorted[i - 1]);
  return step;
}

function fitHeatLabels(pd) {
  if (!pd || pd._wxLite || typeof pd.querySelectorAll !== "function") return;
  for (const group of pd.querySelectorAll("g.hm")) {
    const texts = Array.from(group.querySelectorAll("g.heatmap-label text"));
    if (!texts.length) continue;
    const gaps = heatGaps(group);
    const w = minStep(texts.map((t) => Number(t.getAttribute("x")))) - gaps.x;
    const h = minStep(texts.map((t) => Number(t.getAttribute("y")))) - gaps.y;
    const cols = new Map();
    for (const t of texts) {
      if (t._wxBaseSize === undefined) {
        t._wxBaseSize = parseFloat(t.style.fontSize) ||
          parseFloat(window.getComputedStyle(t).fontSize) || 11;
      }
      const base = t._wxBaseSize;
      t.style.fontSize = base + "px";
      let size = base;
      try {
        const box = t.getBBox();
        if (box.width > 0 && box.width + HEAT_LABEL_PAD > w) {
          size = Math.min(size, (base * (w - HEAT_LABEL_PAD)) / box.width);
        }
        if (box.height > 0 && box.height > h + 2) {
          size = Math.min(size, (base * (h + 2)) / box.height);
        }
      } catch (e) {
        size = base;
      }
      const key = t.getAttribute("x");
      cols.set(key, Math.min(cols.has(key) ? cols.get(key) : base, size));
    }
    for (const t of texts) {
      const size = Math.max(HEAT_LABEL_MIN, Math.floor(cols.get(t.getAttribute("x")) * 10) / 10);
      t.style.fontSize = size + "px";
      let fits = true;
      try {
        const box = t.getBBox();
        fits = box.width + HEAT_LABEL_PAD <= w && box.height <= h + 2;
      } catch (e) {
        fits = true;
      }
      t.style.visibility = fits ? "" : "hidden";
    }
  }
}

const BAR_LABEL_PAD = 6;

const BAR_LABEL_SPILL = 6;

function fitBarLabels(pd) {
  if (!pd || pd._wxLite || typeof pd.querySelectorAll !== "function") return;
  for (const point of pd.querySelectorAll(".barlayer g.point")) {
    const text = point.querySelector("text");
    const bar = point.querySelector("path");
    if (!text || !bar) continue;
    let fits = true;
    try {
      const tb = text.getBBox();
      const bb = bar.getBBox();
      fits = tb.width + BAR_LABEL_PAD <= bb.width && tb.height <= bb.height + BAR_LABEL_SPILL;
    } catch (e) {
      fits = true;
    }
    text.style.visibility = fits ? "" : "hidden";
  }
}

function fitCellLabels(pd) {
  fitHeatLabels(pd);
  fitBarLabels(pd);
}

function graph(figDict, opts = {}) {
  const wrap = el("div", "wx-graph");
  const plotDiv = el("div", "wx-plot");
  plotDiv.style.width = "100%";
  if (opts.lite) {
    plotDiv._wxLite = true;
    plotDiv._wxNoGhost = true;
  }
  wrap.appendChild(plotDiv);
  wrap._wxPlotDiv = plotDiv;

  const scheduleFit = () => {
    fitPlot(plotDiv);
  };
  wrap._wxFit = scheduleFit;

  wrap._wxResize = () => {
    if (wrap._wxHold) return;
    if (!plotDiv._wxDrawn || !plotDiv._fullLayout) return;
    if (syncSize(plotDiv)) scheduleFit();
  };

  const drawnHooks = [];
  wrap._wxOnDrawn = (fn) => {
    if (plotDiv._wxDrawn) fn();
    else drawnHooks.push(fn);
  };

  if (!figDict) {
    ensureEmptyStyles();
    plotDiv.classList.add("wx-plot-empty");
    plotDiv.appendChild(el("div", "unavailable", "Chart data unavailable."));
    return wrap;
  }

  const wait = el("div", "wx-plot-wait");
  wait.setAttribute("role", "status");
  wait.setAttribute("aria-label", "Loading chart");
  wait.appendChild(el("div", "wx-plot-spin"));
  plotDiv.appendChild(wait);
  const clearWait = () => {
    if (wait.parentNode) wait.parentNode.removeChild(wait);
  };

  let fig = figDict;
  let layout;

  if (isMobile()) {
    try {
      fig = buildMobileFigure(figDict, opts);
      layout = fig.layout;
    } catch (e) {
      fig = figDict;
      layout = null;
    }
  }

  if (!layout) {
    layout = Object.assign({}, figDict.layout || {});
    delete layout.width;
    layout.autosize = true;
    layout.height = opts.height || layout.height || 420;
    fig = figDict;
  }

  if (
    !plotDiv._wxLite &&
    window.WxLite &&
    typeof WxLite.supports === "function" &&
    WxLite.supports(fig.data, layout)
  ) {
    plotDiv._wxLite = true;
  }

  const height = layout.height;
  plotDiv.style.height = height + "px";
  wrap._wxBaseHeight = height;

  const mobile = isMobile();
  const config = {
    responsive: false,
    displaylogo: false,
    showTips: false,
    displayModeBar: (mobile || opts.noModeBar) ? false : "hover",
  };
  if (mobile) {
    config.scrollZoom = false;
    config.doubleClick = false;
    config.showAxisDragHandles = false;
    config.showAxisRangeEntryBoxes = false;
    config.editable = false;
  }

  wrap._wxConfig = config;

  let mounted = false;
  let listening = false;
  let cards = [];
  let syncing = false;
  let fresh = false;
  let gapFig = null;
  let gapBase = null;
  let gapFrame = 0;
  let focusKey = null;
  let noteText = null;
  let noteStation = null;

  const scheduleGap = () => {
    if (gapFrame || !plotDiv._wxGapBase) return;
    gapFrame = requestAnimationFrame(() => {
      gapFrame = 0;
      if (plotDiv._wxDrawn && plotRoomy(plotDiv)) fitScoreGap(plotDiv);
    });
  };

  const syncScorecards = () => {
    if (syncing || !cards.length || !plotDiv.data) return;
    const res = scorecardUpdates(cards, plotDiv.data, plotDiv);
    if (!res.jobs.length) return;
    syncing = true;
    try {
      for (const job of res.jobs) Plotly.restyle(plotDiv, job.update, [job.index]);
      if (Object.keys(res.layout).length) Plotly.relayout(plotDiv, res.layout);
      fitScorecardRows(plotDiv);
    } catch (e) {
      console.warn("scorecard sync failed", e);
    }
    requestAnimationFrame(() => { syncing = false; });
  };

  const draw = () => {
    const picked = applyStationFilter({ data: fig.data || [], layout: layout }, null, focusKey);
    const focused = focusKey ? focusFigure(picked.data, picked.layout, focusKey) : null;
    const shown = focused && focused.present ? focused : picked;
    const stage = noteText && opts.blank ? opts.blank : shown;
    const filtered = noteText ? blankFigure(stage.data, stage.layout, noteText, noteStation) : shown;
    plotDiv._wxBlank = !!noteText;
    const prepared = prepareScorecards(
      filtered,
      fig.data || [],
      focusKey
    );
    if (!opts.ownHover) quietHoverFigure(prepared);
    cards = prepared.cards;
    if (gapFig !== fig) {
      gapFig = fig;
      gapBase = scoreGapBase(fig.data, layout);
    }
    plotDiv._wxGapBase = gapBase;
    if (mounted) {
      let next;
      if (fresh) {
        fresh = false;
        plotDiv._wxRowFit = null;
        preSettle(plotDiv, prepared);
        next = prepared.layout;
      } else {
        next = mergeView(prepared.layout, captureView(plotDiv));
      }
      applyScoreGap(next, gapBase, plotAreaWidth(plotDiv, next));
      Plotly.react(plotDiv, prepared.data, next, config)
        .then(() => {
          syncSize(plotDiv);
          fitPlot(plotDiv);
        });
    } else {
      clearWait();
      preSettle(plotDiv, prepared);
      applyScoreGap(prepared.layout, gapBase, plotAreaWidth(plotDiv, prepared.layout));
      Plotly.newPlot(plotDiv, prepared.data, prepared.layout, config)
        .then(() => {
          mounted = true;
          plotDiv._wxDrawn = true;
          if (!opts.ownHover) wireChartHover(plotDiv);
          if (!opts.lite && !opts.ownHover) wireStationPick(plotDiv);
          plotDiv._wxWidth = plotDiv.clientWidth;
          if (!listening && typeof plotDiv.on === "function") {
            listening = true;
            plotDiv.on("plotly_restyle", syncScorecards);
            plotDiv.on("plotly_afterplot", () => fitCellLabels(plotDiv));
            plotDiv.on("plotly_relayout", scheduleGap);
          }
          fitCellLabels(plotDiv);
          plotDiv._wxSettlePending = true;
          if (paneIsActive(plotDiv)) settlePlot(plotDiv);
          else nextTask(() => settlePlot(plotDiv));
          for (const fn of drawnHooks.splice(0)) fn();
        });
    }
  };

  queueMount(plotDiv, () => {
    try {
      draw();
    } catch (e) {
      clearWait();
      ensureEmptyStyles();
      plotDiv.classList.add("wx-plot-empty");
      plotDiv.appendChild(el("div", "unavailable", "Chart failed to render."));
    }
  });

  watchResize(plotDiv, () => {
    if (!plotDiv._wxDrawn || !plotDiv._fullLayout) return;
    if (syncSize(plotDiv)) scheduleFit();
  });

  wrap._wxHasStation = (station) => {
    const key = focusKeyOf(station);
    return !!key && focusFigure(fig.data || [], layout, key).present;
  };

  wrap._wxNote = (text, station) => {
    const next = text || null;
    const nextStation = next ? station || null : null;
    if (next === noteText && nextStation === noteStation) return;
    noteText = next;
    noteStation = nextStation;
    fresh = true;
    if (!mounted) return;
    try {
      draw();
    } catch (e) {
      console.warn("chart note failed", e);
    }
  };

  wrap._wxFocus = (station) => {
    const key = station ? focusKeyOf(station) || null : null;
    if (key === focusKey) return;
    focusKey = key;
    if (!mounted) return;
    try {
      draw();
    } catch (e) {
      console.warn("chart focus failed", e);
    }
  };

  wrap._wxSetFigure = (nextFig) => {
    if (!nextFig || nextFig === fig) return;
    fig = nextFig;
    layout = Object.assign({}, nextFig.layout || {});
    delete layout.width;
    layout.autosize = true;
    layout.height = plotDiv.clientHeight || layout.height || 420;
    fresh = true;
    if (mounted) draw();
  };

  return wrap;
}

const CARD_ANIM_MS = 0;

const EXPAND_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
  '<path d="M9.7 6.3 13.5 2.5M10.3 2.5h3.2v3.2M6.3 9.7 2.5 13.5M5.7 13.5H2.5v-3.2"/></svg>';

const COLLAPSE_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
  '<path d="M13.5 2.5 9.7 6.3M9.7 3.1v3.2h3.2M2.5 13.5 6.3 9.7M6.3 12.9V9.7H3.1"/></svg>';

function ensureCardExpandStyles() {
  if (document.getElementById("wx-cardexpand-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-cardexpand-styles";
  st.textContent = [
    ".wx-expandable{position:relative;overflow:hidden;box-sizing:border-box;",
    "display:flex;flex-direction:column;",
    "transition:border-color .2s ease,box-shadow .24s ease;}",
    ".wx-expandable > .wx-graph{flex:1 1 auto;min-height:0;}",
    ".wx-expandable.wx-sized > .wx-graph > .wx-plot{height:100%!important;}",
    ".wx-expandable.wx-expanded{border-color:var(--line-strong);box-shadow:none;}",
    ".wx-card-collapsed{opacity:0;overflow:hidden;pointer-events:none;",
    "padding-left:0;padding-right:0;border-left-width:0;border-right-width:0;}",
    ".wx-expand-btn{position:absolute;top:8px;right:8px;z-index:30;width:26px;height:26px;",
    "padding:0;display:flex;align-items:center;justify-content:center;",
    "border:1px solid transparent;border-radius:var(--radius);background:transparent;",
    "color:var(--text-muted);cursor:pointer;opacity:0;",
    "transition:opacity .15s ease,background-color .15s ease,border-color .15s ease,color .15s ease;}",
    ".wx-expandable:hover .wx-expand-btn,.wx-insight-shell:hover .wx-expand-btn,",
    ".wx-expand-btn:focus-visible{opacity:1;}",
    ".wx-expanded > .wx-expand-btn{opacity:1;}",
    ".wx-expand-btn:hover{background:var(--hover);border-color:var(--line);",
    "color:var(--text);}",
    ".wx-expand-btn svg{width:15px;height:15px;fill:none;stroke:currentColor;",
    "stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round;}",
    ".wx-expandable .js-plotly-plot .modebar{transform:translateX(-30px)!important;}",
    ".wx-expandable .wx-stnf-float{right:40px;}",
    "@media (max-width:768px){.wx-expand-btn{display:none;}}",
  ].join("");
  document.head.appendChild(st);
}

function findGraphWrap(node) {
  if (!node) return null;
  if (node.classList && node.classList.contains("wx-graph")) return node;
  return node.querySelector ? node.querySelector(".wx-graph") : null;
}

function siblingCard(c) {
  const row = c.parentNode;
  if (!row || !row.classList || !row.classList.contains("wx-chart-row")) return null;
  for (const node of row.children) {
    if (node !== c && node.classList && node.classList.contains("wx-card")) return node;
  }
  return null;
}

function siblingGraphResize(sib) {
  if (!sib) return () => {};
  const gw = sib.querySelector(".wx-graph");
  if (gw && typeof gw._wxResize === "function") return gw._wxResize;
  const pd = sib.querySelector(".wx-plot");
  return () => {
    syncSize(pd);
  };
}

function setExpandButton(btn, on) {
  btn.innerHTML = on ? COLLAPSE_ICON : EXPAND_ICON;
  const label = on ? "Collapse" : "Expand";
  btn.setAttribute("aria-label", label);
  btn.setAttribute("aria-expanded", on ? "true" : "false");
}

function expandButton(onToggle) {
  const btn = el("button", "wx-expand-btn");
  btn.type = "button";
  setExpandButton(btn, false);
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    onToggle();
  });
  return btn;
}

const SEED_ORPHAN_MS = 20000;

const SEED_RETRY_MS = 120;

const _seedQueue = [];

let _seedRaf = 0;

let _seedTimer = 0;

function queueSeed(job) {
  job.born = performance.now();
  _seedQueue.push(job);
  kickSeeds();
}

function kickSeeds() {
  if (_seedRaf || !_seedQueue.length) return;
  if (_seedTimer) {
    clearTimeout(_seedTimer);
    _seedTimer = 0;
  }
  _seedRaf = requestAnimationFrame(flushSeeds);
}

function flushSeeds() {
  _seedRaf = 0;
  const now = performance.now();
  const jobs = _seedQueue.splice(0);
  const writes = [];
  for (const job of jobs) {
    if (job.done && job.done()) continue;
    if (!job.node.isConnected) {
      if (now - job.born < SEED_ORPHAN_MS) _seedQueue.push(job);
      continue;
    }
    const w = job.read();
    if (w) writes.push(w);
    else _seedQueue.push(job);
  }
  for (const w of writes) w.write();
  for (const w of writes) if (w.after) w.after();
  if (_seedQueue.length && !_seedTimer) {
    _seedTimer = setTimeout(() => {
      _seedTimer = 0;
      kickSeeds();
    }, SEED_RETRY_MS);
  }
}

function makeCardExpandable(c, child) {
  const graphWrap = findGraphWrap(child);
  if (!graphWrap) return;
  ensureCardExpandStyles();
  c.classList.add("wx-expandable");

  const plotDiv = graphWrap._wxPlotDiv || graphWrap.querySelector(".wx-plot");
  const resize = graphWrap._wxResize || (() => {
    syncSize(plotDiv);
  });

  let baseH = 0;
  let rowGap = 16;
  let expanded = false;
  let timer = 0;
  let quiet = false;
  let plain = false;

  queueSeed({
    node: c,
    done: () => !!c.style.height,
    read: () => {
      const h = Math.round(c.getBoundingClientRect().height);
      if (!h) return null;
      const want = Math.round(graphWrap._wxBaseHeight || 0);
      const have = plotDiv ? Math.round(plotDiv.getBoundingClientRect().height) : 0;
      const next = want && have < want ? h + (want - have) : h;
      return {
        write: () => {
          if (c.style.height) return;
          baseH = next;
          c.style.height = baseH + "px";
          c.classList.add("wx-sized");
        },
        after: () => resize(),
      };
    },
  });

  const rowOf = () => {
    const r = c.parentNode;
    return (r && r.classList && r.classList.contains("wx-chart-row")) ? r : null;
  };

  const targetHeight = (widens) => {
    const base = baseH || Math.round(c.getBoundingClientRect().height) || 452;
    if (widens) return base;
    return Math.min(4000, Math.max(Math.round(base * 1.6), base + 180));
  };

  const chromeSize = () => {
    const cr = c.getBoundingClientRect();
    const pr = plotDiv ? plotDiv.getBoundingClientRect() : null;
    if (!pr || !pr.width || !pr.height) return null;
    return [cr.width - pr.width, cr.height - pr.height];
  };

  const growWith = (from, chrome, finalW, finalH) => {
    if (!plotDiv || !chrome) return false;
    const fw = Math.round(finalW - chrome[0]);
    const fh = Math.round(finalH - chrome[1]);
    if (!(fw > 40) || fh < plotFloor(plotDiv)) return false;
    try {
      Plotly.relayout(plotDiv, { autosize: false, width: fw, height: fh });
    } catch (e) {
      return false;
    }
    return true;
  };

  const settle = () => {
    if (!plotDiv) return;
    if (plotDiv.layout) {
      delete plotDiv.layout.width;
      delete plotDiv.layout.height;
    }
    if (graphWrap && graphWrap._wxHold) return;
    if (!plotRoomy(plotDiv)) return;
    try {
      Plotly.relayout(plotDiv, { autosize: true });
    } catch (e) {}
    resize();
  };

  const apply = (on) => {
    if (on === expanded) return;
    if (!baseH) baseH = Math.round(c.getBoundingClientRect().height) || 452;
    expanded = on;
    setExpandButton(btn, on);

    const chrome = quiet ? null : chromeSize();

    c.classList.toggle("wx-expanded", on);

    const row = rowOf();
    const sib = row ? siblingCard(c) : null;
    let finalW = c.getBoundingClientRect().width;

    if (row && sib) {
      const rowW = row.clientWidth;
      const startC = c.getBoundingClientRect().width;
      const startS = sib.getBoundingClientRect().width;
      const startM = getComputedStyle(sib).marginLeft;
      if (on) rowGap = parseFloat(startM) || rowGap;
      c.style.flex = "0 0 auto";
      sib.style.flex = "0 0 auto";
      c.style.width = startC + "px";
      sib.style.width = startS + "px";
      sib.style.marginLeft = startM;
      void row.offsetWidth;
      if (on) {
        finalW = rowW;
        c.style.width = rowW + "px";
        sib.style.width = "0px";
        sib.style.marginLeft = "0px";
        sib.classList.add("wx-card-collapsed");
      } else {
        const half = Math.max(0, Math.round((rowW - rowGap) / 2));
        finalW = half;
        c.style.width = half + "px";
        sib.style.width = half + "px";
        sib.style.marginLeft = rowGap + "px";
        sib.classList.remove("wx-card-collapsed");
      }
    }

    const extra = typeof graphWrap._wxRowsSwap === "function" ? graphWrap._wxRowsSwap(on) : 0;
    const finalH = on ? targetHeight(!!(row && sib)) + extra : baseH;
    c.style.height = finalH + "px";
    growWith(null, chrome, finalW, finalH);

    if (timer) clearTimeout(timer);
    const done = () => {
      timer = 0;
      if (!expanded && sib) {
        c.style.width = "";
        c.style.flex = "";
        sib.style.width = "";
        sib.style.flex = "";
        sib.style.marginLeft = "";
      }
      settle();
      if (sib) siblingGraphResize(sib)();
    };
    if (quiet) done();
    else timer = setTimeout(done, CARD_ANIM_MS + 40);
  };

  c._wxNoAnim = (fn) => {
    const prev = c.style.transition;
    c.style.transition = "none";
    quiet = true;
    try {
      fn();
    } finally {
      void c.offsetWidth;
      c.style.transition = prev;
      quiet = false;
    }
  };

  c._wxRebase = (h) => {
    if (!(h > 0)) return;
    baseH = Math.round(h);
    c.classList.add("wx-sized");
    if (!expanded) {
      c.style.height = baseH + "px";
      return;
    }
    const r = rowOf();
    c.style.height = targetHeight(!!(r && siblingCard(c))) + "px";
    resize();
  };

  c._wxExpand = (on, noScale) => {
    plain = !!noScale;
    try {
      apply(!!on);
    } finally {
      plain = false;
    }
  };

  c._wxIsExpanded = () => expanded;

  const btn = expandButton(() => apply(!expanded));
  c.appendChild(btn);

  watchResize(c, () => {
    if (!expanded) return;
    const row = rowOf();
    if (row) c.style.width = row.clientWidth + "px";
    resize();
  });
}

function card(child, extraStyle, opts) {
  const c = el("div", "wx-card");
  if (extraStyle) Object.assign(c.style, extraStyle);
  c.appendChild(child);
  const fixed = !!(opts && opts.expandable === false);
  if (!isMobile() && !fixed) makeCardExpandable(c, child);
  return c;
}

function row(left, right) {
  const r = el("div", "wx-chart-row");
  r.appendChild(card(left));
  r.appendChild(card(right));
  return r;
}

const BOX_CARD_HEIGHT = 340;
const ROW_CARD_SCALE = 0.88;

function boxHeight() {
  return isMobile() ? undefined : Math.round(BOX_CARD_HEIGHT * heightScale());
}

function boxCard(fig) {
  return card(graph(fig, { height: boxHeight() }), null, { expandable: false });
}

const VOLCANO_MUTED = "#898785";

const VOLCANO_TINT_RH = "#56b4e9";

const VOLCANO_TINT_TEMP = "#e69f00";

const VOLCANO_TINT_OPACITY = 0.7;

const PRECIP_TINT = "#56b4e9";

const CHARGE_TINT = "#cc79a7";

const SKELETON_GRID = "#edebe9";

const SKELETON_MARGIN = { l: 50, r: 50, t: 60, b: 60 };

const SKELETON_KEEP = ["title", "height", "font", "template", "paper_bgcolor", "hoverlabel"];

function emptyChart(fig, c, kind) {
  if (!fig || !fig.layout || (Array.isArray(fig.data) && fig.data.length)) return fig;
  return skeletonChart(fig, c, kind);
}

function skeletonChart(fig, c, kind) {
  if (!fig || !fig.layout) return fig;
  const lay = {};
  for (const k of SKELETON_KEEP) if (k in fig.layout) lay[k] = fig.layout[k];
  lay.margin = Object.assign({}, SKELETON_MARGIN);
  lay.showlegend = false;
  lay.hovermode = false;
  const base = { visible: true, showgrid: true, gridcolor: SKELETON_GRID, zeroline: false, fixedrange: true };
  if (kind === "hours") {
    lay.xaxis = Object.assign({}, base, {
      type: "linear",
      range: [0, 24],
      tickmode: "array",
      tickvals: [0, 4, 8, 12, 16, 20, 24],
    });
  } else {
    const a = c && c._date_min;
    const b = c && c._date_max;
    lay.xaxis = Object.assign({}, base, { type: "date" }, a && b ? { range: [a, b] } : {});
  }
  lay.yaxis = Object.assign({}, base, {
    showgrid: false,
    range: [-0.5, 0.5],
    tickmode: "array",
    tickvals: [],
    ticktext: [],
  });
  lay.plot_bgcolor = "#ffffff";
  lay.meta = { wxSkeleton: true };
  lay.annotations = [{
    text: "No alerts",
    xref: "paper",
    yref: "paper",
    x: 0.5,
    y: 0.5,
    xanchor: "center",
    yanchor: "middle",
    showarrow: false,
    font: { size: 13, color: "#474543" },
  }];
  return Object.assign({}, fig, { data: [], layout: lay });
}

function volcanoGraph(fig, title, tint, c) {
  const titled = withTitle(fig, title);
  return rowGraph(tintMuted(emptyChart(titled, c, "hours"), tint), {
    blank: skeletonChart(titled, c, "hours"),
  });
}

function withTitle(fig, text) {
  if (!fig || !fig.layout || !text) return fig;
  const t = fig.layout.title;
  const has = t && (typeof t === "string" ? t : t.text);
  if (has) return fig;
  return Object.assign({}, fig, {
    layout: Object.assign({}, fig.layout, {
      title: {
        text: "<b>" + text + "</b>",
        font: { size: 14, color: "#2d2d2d" },
        x: 0,
        xanchor: "left",
        xref: "paper",
      },
    }),
  });
}

const PRECIP_CONTEXT_TRACE = "Rain (RH ≥ 40%)";

function markContext(fig, name) {
  if (!fig || !Array.isArray(fig.data)) return fig;
  return Object.assign({}, fig, {
    data: fig.data.map((tr) =>
      tr && tr.name === name
        ? Object.assign({}, tr, { meta: Object.assign({}, tr.meta, { wxContext: true }) })
        : tr
    ),
  });
}

function tintMuted(fig, tint) {
  if (!fig || !Array.isArray(fig.data)) return fig;
  let touched = false;
  const data = fig.data.map((tr) => {
    const mk = tr && tr.marker;
    if (!mk || typeof mk.color !== "string" || mk.color.toLowerCase() !== VOLCANO_MUTED) return tr;
    touched = true;
    const marker = Object.assign({}, mk, { color: tint });
    if (typeof marker.opacity === "number") marker.opacity = Math.max(marker.opacity, VOLCANO_TINT_OPACITY);
    return Object.assign({}, tr, { marker: marker });
  });
  return touched ? Object.assign({}, fig, { data: data }) : fig;
}

function rowGraph(fig, opts) {
  const o = Object.assign({}, opts);
  if (!isMobile() && !o.height) {
    const natural = (fig && fig.layout && fig.layout.height) || 420;
    o.height = Math.round(natural * ROW_CARD_SCALE * heightScale());
  }
  return graph(fig, o);
}

const GANTT_ROW_MIN_PX = 22;

function ganttStationRows(fig) {
  if (!fig || !Array.isArray(fig.data) || !fig.layout || fig.layout.yaxis2) return null;
  const ya = fig.layout.yaxis;
  const tickvals = ya ? decodeArray(ya.tickvals) : null;
  const ticktext = ya ? decodeArray(ya.ticktext) : null;
  if (!tickvals || !ticktext || tickvals.length !== ticktext.length) return null;
  const bars = fig.data.filter((tr) => tr && tr.type === "bar" && tr.orientation === "h");
  if (!bars.length) return null;
  const hours = new Map();
  for (const tr of bars) {
    const ys = decodeArray(tr.y);
    const xs = decodeArray(tr.x);
    if (!ys || !xs) return null;
    for (let i = 0; i < ys.length && i < xs.length; i++) {
      const k = Number(ys[i]);
      const v = Number(xs[i]);
      if (!Number.isFinite(k) || !Number.isFinite(v)) continue;
      hours.set(k, (hours.get(k) || 0) + v);
    }
  }
  return { ticks: Array.from(tickvals, Number), text: Array.from(ticktext), hours: hours };
}

function stationRowsOf(tr) {
  if (!tr || (tr.yaxis && tr.yaxis !== "y")) return null;
  const ys = decodeArray(tr.y);
  if (!ys || !ys.length) return null;
  for (const v of ys) if (v !== null && v !== undefined && !Number.isFinite(Number(v))) return null;
  return ys;
}

function trimGanttTrace(tr, ys, keep, remap) {
  const idx = [];
  for (let i = 0; i < ys.length; i++) if (keep.has(Number(ys[i]))) idx.push(i);
  const n = ys.length;
  const pick = (v) => {
    const a = decodeArray(v);
    return a && a.length === n ? idx.map((i) => a[i]) : v;
  };
  const out = {};
  for (const key of Object.keys(tr)) {
    const v = tr[key];
    if (key === "y") {
      out.y = idx.map((i) => remap.get(Number(ys[i])));
    } else if (v && typeof v === "object" && !Array.isArray(v) && !ArrayBuffer.isView(v) && typeof v.bdata !== "string") {
      const sub = {};
      for (const sk of Object.keys(v)) sub[sk] = pick(v[sk]);
      out[key] = sub;
    } else {
      out[key] = pick(v);
    }
  }
  return out;
}

function compactGantt(fig, rows) {
  const info = ganttStationRows(fig);
  if (!info) return null;
  const total = info.ticks.length;
  if (total <= rows) return null;
  const ranked = info.ticks.slice().sort((a, b) =>
    (info.hours.get(b) || 0) - (info.hours.get(a) || 0) || a - b
  );
  const keep = new Set(ranked.slice(0, rows));
  const order = [];
  info.ticks.forEach((v, i) => {
    if (keep.has(v)) order.push({ v: v, i: i });
  });
  const remap = new Map(order.map((o, j) => [o.v, j]));
  const data = fig.data.map((tr) => {
    const ys = stationRowsOf(tr);
    return ys ? trimGanttTrace(tr, ys, keep, remap) : tr;
  });
  const ya = fig.layout.yaxis;
  const reversed =
    ya.autorange === "reversed" ||
    (Array.isArray(ya.range) && ya.range[0] > ya.range[1]);
  const yaxis = Object.assign({}, ya, {
    tickvals: order.map((o, j) => j),
    ticktext: order.map((o) => info.text[o.i]),
  });
  if (Array.isArray(ya.range)) {
    yaxis.range = reversed ? [order.length - 0.5, -0.5] : [-0.5, order.length - 0.5];
  }
  const layout = Object.assign({}, fig.layout, {
    yaxis: yaxis,
  });
  return { data: data, layout: layout, shown: order.length, total: total };
}

function ganttRowGraph(fig, partner, compactor) {
  if (isMobile() || !fig || !fig.layout) return rowGraph(fig);
  const natural = fig.layout.height || 420;
  const cap = (partner && partner.layout && partner.layout.height) || natural;
  if (natural <= cap) return rowGraph(fig);
  const scale = ROW_CARD_SCALE * heightScale();
  const compactH = Math.round(cap * scale);
  const fullH = Math.round(natural * scale);
  const len = compactH - marginSide(fig.layout, "t") - marginSide(fig.layout, "b");
  const rows = Math.max(1, Math.floor(len / GANTT_ROW_MIN_PX));
  const compact = (compactor || compactGantt)(fig, rows);
  if (!compact) return rowGraph(fig, { height: compactH });
  const g = graph(compact, { height: compactH });
  g._wxFullFig = fig;
  g._wxRowsBox = rowsToggle(g, fig, compact, Math.max(0, fullH - compactH));
  return g;
}

function ensureRowsToggleStyles() {
  ensureGridToggleStyles();
  if (document.getElementById("wx-rows-toggle-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-rows-toggle-styles";
  st.textContent = [
    ".wx-rows-toggle{position:absolute;top:24px;right:8px;z-index:25;",
    "user-select:none;}",
  ].join("");
  document.head.appendChild(st);
}

function rowsToggleBox(onChange) {
  ensureRowsToggleStyles();
  const box = el("div", "wx-grid-seg wx-rows-toggle");
  const btn = el("button", null, "Show all");
  btn.type = "button";
  let all = false;
  btn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    all = !all;
    btn.textContent = all ? "Show fewer" : "Show all";
    onChange(all);
  });
  box.appendChild(btn);
  box._wxAll = () => all;
  return box;
}

function rowsToggle(g, full, compact, extra) {
  const box = rowsToggleBox((all) => {
    const c = g.closest ? g.closest(".wx-card") : null;
    const delta = all ? extra : -extra;
    if (c && typeof c._wxRebase === "function" && delta) {
      if (c.parentNode && c.parentNode.classList.contains("wx-chart-row")) {
        c.parentNode.style.alignItems = "flex-start";
      }
      const open = typeof c._wxIsExpanded === "function" && c._wxIsExpanded();
      const resize = () => {
        if (open) c._wxExpand(false);
        const h0 = Math.round(c.getBoundingClientRect().height);
        c._wxRebase(Math.max(0, h0 + delta));
        if (open) c._wxExpand(true);
      };
      if (typeof c._wxNoAnim === "function") c._wxNoAnim(resize);
      else resize();
    }
    g._wxSetFigure(all ? full : compact);
  });
  g._wxRowsSwap = (on) => (on && box._wxAll() ? extra : 0);
  g.style.position = "relative";
  g.appendChild(box);
  return box;
}

function pickPoints(tr, idx, n) {
  const pick = (v) => {
    if (typeof v === "string") return v;
    const a = decodeArray(v);
    return a && a.length === n ? idx.map((i) => a[i]) : v;
  };
  const out = {};
  for (const key of Object.keys(tr)) {
    const v = tr[key];
    if (v && typeof v === "object" && !Array.isArray(v) && !ArrayBuffer.isView(v) && typeof v.bdata !== "string") {
      const sub = {};
      for (const sk of Object.keys(v)) sub[sk] = pick(v[sk]);
      out[key] = sub;
    } else {
      out[key] = pick(v);
    }
  }
  return out;
}

function trimHeatRows(tr, rows) {
  const ys = decodeArray(tr.y);
  if (!ys || ys.length <= rows) return tr;
  const out = Object.assign({}, tr, { y: ys.slice(0, rows) });
  for (const key of ["z", "text", "hovertext", "customdata"]) {
    const v = tr[key];
    if (Array.isArray(v) && v.length === ys.length) out[key] = v.slice(0, rows);
  }
  return out;
}

function compactCategoryRows(fig, rows) {
  if (!fig || !fig.layout || !Array.isArray(fig.data)) return null;
  const ya = fig.layout.yaxis;
  const order = ya ? decodeArray(ya.categoryarray) : null;
  if (!order || order.length <= rows) return null;
  const keep = new Set(order.slice(0, rows).map(String));
  const layout = Object.assign({}, fig.layout, {
    yaxis: Object.assign({}, ya, { categoryarray: order.slice(0, rows) }),
  });
  const data = fig.data.map((tr) => {
    if (!tr) return tr;
    if (isHeatmap(tr)) {
      const key = axisLayoutKey(tr.yaxis, "y");
      const ax = layout[key];
      const cats = ax ? decodeArray(ax.categoryarray) : null;
      if (cats && cats.length > rows) {
        layout[key] = Object.assign({}, ax, { categoryarray: cats.slice(0, rows) });
      }
      return trimHeatRows(tr, rows);
    }
    if ((tr.yaxis || "y") !== "y") return tr;
    const ys = decodeArray(tr.y);
    if (!ys) return tr;
    const idx = [];
    ys.forEach((v, i) => {
      if (keep.has(String(v))) idx.push(i);
    });
    return pickPoints(tr, idx, ys.length);
  });
  return { data: data, layout: layout, shown: rows, total: order.length };
}

function parcoordsStationDim(tr) {
  const dims = (tr && tr.dimensions) || [];
  for (let i = 0; i < dims.length; i++) {
    const d = dims[i];
    if (d && decodeArray(d.ticktext) && decodeArray(d.tickvals)) return i;
  }
  return -1;
}

function compactParcoords(fig, rows) {
  const tr = fig && Array.isArray(fig.data) && fig.data.length === 1 ? fig.data[0] : null;
  if (!tr || tr.type !== "parcoords") return null;
  const at = parcoordsStationDim(tr);
  if (at < 0) return null;
  const dim = tr.dimensions[at];
  const ticks = decodeArray(dim.tickvals).map(Number);
  const text = decodeArray(dim.ticktext);
  const vals = decodeArray(dim.values);
  if (!vals || ticks.length <= rows) return null;
  const top = ticks.slice().sort((a, b) => a - b).slice(0, rows);
  const keep = new Set(top);
  const idx = [];
  vals.forEach((v, i) => {
    if (keep.has(Number(v))) idx.push(i);
  });
  const n = vals.length;
  const pick = (v) => {
    const a = decodeArray(v);
    return a && a.length === n ? idx.map((i) => a[i]) : v;
  };
  const dims = tr.dimensions.map((d, i) => {
    const out = Object.assign({}, d, { values: pick(d.values) });
    if (i === at) {
      const pairs = ticks.map((t, k) => [t, text[k]]).filter((p) => keep.has(p[0]));
      out.tickvals = pairs.map((p) => p[0]);
      out.ticktext = pairs.map((p) => p[1]);
      out.range = [top[0], top[top.length - 1]];
    }
    return out;
  });
  const line = Object.assign({}, tr.line);
  if (line.color !== undefined) line.color = pick(line.color);
  const data = [Object.assign({}, tr, { dimensions: dims, line: line })];
  const layout = Object.assign({}, fig.layout);
  return { data: data, layout: layout, shown: top.length, total: ticks.length };
}

function parcoordsRowGraph(fig) {
  if (isMobile() || !fig || !fig.layout) return rowGraph(fig);
  const tr = Array.isArray(fig.data) ? fig.data[0] : null;
  if (!tr || tr.type !== "parcoords") return rowGraph(fig);
  const natural = fig.layout.height || 420;
  const h = Math.round(natural * ROW_CARD_SCALE * heightScale());
  const dom = (tr.domain && Array.isArray(tr.domain.y) && tr.domain.y) || [0, 1];
  const span = Math.max(0.1, Number(dom[1]) - Number(dom[0]));
  const t = marginSide(fig.layout, "t");
  const b = marginSide(fig.layout, "b");
  const rows = Math.max(1, Math.floor(((h - t - b) * span) / GANTT_ROW_MIN_PX));
  const compact = compactParcoords(fig, rows);
  if (!compact) return rowGraph(fig, { height: h });
  const need = Math.ceil((compact.total * GANTT_ROW_MIN_PX) / span) + t + b;
  const g = graph(compact, { height: h });
  g._wxFullFig = fig;
  g._wxRowsBox = rowsToggle(g, fig, compact, Math.max(0, need - h));
  return g;
}

function compactDataGantt(fig, cap) {
  const rows = fig && fig.layout ? ganttRows(fig.layout) : null;
  if (!rows) return null;
  const len = cap - marginSide(fig.layout, "t") - marginSide(fig.layout, "b");
  const budget = Math.max(1, Math.floor(len / GANTT_ROW_MIN_PX));
  if (rows.labels.length <= budget) return null;
  const owners = ganttRowOwners(rows.labels);
  const groups = [];
  owners.forEach((owner, i) => {
    const key = owner ? neighbourKey(owner) : "#" + i;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(i);
    else groups.push({ key: key, rows: [i] });
  });
  const total = new Set(groups.map((gr) => gr.key)).size;
  const picked = [];
  let used = 0;
  for (const gr of groups) {
    if (picked.length && used + gr.rows.length > budget) break;
    picked.push(gr);
    used += gr.rows.length;
  }
  if (picked.length === groups.length) return null;
  const kept = [];
  const keep = new Map();
  for (const gr of picked) {
    for (const i of gr.rows) {
      keep.set(Math.round(Number(rows.vals[i])), kept.length);
      kept.push(rows.labels[i]);
    }
  }
  const out = ganttRebuild(fig, kept, keep, keep, null);
  const shown = new Set(picked.map((gr) => gr.key)).size;
  out.layout.height = Math.max(GANTT_PANEL_MIN, Math.min(cap, out.layout.height));
  return { fig: out, shown: shown, total: total };
}

function ensureEmptyStyles() {
  if (document.getElementById("wx-empty-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-empty-styles";
  st.textContent = [
    ".wx-plot-empty{display:flex;align-items:center;justify-content:center;",
    "min-height:120px;box-sizing:border-box;}",
    ".wx-plot-empty > .unavailable{padding:0;font-size:12px;color:var(--text-muted);",
    "text-align:center;}",
  ].join("");
  document.head.appendChild(st);
}

function unavailable() {
  ensureEmptyStyles();
  const box = el("div", "wx-card wx-plot-empty");
  box.appendChild(el("div", "unavailable", "Chart data unavailable."));
  return box;
}

function stripTitle(figDict) {
  if (!figDict || !figDict.layout) return figDict;
  const fig = deepClone(figDict);
  delete fig.layout.title;
  const margin = fig.layout.margin || {};
  const top = typeof margin.t === "number" ? Math.min(margin.t, 40) : 40;
  fig.layout.margin = Object.assign({}, margin, { t: top });
  return fig;
}

function annotateEmptyPanels(figDict, message, subtitle) {
  if (!figDict || !figDict.layout || !Array.isArray(figDict.data)) return figDict;

  const used = usedAxisIds(figDict.data);
  const fig = deepClone(figDict);
  const layout = fig.layout;
  const notes = [];
  const fillers = [];

  for (const key of Object.keys(layout)) {
    if (!/^xaxis\d*$/.test(key)) continue;
    const ax = layout[key];
    if (!ax || !Array.isArray(ax.domain)) continue;
    const idx = key === "xaxis" ? "" : key.slice(5);
    const axisId = "x" + idx;
    if (used.has(axisId)) continue;

    let ykey = "yaxis" + idx;
    if (typeof ax.anchor === "string" && /^y\d*$/.test(ax.anchor)) {
      ykey = "yaxis" + ax.anchor.slice(1);
    }
    const ay = layout[ykey];
    if (!ay || !Array.isArray(ay.domain)) continue;

    const blank = {
      showgrid: false, zeroline: false, showline: false,
      showticklabels: false, ticks: "", title: { text: "" },
    };
    Object.assign(ax, blank);
    Object.assign(ay, blank);

    const cx = (ax.domain[0] + ax.domain[1]) / 2;
    const cy = (ay.domain[0] + ay.domain[1]) / 2;

    notes.push({
      text: message,
      xref: "paper", yref: "paper",
      x: cx, y: subtitle ? cy + 0.03 : cy,
      xanchor: "center", yanchor: "middle",
      showarrow: false,
      font: { size: 12, color: "#6b6966" },
    });
    if (subtitle) {
      notes.push({
        text: subtitle,
        xref: "paper", yref: "paper",
        x: cx, y: cy - 0.05,
        xanchor: "center", yanchor: "middle",
        showarrow: false,
        font: { size: 11, color: "#6b6966" },
      });
    }

    fillers.push({
      type: "scatter", mode: "markers", x: [], y: [],
      xaxis: axisId, yaxis: "y" + (ykey === "yaxis" ? "" : ykey.slice(5)),
      showlegend: false, hoverinfo: "skip",
    });
  }

  if (!notes.length) return figDict;

  layout.annotations = (layout.annotations || []).concat(notes);
  fig.data = fig.data.concat(fillers);
  return fig;
}

function ensureGridToggleStyles() {
  if (document.getElementById("wx-gridtoggle-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-gridtoggle-styles";
  st.textContent = [
    ".wx-grid-toggle{display:flex;align-items:center;justify-content:flex-end;",
    "gap:14px;min-height:26px;margin:4px 0 2px 0;padding:0 40px 0 6px;",
    "user-select:none;}",
    ".wx-grid-toggle .wx-stnf{flex:0 0 auto;margin:0;height:auto;}",
    ".wx-grid-seg{display:inline-flex;align-items:center;gap:2px;flex:0 0 auto;}",
    ".wx-grid-seg button{font-family:inherit;font-size:12px;font-weight:400;",
    "line-height:1.4;color:var(--text-muted);",
    "background:transparent;border:1px solid transparent;border-radius:var(--radius);",
    "padding:2px 9px;margin:0;cursor:pointer;",
    "transition:color .12s ease,border-color .12s ease,background-color .12s ease;}",
    ".wx-grid-seg button:hover{color:var(--text);",
    "border-color:var(--line);}",
    ".wx-grid-seg button.on{color:var(--text);background:var(--hover);",
    "border-color:var(--line);}",
    ".wx-grid-toggle label{display:inline-flex;align-items:center;gap:6px;cursor:pointer;",
    "font-family:inherit;font-size:12px;font-weight:400;",
    "text-transform:none;color:var(--text-muted);background:transparent;",
    "border:1px solid transparent;border-radius:var(--radius);padding:2px 8px 2px 6px;",
    "transition:color .12s ease,border-color .12s ease;}",
    ".wx-grid-toggle label:hover{color:var(--text);border-color:var(--line);}",
    ".wx-grid-toggle label.on{color:var(--text);}",
    ".wx-grid-mode{display:none;flex:0 0 auto;align-items:center;gap:4px;",
    "font-family:inherit;font-size:12px;font-weight:400;",
    "line-height:1.4;color:var(--text-muted);background:transparent;",
    "border:none;border-radius:0;padding:0;margin:0;cursor:pointer;",
    "transition:color .12s ease;}",
    ".wx-grid-mode.show{display:inline-flex;}",
    ".wx-grid-mode.wx-grid-mode,.wx-grid-mode.wx-grid-mode:hover,",
    ".wx-grid-mode.wx-grid-mode:focus,.wx-grid-mode.wx-grid-mode:active{",
    "background:transparent;border:none;box-shadow:none;border-radius:0;padding:0;}",
    ".wx-grid-mode:hover{color:var(--text);}",
    ".wx-grid-mode.on{color:var(--text);}",
    ".wx-grid-mode .box{width:11px;height:11px;flex:0 0 auto;border-radius:2px;",
    "border:1px solid currentColor;background:transparent;opacity:.55;",
    "box-sizing:border-box;display:inline-flex;align-items:center;",
    "justify-content:center;}",
    ".wx-grid-mode.on .box{opacity:1;}",
    ".wx-grid-mode .box svg{width:9px;height:9px;fill:none;stroke:currentColor;",
    "stroke-width:2;stroke-linecap:round;stroke-linejoin:round;opacity:0;}",
    ".wx-grid-mode.on .box svg{opacity:1;}",
    ".wx-grid-toggle input[type=\"checkbox\"]{cursor:pointer;width:12px;height:12px;margin:0;",
    "accent-color:var(--accent);}",
    ".wx-grid-headwrap{display:none;align-items:baseline;margin-right:auto;",
    "min-width:0;flex:0 1 auto;}",
    ".wx-grid-headwrap.show{display:flex;}",
    ".wx-grid-head{display:none;min-width:0;flex:0 1 auto;",
    "font-size:13px;font-weight:700;color:var(--text);",
    "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
    ".wx-grid-head.show{display:block;}",
    "@media (max-width:768px){.wx-grid-toggle{min-height:0;margin:2px 0;",
    "padding:0 6px;}}",
  ].join("");
  document.head.appendChild(st);
}

function ensureGridHoldStyles() {
  if (document.getElementById("wx-gridhold-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-gridhold-styles";
  st.textContent = [
    ".station-grid.wx-grid-hold{position:relative;}",
    ".wx-grid-holdspin{display:none;}",
    ".station-grid.wx-grid-hold > .wx-graph{visibility:hidden;}",
    ".station-grid.wx-grid-hold > .wx-grid-holdspin{display:flex;position:absolute;",
    "left:0;right:0;top:0;bottom:0;height:auto;z-index:2;}",
  ].join("");
  document.head.appendChild(st);
}

const GRID_STATION_RE = /<b>(.*?)<\/b>/;

function gridTraceStation(tr) {
  if (!tr) return null;
  if (tr.meta && typeof tr.meta.station === "string") {
    const name = tr.meta.station.trim();
    if (name) return name;
  }
  const ht = traceTemplate(tr);
  if (!ht) return null;
  const m = GRID_STATION_RE.exec(ht);
  return m ? m[1].trim() : null;
}

function gridAxisStations(fig) {
  const map = new Map();
  for (const tr of (fig && fig.data) || []) {
    const id = (tr && tr.xaxis) || "x";
    if (map.has(id)) continue;
    const name = gridTraceStation(tr);
    if (name) map.set(id, name);
  }
  return map;
}

function cloneLayout(layout) {
  if (!layout) return {};
  const tpl = layout.template;
  if (!tpl) return deepClone(layout);
  const rest = Object.assign({}, layout);
  delete rest.template;
  const out = deepClone(rest);
  out.template = tpl;
  return out;
}

const INSTALL_SWATCH_FALLBACK = "#474543";

function isAlertTrace(tr) {
  if (!tr) return false;
  if (tr.meta && tr.meta.band_hover) return true;
  return tr.mode === "markers" && !(tr.hovertemplate || tr.wxTemplate);
}

function bandHoverBody(text) {
  const parts = String(text).split("<br>");
  const rest = parts[0].indexOf("<b>") === 0 ? parts.slice(1) : parts;
  const out = rest.join("<br>").trim();
  return out || null;
}

const BAND_GLYPH_FALLBACK = "rgb(137, 135, 133)";

const BAND_FILL_FALLBACK = "rgba(137, 135, 133, 0.22)";

function bandTraceFill(tr, layout) {
  const xid = tr.xaxis || "x";
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of decodeArray(tr.x) || []) {
    if (v === null || v === undefined) continue;
    const t = stampMs(v);
    if (!isFinite(t)) continue;
    if (t < lo) lo = t;
    if (t > hi) hi = t;
  }
  let best = null;
  let gap = Infinity;
  for (const sh of (layout && layout.shapes) || []) {
    if (!sh || sh.type !== "rect" || typeof sh.xref !== "string") continue;
    if (sh.xref.split(" ")[0] !== xid) continue;
    if (!solid(sh.fillcolor)) continue;
    const a = stampMs(sh.x0);
    const b = stampMs(sh.x1);
    if (!isFinite(a) || !isFinite(b)) continue;
    const d = isFinite(lo)
      ? Math.abs(Math.min(a, b) - lo) + Math.abs(Math.max(a, b) - hi)
      : 0;
    if (d < gap) {
      gap = d;
      best = sh.fillcolor;
    }
  }
  return best || BAND_FILL_FALLBACK;
}

const BAND_HOVER_STEP_MS = 3600000;

function bandHourPoints(tr) {
  const xs = decodeArray(tr.x) || [];
  const ys = decodeArray(tr.y) || [];
  const segs = [];
  let seg = null;
  for (let i = 0; i < xs.length; i++) {
    const v = xs[i];
    if (v === null || v === undefined) {
      seg = null;
      continue;
    }
    const t = stampMs(v);
    if (!isFinite(t)) continue;
    if (!seg) {
      seg = { lo: t, hi: t, ylo: Infinity, yhi: -Infinity };
      segs.push(seg);
    }
    if (t < seg.lo) seg.lo = t;
    if (t > seg.hi) seg.hi = t;
    const y = Number(ys[i]);
    if (isFinite(y)) {
      if (y < seg.ylo) seg.ylo = y;
      if (y > seg.yhi) seg.yhi = y;
    }
  }
  const seen = new Set();
  const x = [];
  const y = [];
  segs.sort((a, b) => a.lo - b.lo);
  for (const s of segs) {
    const key = s.lo + "-" + s.hi;
    if (seen.has(key)) continue;
    seen.add(key);
    const ylo = isFinite(s.ylo) ? s.ylo : 0;
    const yhi = isFinite(s.yhi) ? s.yhi : ylo;
    if (x.length) {
      x.push(null);
      y.push(null);
    }
    let k = 0;
    for (let t = s.lo; t <= s.hi; t += BAND_HOVER_STEP_MS) {
      x.push(isoStampMs(t));
      y.push(k % 2 ? yhi : ylo);
      k++;
    }
    if (k === 1) {
      x.push(isoStampMs(s.lo));
      y.push(yhi);
    }
  }
  return x.length ? { x: x, y: y } : null;
}

function isoStampMs(ms) {
  const d = new Date(ms);
  const p = (v) => String(v).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
    `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`
  );
}

function unifiedBandTrace(tr, layout) {
  if (!tr || !tr.meta || !tr.meta.band_hover) return tr;
  let out = tr;
  if (!tr.hovertemplate && typeof tr.text === "string" && tr.text) {
    const body = bandHoverBody(tr.text);
    if (body) {
      out = Object.assign({}, tr);
      out.hovertemplate = body + "<extra></extra>";
      out.hoveron = "points";
      delete out.hoverinfo;
      const hours = bandHourPoints(tr);
      if (hours) {
        out.x = hours.x;
        out.y = hours.y;
        out.fill = "none";
      }
    }
  }
  if (layout && !tr.meta.band_fill) {
    if (out === tr) out = Object.assign({}, tr);
    out.meta = Object.assign({}, tr.meta, { band_fill: bandTraceFill(tr, layout) });
  }
  return out;
}

function wireGridHoverReach(wrap) {
  wireHoverReach(wrap._wxGridPlot);
}

function fitHoverReach(pd) {
  const fl = pd && pd._fullLayout;
  if (!fl) return;
  let step = Infinity;
  for (const key of Object.keys(fl)) {
    if (!/^xaxis\d*$/.test(key)) continue;
    const ax = fl[key];
    if (!ax || ax.visible === false || ax.type !== "date" || !(ax._length > 0)) continue;
    const r = Array.isArray(ax._rl)
      ? ax._rl
      : Array.isArray(ax.range) ? ax.range.map(stampMs) : null;
    if (!r || !isFinite(r[0]) || !isFinite(r[1])) continue;
    const span = Math.abs(r[1] - r[0]);
    if (!(span > 0)) continue;
    const px = (ax._length * BAND_HOVER_STEP_MS) / span;
    if (px < step) step = px;
  }
  if (!isFinite(step)) return;
  const reach = Math.max(1, Math.floor(step / 2));
  if (fl.hoverdistance !== reach) fl.hoverdistance = reach;
  if (pd.layout && pd.layout.hoverdistance !== reach) pd.layout.hoverdistance = reach;
}

function wireHoverReach(pd) {
  if (!pd || typeof pd.on !== "function" || pd._wxHoverReachWired) return;
  pd._wxHoverReachWired = true;
  fitHoverReach(pd);
  pd.on("plotly_afterplot", () => fitHoverReach(pd));
  pd.on("plotly_relayout", () => fitHoverReach(pd));
}

function overlayHoverTemplate(ht) {
  if (typeof ht !== "string") return ht;
  return ht.replace(/<br>%\{x(\|[^}]*)?\}/g, "");
}

function cumulativeHoverTemplate(ht) {
  if (typeof ht !== "string") return ht;
  return ht.replace(CUMULATIVE_HOVER_RE, "$1 total:");
}

function cumulativeTraces(data) {
  const totals = new Map();
  const out = [];
  for (const tr of data || []) {
    const y = tr && !isAlertTrace(tr) ? decodeArray(tr.y) : null;
    if (!y) {
      out.push(tr);
      continue;
    }
    const id = tr.xaxis || "x";
    let total = totals.get(id) || 0;
    const sums = new Array(y.length);
    for (let i = 0; i < y.length; i++) {
      const v = y[i] === null || y[i] === undefined ? NaN : Number(y[i]);
      if (isFinite(v)) {
        total += Math.max(0, v);
        sums[i] = Math.round(total * 1000) / 1000;
      } else {
        sums[i] = null;
      }
    }
    totals.set(id, total);
    const next = Object.assign({}, tr, { y: sums });
    if (tr.hovertemplate) {
      next.hovertemplate = cumulativeHoverTemplate(tr.hovertemplate);
    }
    out.push(next);
  }
  return out;
}

function gridStationNames(fig) {
  const anns = (fig && fig.layout && fig.layout.annotations) || [];
  const names = [];
  const seen = new Set();
  for (const a of anns) {
    if (!a || typeof a.text !== "string") continue;
    const t = a.text.replace(/<[^>]*>/g, "").trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    names.push(t);
  }
  return names;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stationRanges(text, names) {
  const ordered = names.slice().sort((a, b) => b.length - a.length);
  const re = new RegExp("(?:" + ordered.map(escapeRegex).join("|") + ")", "g");
  const ranges = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    const from = m.index;
    const to = from + m[0].length;
    const prev = from > 0 ? text.charAt(from - 1) : " ";
    const next = to < text.length ? text.charAt(to) : " ";
    if (/[A-Za-z0-9]/.test(prev) || /[A-Za-z0-9]/.test(next)) continue;
    ranges.push({ start: from, end: to, name: m[0] });
  }

  const exact = new Set(names);
  let offset = 0;
  for (const line of text.split("\n")) {
    const colon = line.indexOf(":");
    if (colon > 0 && colon <= 44) {
      const label = line.slice(0, colon).trim();
      if (label && label === label.toUpperCase()) {
        const from = offset + line.indexOf(label);
        const to = from + label.length;
        const covered = ranges.some(r => r.start < to && r.end > from);
        if (!covered) {
          let hit = exact.has(label) ? label : null;
          if (!hit) hit = ordered.find(n => n.indexOf(label) === 0 || label.indexOf(n) === 0);
          if (hit) ranges.push({ start: from, end: to, name: hit });
        }
      }
    }
    offset += line.length + 1;
  }

  ranges.sort((a, b) => a.start - b.start);
  const out = [];
  let lastEnd = -1;
  for (const r of ranges) {
    if (r.start < lastEnd) continue;
    out.push(r);
    lastEnd = r.end;
  }
  return out;
}

function applyStationRanges(block, ranges, onPick) {
  const nodes = [];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, null);
  let pos = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const len = node.nodeValue.length;
    nodes.push({ node: node, start: pos, end: pos + len });
    pos += len;
  }

  const groups = new Map();

  for (const item of nodes) {
    const hits = [];
    ranges.forEach((r, id) => {
      const s = Math.max(r.start, item.start);
      const e = Math.min(r.end, item.end);
      if (e > s) hits.push({ s: s - item.start, e: e - item.start, id: id, name: r.name });
    });
    if (!hits.length) continue;
    hits.sort((a, b) => a.s - b.s);

    const text = item.node.nodeValue;
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const hit of hits) {
      if (hit.s > last) frag.appendChild(document.createTextNode(text.slice(last, hit.s)));
      const span = el("span", "wx-stn-link");
      span.textContent = text.slice(hit.s, hit.e);
      span.dataset.station = hit.name;
      span.title = "Open " + hit.name + " chart";
      span.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onPick(hit.name);
      });
      frag.appendChild(span);
      if (!groups.has(hit.id)) groups.set(hit.id, []);
      groups.get(hit.id).push(span);
      last = hit.e;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    if (item.node.parentNode) item.node.parentNode.replaceChild(frag, item.node);
  }

  for (const spans of groups.values()) {
    const set = (on) => {
      for (const s of spans) s.classList.toggle("wx-stn-hot", on);
    };
    for (const span of spans) {
      span.addEventListener("mouseenter", () => set(true));
      span.addEventListener("mouseleave", () => set(false));
    }
  }
}

function linkifyStations(root, names, onPick) {
  if (!root || !names || !names.length) return;
  let blocks = root.querySelectorAll ? root.querySelectorAll("code") : null;
  if (!blocks || !blocks.length) blocks = [root];
  for (const block of blocks) {
    const text = block.textContent || "";
    if (!text) continue;
    const ranges = stationRanges(text, names);
    if (ranges.length) applyStationRanges(block, ranges, onPick);
  }
}

function ensureInsightStyles() {
  if (document.getElementById("wx-insight-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-insight-styles";
  st.textContent = [
    ".wx-insight-shell{position:relative;margin-bottom:16px;}",
    ".wx-insight-shell > .wx-ov-wrap{height:max(180px,20vh);max-height:max(180px,20vh);",
    "box-sizing:border-box;}",
    ".wx-insight-shell.wx-expanded > .wx-ov-wrap{height:auto;}",
    ".wx-insight-shell.wx-filtered > .wx-ov-wrap{height:auto;}",
    ".wx-insight-shell.wx-filtered tbody > tr:not(.wx-hit){display:none!important;}",
    ".wx-insight-shell.wx-filtered tbody > tr.wx-hit{display:table-row!important;}",
    ".wx-insight-shell.wx-filtered .wx-ov-row{cursor:default;pointer-events:none;}",
    ".wx-insight-shell.wx-filtered .wx-ov-row td{background:transparent!important;}",
    ".wx-insight-shell.wx-filtered > .wx-expand-btn{display:none!important;}",
    ".wx-insight-shell > .wx-expand-btn{top:1px;right:4px;background:var(--surface);",
    "border-color:var(--line);}",
    ".wx-stn-link{cursor:pointer;border-bottom:1px dotted currentColor;}",
    ".wx-stn-link.wx-stn-hot{background:var(--selected-strong);}",
    "@media (max-width:768px){.wx-insight-shell{margin-bottom:10px;}}",
  ].join("");
  document.head.appendChild(st);
}

function makeBoxExpandable(shell, target) {
  ensureCardExpandStyles();
  const baseMax = Math.round(parseFloat(getComputedStyle(target).maxHeight)) || 180;
  let expanded = false;
  let timer = 0;

  const btn = expandButton(() => {
    expanded = !expanded;
    setExpandButton(btn, expanded);
    shell.classList.toggle("wx-expanded", expanded);
    if (timer) clearTimeout(timer);
    if (expanded) {
      const cap = Math.max(baseMax + 160, Math.round((window.innerHeight || 900) * 0.7));
      target.style.maxHeight = Math.min(target.scrollHeight + 4, cap) + "px";
    } else {
      target.style.maxHeight = baseMax + "px";
      timer = setTimeout(() => {
        timer = 0;
        if (!expanded) target.style.maxHeight = "";
      }, CARD_ANIM_MS + 40);
    }
  });
  shell.appendChild(btn);

  queueSeed({
    node: shell,
    done: null,
    read: () => {
      const over = target.scrollHeight > target.clientHeight + 4;
      return {
        write: () => {
          btn.style.display = over ? "" : "none";
        },
      };
    },
  });
}

const GRID_H_SPACING = 0.012;
const GRID_V_SPACING_NUM = 0.3;
const GRID_V_SPACING_MIN = 0.006;
const GRID_ROW_PX = 54;
const GRID_PAD_PX = 40;
const GRID_ZONE_PAD_Y = 0.005;
const GRID_ZONE_EDGE_LEFT = 0.02;
const GRID_ZONE_EDGE_RIGHT = 0.01;
const GRID_Y_PAD = 0.05;
const GRID_CIRCULAR_COLS = new Set(["Dir"]);
const GRID_CIRCULAR_RANGE = [0, 360];
const GRID_COL_RE = /<\/b><br>([A-Za-z0-9_]+)/;
const DETAIL_COL_RE = /^([A-Za-z0-9_]+)/;

function gridColumnName(fig) {
  for (const tr of (fig && fig.data) || []) {
    if (!tr) continue;
    if (tr.meta && tr.meta.band_hover) continue;
    if (tr.meta && typeof tr.meta.col === "string" && tr.meta.col) {
      return tr.meta.col;
    }
    const ht = traceTemplate(tr);
    if (!ht) continue;
    const m = GRID_COL_RE.exec(ht);
    if (m) return m[1];
  }
  return null;
}

function detailColumnName(dpd) {
  for (const tr of (dpd && dpd.data) || []) {
    if (!tr || (tr.yaxis || "y") !== "y" || tr.mode === "markers") continue;
    const ht = traceTemplate(tr);
    if (!ht || ht.indexOf(":") < 1) continue;
    const m = DETAIL_COL_RE.exec(ht);
    if (m) return m[1];
  }
  return null;
}

const STAMP_MS_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2})(\.\d+)?)?)?)?/;

function stampMs(v) {
  if (typeof v === "number") return v;
  if (v === null || v === undefined) return NaN;
  const m = STAMP_MS_RE.exec(String(v));
  if (!m) return NaN;
  const ms = Date.UTC(
    +m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)
  );
  return m[7] ? ms + Math.round(parseFloat(m[7]) * 1000) : ms;
}

function spanMs(range) {
  if (!Array.isArray(range) || range.length !== 2) return null;
  const a = stampMs(range[0]);
  const b = stampMs(range[1]);
  if (!isFinite(a) || !isFinite(b) || a === b) return null;
  return a < b ? [a, b] : [b, a];
}

const _traceTimes = new WeakMap();

function traceTimes(tr) {
  const x = tr && tr.x;
  if (!x || typeof x !== "object") return null;
  if (_traceTimes.has(x)) return _traceTimes.get(x);
  const src = decodeArray(x);
  let out = null;
  if (src && src.length) {
    out = new Float64Array(src.length);
    for (let i = 0; i < src.length; i++) {
      const t = stampMs(src[i]);
      if (!isFinite(t) || (i && t < out[i - 1])) {
        out = null;
        break;
      }
      out[i] = t;
    }
  }
  _traceTimes.set(x, out);
  return out;
}

function edgeValue(t, y, k, x) {
  if (k <= 0 || k >= y.length || y[k - 1] === null || y[k] === null) return NaN;
  const a = Number(y[k - 1]);
  const b = Number(y[k]);
  const dt = t[k] - t[k - 1];
  return dt > 0 ? a + ((b - a) * (x - t[k - 1])) / dt : b;
}

function sameRange(a, b) {
  if (!a || !b) return false;
  const a0 = Number(a[0]);
  const a1 = Number(a[1]);
  const b0 = Number(b[0]);
  const b1 = Number(b[1]);
  if (!isFinite(a0) || !isFinite(a1) || !isFinite(b0) || !isFinite(b1)) return false;
  const tol = (Math.abs(b1 - b0) || 1) * 1e-6;
  return Math.abs(a0 - b0) < tol && Math.abs(a1 - b1) < tol;
}

function detailFit(dpd, view) {
  if (!dpd) return null;
  if (typeof dpd._wxFitY === "function") {
    const own = dpd._wxFitY(view);
    if (own) return own;
  }
  return axisRange(dpd._fullLayout, "yaxis");
}

function traceColumn(tr) {
  if (!tr) return null;
  if (tr.meta && typeof tr.meta.col === "string" && tr.meta.col) return tr.meta.col;
  const m = GRID_COL_RE.exec(traceTemplate(tr));
  return m ? m[1] : null;
}

function stackYRange(fig, placed, base, view, col) {
  if (GRID_CIRCULAR_COLS.has(gridColumnName(fig))) return GRID_CIRCULAR_RANGE.slice();
  const want = col ? String(col).toLowerCase() : null;
  let lo = Infinity;
  let hi = -Infinity;
  for (const tr of (fig && fig.data) || []) {
    if (!placed.has(tr.xaxis || "x") || isAlertTrace(tr)) continue;
    if (want) {
      const own = traceColumn(tr);
      if (own && own.toLowerCase() !== want) continue;
    }
    const y = decodeArray(tr.y) || (Array.isArray(tr.y) ? tr.y : null);
    if (!y) continue;
    const times = view ? traceTimes(tr) : null;
    const t = times && times.length === y.length ? times : null;
    let i = 0;
    if (t) {
      let b = y.length;
      while (i < b) {
        const m = (i + b) >> 1;
        if (t[m] < view[0]) i = m + 1;
        else b = m;
      }
    }
    const first = i;
    for (; i < y.length; i++) {
      if (t && t[i] > view[1]) break;
      if (y[i] === null) continue;
      const v = Number(y[i]);
      if (!isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (!t) continue;
    const head = edgeValue(t, y, first, view[0]);
    const tail = edgeValue(t, y, i, view[1]);
    if (isFinite(head)) {
      if (head < lo) lo = head;
      if (head > hi) hi = head;
    }
    if (isFinite(tail)) {
      if (tail < lo) lo = tail;
      if (tail > hi) hi = tail;
    }
  }
  if (hi >= lo) {
    const span = hi - lo;
    const pad = span > 0 ? span * GRID_Y_PAD : Math.max(Math.abs(hi) * GRID_Y_PAD, 1);
    lo -= pad;
    hi += pad;
  } else if (!base) {
    return null;
  } else {
    lo = Infinity;
    hi = -Infinity;
  }
  if (base) {
    const b0 = Number(base[0]);
    const b1 = Number(base[1]);
    if (isFinite(b0) && isFinite(b1)) {
      lo = Math.min(lo, Math.min(b0, b1));
      hi = Math.max(hi, Math.max(b0, b1));
    }
  }
  return isFinite(lo) && isFinite(hi) && hi > lo ? [lo, hi] : null;
}

function gridCells(fig) {
  const layout = (fig && fig.layout) || {};
  const stations = gridAxisStations(fig);
  const out = [];
  for (const key of Object.keys(layout)) {
    if (!/^xaxis\d*$/.test(key)) continue;
    const ax = layout[key];
    if (!ax || !Array.isArray(ax.domain) || ax.visible === false) continue;
    const idx = key === "xaxis" ? "" : key.slice(5);
    const id = "x" + idx;
    const station = stations.get(id);
    if (!station) continue;
    const anchor =
      typeof ax.anchor === "string" && /^y\d*$/.test(ax.anchor) ? ax.anchor : "y" + idx;
    const ykey = "yaxis" + anchor.slice(1);
    const ay = layout[ykey];
    if (!ay || !Array.isArray(ay.domain)) continue;
    out.push({
      id: id,
      xkey: key,
      ykey: ykey,
      station: station,
      x0: ax.domain[0],
      x1: ax.domain[1],
      y0: ay.domain[0],
      y1: ay.domain[1],
      matches: typeof ax.matches === "string" ? ax.matches : null,
    });
  }
  return out;
}

function gridZoneKey(cell) {
  return cell.matches || cell.id;
}

function gridZoneFills(fig, cells) {
  const shapes = ((fig.layout && fig.layout.shapes) || []).filter(
    (s) => s && String(s.xref) === "paper" && String(s.yref) === "paper"
  );
  const boxes = new Map();
  for (const cell of cells) {
    const key = gridZoneKey(cell);
    const box = boxes.get(key);
    if (!box) {
      boxes.set(key, { x0: cell.x0, x1: cell.x1, y0: cell.y0, y1: cell.y1 });
      continue;
    }
    box.y0 = Math.min(box.y0, cell.y0);
    box.y1 = Math.max(box.y1, cell.y1);
  }
  const out = new Map();
  for (const [key, box] of boxes) {
    const cx = (box.x0 + box.x1) / 2;
    const cy = (box.y0 + box.y1) / 2;
    const hit = shapes.find(
      (s) =>
        Math.min(s.x0, s.x1) <= cx &&
        cx <= Math.max(s.x0, s.x1) &&
        Math.min(s.y0, s.y1) <= cy &&
        cy <= Math.max(s.y0, s.y1)
    );
    if (hit && hit.fillcolor) out.set(key, hit.fillcolor);
  }
  return out;
}

function packGrid(cells, selected, stack, align, rank) {
  const wanted = selected && selected.size
    ? cells.filter((c) => selected.has(c.station))
    : cells;
  const use = wanted.length ? wanted : cells;

  const order = [];
  const byCol = new Map();

  if (stack) {
    order.push({ key: "0", x0: 0 });
    const seat = rank && rank.size ? (c) => {
      const at = rank.get(c.station);
      return at === undefined ? Infinity : at;
    } : null;
    byCol.set("0", use.slice().sort(
      seat
        ? (a, b) => seat(a) - seat(b) || a.x0 - b.x0 || b.y0 - a.y0
        : (a, b) => a.x0 - b.x0 || b.y0 - a.y0
    ));
  } else {
    for (const cell of use) {
      const key = cell.x0.toFixed(4);
      if (!byCol.has(key)) {
        byCol.set(key, []);
        order.push({ key: key, x0: cell.x0 });
      }
      byCol.get(key).push(cell);
    }
    order.sort((a, b) => a.x0 - b.x0);
  }

  const cols = order.length;
  const spread = align && align[1] > align[0];
  const width = spread ? align[1] - align[0] : (1 - GRID_H_SPACING * (cols - 1)) / cols;
  let rows = 0;
  for (const col of order) rows = Math.max(rows, byCol.get(col.key).length);
  const gap = Math.max(GRID_V_SPACING_MIN, GRID_V_SPACING_NUM / Math.max(rows, 1));
  const height = (1 - gap * (rows - 1)) / rows;

  const colX = spread ? () => align[0] : (j) => j * (width + GRID_H_SPACING);
  const placed = new Map();
  const list = [];

  order.forEach((col, j) => {
    const items = stack
      ? byCol.get(col.key)
      : byCol.get(col.key).slice().sort((a, b) => b.y0 - a.y0);
    items.forEach((cell, i) => {
      const y1 = 1 - i * (height + gap);
      const spot = {
        cell: cell,
        col: j,
        x0: colX(j),
        x1: colX(j) + width,
        y0: Math.max(0, y1 - height),
        y1: y1,
      };
      placed.set(cell.id, spot);
      list.push(spot);
    });
  });

  return {
    placed: placed,
    list: list,
    cols: cols,
    rows: rows,
    width: width,
    colX: colX,
  };
}

function gridRowPx(fig, cells) {
  const total = (fig.layout && fig.layout.height) || 0;
  const rows = new Set(cells.map((c) => c.y0.toFixed(4))).size;
  if (!total || !rows) return GRID_ROW_PX;
  const px = (total - GRID_PAD_PX) / rows;
  return px > 8 ? px : GRID_ROW_PX;
}

const GRID_BARE_MARGIN_L = 10;

function bareGridTicks(fig) {
  const lay = fig && fig.layout;
  if (!lay || typeof lay._wxMarginL === "number") return;
  const m = lay.margin || {};
  lay._wxMarginL = typeof m.l === "number" ? m.l : PLOTLY_MARGIN.l;
  lay.margin = Object.assign({}, m, { l: GRID_BARE_MARGIN_L });
  for (const key of Object.keys(lay)) {
    if (/^yaxis\d*$/.test(key) && lay[key]) lay[key].showticklabels = false;
  }
}

function restoreGridMargin(layout) {
  if (!layout || typeof layout._wxMarginL !== "number") return;
  layout.margin = Object.assign({}, layout.margin, { l: layout._wxMarginL });
}

const STACK_GRID_COLOR = "#edebe9";

const STACK_DIVIDER_COLOR = "#d8d8d8";

const STACK_TICK_COLOR = "#6b6966";

const STACK_LINE_WIDTH = 1.6;

const STACK_LINE_COLOR = "#353433";

const STACK_FILL = "rgba(53, 52, 51, 0.08)";

const STACK_LINE2_COLOR = "#255a90";

const STACK_FILL2 = "rgba(37, 90, 144, 0.10)";

const STACK_DIVIDER_PX = 4;

function styleNeighbourStack(fig) {
  const lay = fig && fig.layout;
  if (!lay || !Array.isArray(fig.data)) return;
  fig.data = fig.data.map((tr) => {
    if (!tr || isAlertTrace(tr) || !tr.line || !/lines/.test(String(tr.mode || ""))) return tr;
    const second = tr.fill === "tonexty";
    const color = second ? STACK_LINE2_COLOR : STACK_LINE_COLOR;
    const out = Object.assign({}, tr, {
      line: Object.assign({}, tr.line, { width: STACK_LINE_WIDTH, color: color }),
    });
    if (tr.marker) out.marker = Object.assign({}, tr.marker, { color: color });
    if (tr.fill && tr.fill !== "none") out.fillcolor = second ? STACK_FILL2 : STACK_FILL;
    return out;
  });
  const rows = [];
  for (const key of Object.keys(lay)) {
    if (!/^xaxis\d*$/.test(key)) continue;
    const ax = lay[key];
    if (!ax || ax.visible === false || !Array.isArray(ax.domain)) continue;
    const idx = key.slice(5);
    const yid =
      typeof ax.anchor === "string" && /^y\d*$/.test(ax.anchor) ? ax.anchor : "y" + idx;
    const ay = lay["yaxis" + yid.slice(1)];
    if (!ay || ay.visible === false || !Array.isArray(ay.domain)) continue;
    ay.showgrid = true;
    ay.gridcolor = STACK_GRID_COLOR;
    ay.gridwidth = 1;
    ay.tickfont = Object.assign({}, ay.tickfont, { color: STACK_TICK_COLOR });
    ax.showgrid = true;
    ax.gridcolor = STACK_GRID_COLOR;
    ax.gridwidth = 1;
    rows.push({ x0: ax.domain[0], x1: ax.domain[1], y0: ay.domain[0], y1: ay.domain[1] });
  }
  lay.shapes = (Array.isArray(lay.shapes) ? lay.shapes : []).filter(
    (sh) => !(sh && sh.type === "rect" && sh.xref === "paper")
  );
  if (rows.length < 2) return;
  rows.sort((a, b) => b.y1 - a.y1);
  const margin = lay.margin || {};
  const plotH = (Number(lay.height) || 0) - (Number(margin.t) || 0) - (Number(margin.b) || 0);
  if (!(plotH > 0)) return;
  const lines = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const upper = rows[i];
    const lower = rows[i + 1];
    if (upper.y0 <= lower.y1) continue;
    const y = Math.max(lower.y1, upper.y0 - STACK_DIVIDER_PX / plotH);
    lines.push({
      type: "line",
      xref: "paper",
      yref: "paper",
      x0: Math.min(upper.x0, lower.x0),
      x1: Math.max(upper.x1, lower.x1),
      y0: y,
      y1: y,
      line: { color: STACK_DIVIDER_COLOR, width: 1 },
      layer: "below",
    });
  }
  lay.shapes = (Array.isArray(lay.shapes) ? lay.shapes : []).concat(lines);
}

function buildGridFigure(fig, cells, fills, rowPx, selected, link, ranges, rank) {
  const stack = !!(selected && selected.size);
  const align = stack && link && link.align ? link.align : null;
  const layout = cloneLayout(fig.layout);
  const pack = packGrid(cells, selected, stack, align, rank);
  const placed = pack.placed;

  for (const cell of cells) {
    const ax = layout[cell.xkey];
    const ay = layout[cell.ykey];
    const spot = placed.get(cell.id);
    if (!ax || !ay || !spot) continue;
    ax.visible = true;
    ay.visible = true;
    ax.domain = [spot.x0, spot.x1];
    ay.domain = [spot.y0, spot.y1];
  }

  if (stack) {
    for (const key of Object.keys(layout)) {
      if (!/^xaxis\d*$/.test(key)) continue;
      const ax = layout[key];
      if (!ax) continue;
      const idx = key === "xaxis" ? "" : key.slice(5);
      if (placed.has("x" + idx)) continue;
      const anchor =
        typeof ax.anchor === "string" && /^y\d*$/.test(ax.anchor) ? ax.anchor : "y" + idx;
      delete layout["yaxis" + anchor.slice(1)];
      delete layout[key];
    }
    for (const cell of cells) {
      if (placed.has(cell.id) && layout[cell.ykey]) layout[cell.ykey].showticklabels = true;
    }
    restoreGridMargin(layout);
  } else {
    for (const cell of cells) {
      if (placed.has(cell.id)) continue;
      if (layout[cell.xkey]) layout[cell.xkey].visible = false;
      if (layout[cell.ykey]) layout[cell.ykey].visible = false;
    }
  }

  const groups = [];
  if (stack) {
    if (pack.list.length) groups.push(pack.list.map((spot) => spot.cell));
  } else {
    const zones = new Map();
    for (const spot of pack.list) {
      const key = gridZoneKey(spot.cell);
      if (!zones.has(key)) zones.set(key, []);
      zones.get(key).push(spot.cell);
    }
    for (const list of zones.values()) groups.push(list);
  }

  let anchorKey = null;
  let span = null;
  for (const list of groups) {
    list.sort((a, b) => placed.get(b.id).y1 - placed.get(a.id).y1);
    const anchor = list[0];
    delete layout[anchor.xkey].matches;
    anchorKey = anchor.xkey;
    for (const cell of list.slice(1)) layout[cell.xkey].matches = anchor.id;
    if (!ranges) continue;
    let r = null;
    for (const cell of list) {
      const hit = ranges.get(cell.station);
      if (hit) {
        r = hit;
        break;
      }
    }
    if (!r) continue;
    span = r;
    for (const cell of list) {
      const ax = layout[cell.xkey];
      if (!ax) continue;
      ax.range = [r[0], r[1]];
      ax.autorange = false;
    }
  }

  const byStation = new Map();
  for (const cell of cells) byStation.set(cell.station, cell);

  if (Array.isArray(layout.annotations)) {
    const kept = [];
    for (const a of layout.annotations) {
      const cell = a && typeof a.text === "string"
        ? byStation.get(a._wxStation || a.text.replace(/<[^>]*>/g, "").trim())
        : null;
      if (!cell) {
        kept.push(a);
        continue;
      }
      const spot = placed.get(cell.id);
      if (!spot) {
        if (stack) continue;
        a.visible = false;
        kept.push(a);
        continue;
      }
      a.visible = true;
      a.y = spot.y1 - 0.002;
      if (!a.xref || a.xref === "paper") a.x = (spot.x0 + spot.x1) / 2;
      kept.push(a);
    }
    layout.annotations = kept;
  }

  const bands = [];
  if (stack) {
    let run = null;
    for (const spot of pack.list) {
      const key = gridZoneKey(spot.cell);
      if (!run || run.key !== key) {
        run = { key: key, spots: [] };
        bands.push(run);
      }
      run.spots.push(spot);
    }
  } else {
    const byZone = new Map();
    for (const spot of pack.list) {
      const key = gridZoneKey(spot.cell);
      if (!byZone.has(key)) byZone.set(key, { key: key, spots: [] });
      byZone.get(key).spots.push(spot);
    }
    for (const band of byZone.values()) bands.push(band);
  }

  const shapes = [];
  for (const band of bands) {
    const fill = fills.get(band.key);
    if (!fill) continue;
    const j = band.spots[0].col;
    const x0 = pack.colX(j);
    const x1 = x0 + pack.width;
    const left = j > 0
      ? (pack.colX(j - 1) + pack.width + x0) / 2
      : Math.max(0, x0 - GRID_ZONE_EDGE_LEFT);
    const right = j < pack.cols - 1
      ? (x1 + pack.colX(j + 1)) / 2
      : Math.min(1, x1 + GRID_ZONE_EDGE_RIGHT);
    let top = -Infinity;
    let bottom = Infinity;
    for (const spot of band.spots) {
      top = Math.max(top, spot.y1);
      bottom = Math.min(bottom, spot.y0);
    }
    shapes.push({
      type: "rect",
      xref: "paper",
      yref: "paper",
      x0: left,
      x1: right,
      y0: Math.max(0, bottom - GRID_ZONE_PAD_Y),
      y1: Math.min(1, top + GRID_ZONE_PAD_Y),
      fillcolor: fill,
      line: { width: 0 },
      layer: "below",
    });
  }

  for (const s of (fig.layout && fig.layout.shapes) || []) {
    const xref = s && s.xref ? String(s.xref) : "";
    if (!xref || xref === "paper" || xref.charAt(0) !== "x") continue;
    if (!placed.has(xref.split(" ")[0])) continue;
    shapes.push(deepClone(s));
  }
  layout.shapes = shapes;

  const data = [];
  for (const tr of fig.data || []) {
    const on = placed.has(tr.xaxis || "x");
    if (stack && !on) continue;
    const out = Object.assign({}, unifiedBandTrace(tr));
    out.visible = on ? true : false;
    data.push(out);
  }

  applyDetailHoverStyle(layout);

  if (stack) {
    if (link && link.range && anchorKey && layout[anchorKey]) {
      layout[anchorKey].range = link.range.slice();
      layout[anchorKey].autorange = false;
      span = link.range;
    }
  }

  let yRange = null;
  let detailYRange = null;
  if (stack) {
    const yBase = link && link.yRange ? link.yRange : null;
    yRange = stackYRange(fig, placed, yBase, spanMs(span));
    if (yBase) {
      detailYRange = stackYRange(fig, placed, yBase, spanMs(span), gridColumnName(fig));
    }
    if (yRange) {
      for (const cell of cells) {
        const ay = placed.has(cell.id) ? layout[cell.ykey] : null;
        if (!ay) continue;
        ay.range = yRange.slice();
        ay.autorange = false;
      }
    }
  }

  delete layout.width;
  layout.autosize = true;
  layout.height = Math.round(pack.rows * rowPx + GRID_PAD_PX);

  return {
    data: data,
    layout: layout,
    yRange: yRange,
    detailYRange: detailYRange,
    ids: stack ? new Set(placed.keys()) : null,
  };
}

const FOREIGN_AXIS_BASE = 900;

function retargetRef(ref, from, to) {
  if (typeof ref !== "string") return ref;
  const parts = ref.split(" ");
  if (parts[0] === from) parts[0] = to;
  return parts.join(" ");
}

function stationGridPart(fig, name) {
  if (!fig || !Array.isArray(fig.data)) return null;
  const key = neighbourKey(name);
  let xid = null;
  for (const [id, nm] of gridAxisStations(fig)) {
    if (neighbourKey(nm) === key) {
      xid = id;
      break;
    }
  }
  if (!xid) return null;
  const lay = fig.layout || {};
  const idx = xid === "x" ? "" : xid.slice(1);
  const xa = lay["xaxis" + idx];
  if (!xa) return null;
  const yid =
    typeof xa.anchor === "string" && /^y\d*$/.test(xa.anchor) ? xa.anchor : "y" + idx;
  const ya = lay["yaxis" + yid.slice(1)];
  if (!ya) return null;
  const strip = (t) => neighbourKey(String(t).replace(/<[^>]*>/g, ""));
  return {
    name: name,
    xid: xid,
    yid: yid,
    xaxis: xa,
    yaxis: ya,
    traces: fig.data
      .filter((tr) => tr && (tr.xaxis || "x") === xid)
      .map((tr) => unifiedBandTrace(tr, lay)),
    shapes: (lay.shapes || []).filter(
      (sh) => sh && typeof sh.xref === "string" && sh.xref.split(" ")[0] === xid
    ),
    annotation:
      (lay.annotations || []).find(
        (a) => a && typeof a.text === "string" && strip(a.text) === key
      ) || null,
  };
}

function overlayColor(i) {
  return NEIGHBOUR_PALETTE[i % NEIGHBOUR_PALETTE.length];
}

const NEIGHBOUR_MAP_DEM_TILES =
  "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

const NEIGHBOUR_MAP_ATTRIBUTION =
  "Elevation: Terrain Tiles, Mapzen / AWS Open Data " +
  "(SRTM, GMTED2010, ETOPO1, NRCan CDEM, USGS NED)";

const NEIGHBOUR_MAP_WIDTH = 360;

const NEIGHBOUR_MAP_HEIGHT = 200;

const NEIGHBOUR_MAP_WIDTH_EXPANDED = 640;

const NEIGHBOUR_MAP_HEIGHT_EXPANDED = 420;

const NEIGHBOUR_MAP_ZOOM_PAD = 0.8;

const NEIGHBOUR_MAP_LABEL_GAP = 3;

const NEIGHBOUR_MAP_ATTRIB_WAIT_MS = 15000;

const NEIGHBOUR_MAP_MATCH_MS = 30 * 60 * 1000;

const NEIGHBOUR_MAP_RAIN_COL = "Rn_1";

const RAIN_MIN_R = 9;

const RAIN_MAX_R = 32;

const RAIN_CAP_MM = 10;

function rainRadius(mm) {
  const f = Math.sqrt(Math.min(mm, RAIN_CAP_MM) / RAIN_CAP_MM);
  return Math.round(RAIN_MIN_R + (RAIN_MAX_R - RAIN_MIN_R) * f);
}

const NEIGHBOUR_MAP_RING_PX = 2;

const NEIGHBOUR_MAP_CAND_PX = 6;

const NEIGHBOUR_MAP_STATION_PX = 8;

const NEIGHBOUR_MAP_STATION_COLOR = "#2d2d2d";

const NEIGHBOUR_MAP_LINE_COLOR = "#ffffff";

const NEIGHBOUR_MAP_LINE_OPACITY = 0.95;

const NEIGHBOUR_MAP_STAR_PX = 16;

const BARB_BOX = 56;

const BARB_HALF = BARB_BOX / 2;

const BARB_STAFF = 20;

const BARB_FEATHER = 9;

const BARB_SLANT = 3;

const BARB_STEP = 4;

const BARB_PENNANT = 5;

const BARB_UNIT = 5;

const BARB_CALM_R = 4.5;

const BARB_DOT_R = 2.4;

const BARB_STROKE = 1.6;

const BARB_HALO = 3.8;

const BARB_SPEED_KEY = "station_grid";

const BARB_DIR_KEY = "station_grid_dir";

const BARB_SPEED_COL = "Wspd";

const MAP_STAR_PATH =
  "M12 2.2l2.95 6.2 6.8.8-5.03 4.67 1.33 6.73L12 17.25 5.95 20.6l1.33-6.73L2.25 9.2l6.8-.8z";

const MAP_MIN_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
  '<path d="M3.5 8h9"/></svg>';

const MAP_PILL_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
  '<path d="M1.8 4.2 5.8 2.5l4.4 1.8 4-1.7v9.2l-4 1.7-4.4-1.8-4 1.7z' +
  'M5.8 2.5v9.2M10.2 4.3v9.2"/></svg>';

const NEIGHBOUR_MAP_RING_FALLBACK = "#6b6966";

const NEIGHBOUR_MAP_UNITS = {
  Rh: { unit: "%", gap: "", digits: 0 },
  Temp: { unit: "\u00b0C", gap: "", digits: 1 },
  Wspd: { unit: "km/h", gap: " ", digits: 1 },
  Mx_Spd: { unit: "km/h", gap: " ", digits: 1 },
  Dir: { unit: "°", gap: "", digits: 0 },
  Rn_1: { unit: "mm", gap: " ", digits: 1 },
  Vbat: { unit: "V", gap: " ", digits: 1 },
};

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const NEIGHBOUR_MAP_ZOOM_MIN = 3;

const NEIGHBOUR_MAP_ZOOM_MAX = 12;

const NEIGHBOUR_MAP_MIN_SPAN_DEG = 0.02;

const NEIGHBOUR_MAP_PAPER = "#edebe9";

const NB_SAT_TILES =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

const NB_SAT_ATTRIBUTION =
  "Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community";

const NB_SAT_LAYER = "basemap-satellite";

const NB_SAT_PAPER = "#4a4d47";

const NB_TERRAIN_SOURCE = "terrain-dem";

const NB_TERRAIN_EXAGGERATION = 1.5;

const NB_TERRAIN_PITCH = 60;

const NB_PITCH_MAX = 80;

const NB_TERRAIN_EASE_MS = 700;

const NB_MAP_PIXEL_RATIO = 1;

const NB_MAP_TILE_CACHE = 48;

const NB_SAT_PAINT = {
  "raster-fade-duration": 250,
  "raster-resampling": "linear",
  "raster-brightness-min": [
    "interpolate", ["linear"], ["zoom"], 4, 0.14, 8, 0.08, 10, 0.12, 13, 0.12, 14.5, 0,
  ],
  "raster-contrast": [
    "interpolate", ["linear"], ["zoom"], 4, -0.18, 8, -0.08, 13, -0.1, 14.5, 0,
  ],
  "raster-saturation": ["interpolate", ["linear"], ["zoom"], 4, -0.2, 8, -0.1, 10, 0],
};

const NB_COMPASS_SVG =
  '<svg viewBox="-12 -12 24 24" aria-hidden="true" focusable="false">' +
  '<path d="M0,-9L3.2,0H-3.2Z" fill="#ce3e39"/><path d="M0,9L3.2,0H-3.2Z" fill="#9f9d9c"/></svg>';

const _nbSatOn = true;

let _nbTerrainOn = false;

const NEIGHBOUR_MAP_STYLE = {
  version: 8,
  sources: {
    dem: {
      type: "raster-dem",
      tiles: [NEIGHBOUR_MAP_DEM_TILES],
      tileSize: 256,
      maxzoom: 15,
      encoding: "terrarium",
      attribution: NEIGHBOUR_MAP_ATTRIBUTION,
    },
    satellite: {
      type: "raster",
      tiles: [NB_SAT_TILES],
      tileSize: 256,
      maxzoom: 17,
      attribution: NB_SAT_ATTRIBUTION,
    },
  },
  layers: [
    {
      id: "paper",
      type: "background",
      paint: { "background-color": _nbSatOn ? NB_SAT_PAPER : NEIGHBOUR_MAP_PAPER },
    },
    {
      id: "relief-fill",
      type: "hillshade",
      source: "dem",
      layout: { visibility: _nbSatOn ? "none" : "visible" },
      paint: {
        "hillshade-illumination-direction": 20,
        "hillshade-exaggeration": [
          "interpolate", ["linear"], ["zoom"], 5, 0.12, 9, 0.2, 12, 0.28,
        ],
        "hillshade-shadow-color": "#7a7a7a",
        "hillshade-highlight-color": "#ffffff",
        "hillshade-accent-color": "#9a9a9a",
      },
    },
    {
      id: "relief",
      type: "hillshade",
      source: "dem",
      layout: { visibility: _nbSatOn ? "none" : "visible" },
      paint: {
        "hillshade-illumination-direction": 315,
        "hillshade-exaggeration": [
          "interpolate", ["linear"], ["zoom"], 5, 0.3, 9, 0.45, 12, 0.6,
        ],
        "hillshade-shadow-color": "#626262",
        "hillshade-highlight-color": "#ffffff",
        "hillshade-accent-color": "#8c8c8c",
      },
    },
    {
      id: NB_SAT_LAYER,
      type: "raster",
      source: "satellite",
      layout: { visibility: _nbSatOn ? "visible" : "none" },
      paint: NB_SAT_PAINT,
    },
  ],
};

const MAP_SCALE_MAX_PX = 80;

const MAP_ZOOM_LABEL_STEP = 1.2;

const MAP_EASE_MS = 300;

const MAP_FC_EASE_MS = 700;

const MAP_EARTH_CIRC_M = 2 * Math.PI * 6378137;

function mapScaleStep(lat, zoom) {
  const mpp =
    (MAP_EARTH_CIRC_M * Math.cos((lat * Math.PI) / 180)) / (512 * Math.pow(2, zoom));
  if (!(mpp > 0)) return null;
  const most = mpp * MAP_SCALE_MAX_PX;
  const base = Math.pow(10, Math.floor(Math.log10(most)));
  const nice = [5, 2, 1].map((k) => k * base).find((v) => v <= most) || base;
  return {
    px: Math.round(nice / mpp),
    text: nice >= 1000 ? `${nice / 1000} km` : `${nice} m`,
  };
}

const EARTH_RADIUS_KM = 6371;

function ensureNeighbourMapStyles() {
  if (document.getElementById("wx-nbmap-styles")) return;
  loadMapLibre().catch(() => {});
  for (const tpl of [NEIGHBOUR_MAP_DEM_TILES, NB_SAT_TILES]) {
    try {
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = new URL(tpl.replace(/[{}]/g, "")).origin;
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    } catch (e) {
      void e;
    }
  }
  ensureCardExpandStyles();
  const st = document.createElement("style");
  st.id = "wx-nbmap-styles";
  st.textContent = [
    ".wx-nb-map-park{position:fixed;left:-100000px;top:0;width:max-content;",
    "visibility:hidden;pointer-events:none;}",
    ".wx-nb-stack{display:flex;align-items:stretch;margin-bottom:16px;}",
    ".wx-nb-main{flex:1 1 auto;min-width:0;}",
    ".wx-nb-main > :last-child{margin-bottom:0;}",
    ".wx-nb-map-slot{flex:0 0 auto;min-width:0;}",
    ".wx-nb-stack.has-map > .wx-nb-map-slot{margin-left:12px;}",
    ".wx-nb-map{display:none;position:sticky;top:0;z-index:5;",
    "background:" + NEIGHBOUR_MAP_PAPER + ";border:1px solid var(--line);",
    "border-radius:var(--radius);box-shadow:none;overflow:hidden;}",
    ".wx-nb-map.show{display:block;}",
    ".wx-nb-map:hover .wx-expand-btn{opacity:1;}",
    ".wx-nb-map .wx-nb-map-min{right:38px;}",
    ".wx-nb-map-pill{display:none;align-items:center;gap:6px;font-family:inherit;",
    "font-size:12px;font-weight:400;color:var(--text);",
    "background:#fff;border:none;padding:6px 12px;margin:0;cursor:pointer;}",
    ".wx-nb-map-pill:hover{background:var(--hover);}",
    ".wx-nb-map-pill svg{width:13px;height:13px;fill:none;stroke:currentColor;",
    "stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;}",
    ".wx-nb-map.collapsed{border-radius:var(--radius);}",
    ".wx-nb-map.collapsed .wx-nb-map-pill{display:inline-flex;}",
    ".wx-nb-map.collapsed > :not(.wx-nb-map-pill):not(.wx-nb-map-plot){display:none!important;}",
    ".wx-nb-map.collapsed > .wx-nb-map-plot{position:absolute;left:-10000px;top:0;",
    "visibility:hidden;pointer-events:none;}",
    ".wx-nb-map.wx-nb-map-fixed .wx-expand-btn,.wx-nb-map.wx-nb-map-fixed .wx-nb-map-min,",
    ".wx-nb-map.wx-nb-map-fixed .wx-nb-map-pill{display:none!important;}",
    ".wx-nb-map .wx-expand-btn{background:#fff;",
    "border-color:var(--line);}",
    ".wx-nb-map .wx-expand-btn:hover{background:#fff;}",
    ".wx-nb-map-plot{display:block;}",
    ".wx-nb-map-plot,.wx-nb-map-scale{transition:opacity .2s ease;}",
    ".wx-nb-map.wx-nb-map-wait .wx-nb-map-plot,.wx-nb-map.wx-nb-map-wait .wx-nb-map-scale{opacity:0;transition:none;}",
    ".wx-nb-map-tip{position:absolute;left:0;top:0;z-index:5;display:none;",
    "pointer-events:none;padding:5px 8px;border-radius:var(--radius);",
    "color:var(--text);background:var(--surface);",
    "border:1px solid var(--line);box-shadow:var(--shadow-float);",
    "white-space:nowrap;max-width:calc(100% - 8px);box-sizing:border-box;}",
    ".wx-nb-map-tip > div{overflow:hidden;text-overflow:ellipsis;}",
    ".wx-nb-map-tip .n{font-size:12px;line-height:16px;font-weight:700;",
    "}",
    ".wx-nb-map-tip .a{display:flex;align-items:center;gap:6px;margin-top:3px;",
    "font-size:12px;line-height:13px;font-weight:400;color:var(--text-muted);}",
    ".wx-nb-map-tip .a span{overflow:hidden;text-overflow:ellipsis;}",
    ".wx-nb-map-tip .a i{flex:0 0 auto;width:3px;height:11px;border-radius:1px;}",
    ".wx-nb-map-tip .a.more{display:block;padding-left:9px;}",
    ".wx-nb-map-tip.on{display:block;}",
    ".wx-nb-map-time{position:absolute;left:8px;top:8px;z-index:3;display:none;",
    "padding:2px 7px;border-radius:var(--radius);font-size:11px;font-weight:400;",
    "color:var(--text);background:#fff;",
    "border:1px solid var(--line);pointer-events:none;}",
    ".wx-nb-map-time.on{display:block;}",
    ".wx-nb-map-scale{position:absolute;left:8px;bottom:8px;z-index:3;display:none;",
    "box-sizing:border-box;padding:0 3px;font-size:11px;line-height:12px;font-weight:400;",
    "color:var(--text-secondary);border:1.5px solid var(--text-secondary);border-top:none;",
    "background:#fff;pointer-events:none;white-space:nowrap;}",
    ".wx-nb-map-scale.on{display:block;}",
    ".wx-nb-map-tools{position:absolute;left:8px;bottom:28px;z-index:4;display:flex;",
    "align-items:center;gap:4px;transition:opacity .2s ease;}",
    ".wx-nb-map.wx-nb-map-wait .wx-nb-map-tools{opacity:0;pointer-events:none;transition:none;}",
    ".wx-nb-map.wx-nb-map-flat .wx-nb-map-tools{display:none;}",
    ".wx-nb-map-tool{font-family:inherit;font-size:11px;font-weight:400;line-height:18px;",
    "height:22px;box-sizing:border-box;padding:1px 8px;margin:0;color:var(--text);",
    "background:#fff;border:1px solid var(--line);border-radius:var(--radius);cursor:pointer;}",
    ".wx-nb-map-tool:hover{background:var(--hover);}",
    ".wx-nb-map-tool.on{color:var(--text-invert);background:var(--accent);border-color:var(--accent);}",
    ".wx-nb-map-tool.on:hover{background:var(--accent-hover);border-color:var(--accent-hover);}",
    ".wx-nb-map-compass{width:22px;height:22px;box-sizing:border-box;padding:0;margin:0;",
    "display:flex;align-items:center;justify-content:center;background:#fff;",
    "border:1px solid var(--line);border-radius:50%;cursor:pointer;}",
    ".wx-nb-map-compass:hover{background:var(--hover);}",
    ".wx-nb-map-compass svg{width:16px;height:16px;transition:transform .1s linear;}",
    ".wx-nb-map .maplibregl-ctrl-attrib{font-size:11px;",
    "background:#fff!important;color:var(--text-muted);}",
    ".wx-nb-map .maplibregl-ctrl-attrib a{color:var(--text-muted);}",
    "@media (max-width:768px){.wx-nb-stack{flex-direction:column;margin-bottom:10px;}",
    ".wx-nb-map-slot{order:-1;max-width:100%;}",
    ".wx-nb-stack.has-map > .wx-nb-map-slot{margin-left:0;}",
    ".wx-nb-map{position:relative;top:auto!important;max-width:100%;",
    "margin-bottom:10px;box-shadow:none;}",
    ".wx-nb-map.collapsed{display:none!important;}",
    ".wx-nb-map .wx-nb-map-min,.wx-nb-map-pill{display:none!important;}}",
  ].join("");
  document.head.appendChild(st);
}

function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function elevationDiff(here, at) {
  if (!here || !at || !Number.isFinite(here.elev) || !Number.isFinite(at.elev)) return null;
  const d = Math.round(at.elev - here.elev);
  if (d > 0) return `\u25b2${d} m`;
  if (d < 0) return `\u25bc${Math.abs(d)} m`;
  return "\u00b10 m";
}

function lineMeta(here, at) {
  const km = distanceLabel(distanceKm(here, at));
  const dz = elevationDiff(here, at);
  return dz ? `${km} ${dz}` : km;
}

function neighbourMeta(here, at) {
  const km = distanceLabel(distanceKm(here, at));
  const dz = elevationDiff(here, at);
  return dz ? `${km}, ${dz}` : km;
}

function placeMeta(at) {
  return at && Number.isFinite(at.elev) ? `${Math.round(at.elev)} m` : null;
}

function focusMeta(here) {
  return here && Number.isFinite(here.elev) ? `${Math.round(here.elev)} m` : null;
}

function distanceLabel(km) {
  return km >= 1 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
}

function neighbourMapView(points, w, h, pad) {
  const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  if (pad) return paddedMapView(points, w, h, pad, mercY);
  let lonLo = Infinity;
  let lonHi = -Infinity;
  let yLo = Infinity;
  let yHi = -Infinity;
  for (const p of points) {
    const y = mercY(p.lat);
    lonLo = Math.min(lonLo, p.lon);
    lonHi = Math.max(lonHi, p.lon);
    yLo = Math.min(yLo, y);
    yHi = Math.max(yHi, y);
  }
  const lonSpan = Math.max(lonHi - lonLo, NEIGHBOUR_MAP_MIN_SPAN_DEG);
  const ySpan = Math.max(yHi - yLo, (NEIGHBOUR_MAP_MIN_SPAN_DEG * Math.PI) / 180);
  const zx = Math.log2((w * 360) / (512 * lonSpan));
  const zy = Math.log2((h * 2 * Math.PI) / (512 * ySpan));
  const zoom = Math.max(
    NEIGHBOUR_MAP_ZOOM_MIN,
    Math.min(NEIGHBOUR_MAP_ZOOM_MAX, Math.min(zx, zy) - NEIGHBOUR_MAP_ZOOM_PAD)
  );
  const yMid = (yLo + yHi) / 2;
  return {
    center: {
      lon: (lonLo + lonHi) / 2,
      lat: ((2 * Math.atan(Math.exp(yMid)) - Math.PI / 2) * 180) / Math.PI,
    },
    zoom: zoom,
  };
}

function paddedMapView(points, w, h, pad, mercY) {
  let lonLo = Infinity;
  let lonHi = -Infinity;
  let yLo = Infinity;
  let yHi = -Infinity;
  for (const p of points) {
    const y = mercY(p.lat);
    lonLo = Math.min(lonLo, p.lon);
    lonHi = Math.max(lonHi, p.lon);
    yLo = Math.min(yLo, y);
    yHi = Math.max(yHi, y);
  }
  const lonSpan = Math.max(lonHi - lonLo, NEIGHBOUR_MAP_MIN_SPAN_DEG);
  const ySpan = Math.max(yHi - yLo, (NEIGHBOUR_MAP_MIN_SPAN_DEG * Math.PI) / 180);
  const roomW = Math.max(w - pad.left - pad.right, 1);
  const roomH = Math.max(h - pad.top - pad.bottom, 1);
  const zx = Math.log2((roomW * 360) / (512 * lonSpan));
  const zy = Math.log2((roomH * 2 * Math.PI) / (512 * ySpan));
  const zoom = Math.max(
    NEIGHBOUR_MAP_ZOOM_MIN,
    Math.min(NEIGHBOUR_MAP_ZOOM_MAX, Math.min(zx, zy))
  );
  const scale = 512 * Math.pow(2, zoom);
  const dx = (pad.left - pad.right) / 2;
  const dy = (pad.top - pad.bottom) / 2;
  const lon = (lonLo + lonHi) / 2 - (dx * 360) / scale;
  const yMid = (yLo + yHi) / 2 + (dy * 2 * Math.PI) / scale;
  return {
    center: {
      lon: lon,
      lat: ((2 * Math.atan(Math.exp(yMid)) - Math.PI / 2) * 180) / Math.PI,
    },
    zoom: zoom,
  };
}

function gridTimeMs(v) {
  if (typeof v === "number") return v;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(v));
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
}

function mapTimeLabel(ms) {
  const d = new Date(ms);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${MONTH_ABBR[d.getUTCMonth()]} ${d.getUTCDate()} ${hh}:${mm}`;
}

function mapValueText(v, col) {
  const u = NEIGHBOUR_MAP_UNITS[col] || { unit: "", gap: "", digits: 1 };
  return v.toFixed(u.digits) + (u.unit ? u.gap + u.unit : "");
}

function gridSeriesAt(series, xval) {
  if (!series || !series.t.length) return null;
  const t = series.t;
  let lo = 0;
  let hi = t.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t[mid] < xval) lo = mid + 1;
    else hi = mid;
  }
  let best = -1;
  let gap = Infinity;
  for (const i of [lo - 1, lo]) {
    if (i < 0 || i >= t.length) continue;
    const d = Math.abs(t[i] - xval);
    if (d < gap) {
      gap = d;
      best = i;
    }
  }
  if (best < 0 || gap > NEIGHBOUR_MAP_MATCH_MS) return null;
  const v = series.v[best];
  return isFinite(v) ? v : null;
}

function gridStationSeries(data, source, axisStations, col) {
  const out = new Map();
  (source || []).forEach((tr, i) => {
    if (!tr || isAlertTrace(tr)) return;
    const ht = traceTemplate(tr);
    const m = GRID_COL_RE.exec(ht);
    const label = (tr.meta && tr.meta.col) || (m ? m[1] : null);
    if (col && label !== col) return;
    const name = axisStations.get(tr.xaxis || "x");
    if (!name) return;
    const use = data[i] || tr;
    const xs = decodeArray(use.x);
    const ys = decodeArray(use.y);
    if (!xs || !ys) return;
    let s = out.get(name);
    if (!s) {
      s = { pts: [] };
      out.set(name, s);
    }
    for (let k = 0; k < xs.length && k < ys.length; k++) {
      const t = gridTimeMs(xs[k]);
      const y = ys[k] === null || ys[k] === undefined ? NaN : Number(ys[k]);
      if (isFinite(t)) s.pts.push([t, y]);
    }
  });
  for (const [name, s] of out) {
    s.pts.sort((a, b) => a[0] - b[0]);
    out.set(name, { t: s.pts.map((p) => p[0]), v: s.pts.map((p) => p[1]) });
  }
  return out;
}

function gridAlertMarks(fig, axisStations) {
  const out = new Map();
  const add = (name, mark) => {
    const key = neighbourKey(name);
    if (!out.has(key)) out.set(key, []);
    out.get(key).push(mark);
  };
  for (const sh of (fig && fig.layout && fig.layout.shapes) || []) {
    if (!sh || sh.type !== "rect" || typeof sh.xref !== "string") continue;
    const name = axisStations.get(sh.xref);
    const color = solid(sh.fillcolor);
    if (!name || !color) continue;
    const a = gridTimeMs(sh.x0);
    const b = gridTimeMs(sh.x1);
    if (!isFinite(a) || !isFinite(b)) continue;
    add(name, { x0: Math.min(a, b), x1: Math.max(a, b), color: color, point: false });
  }
  for (const tr of (fig && fig.data) || []) {
    if (!tr || tr.mode !== "markers" || tr.hovertemplate || tr.wxTemplate) continue;
    if (tr.meta && tr.meta.band_hover) continue;
    const name = axisStations.get(tr.xaxis || "x");
    if (!name) continue;
    const xs = decodeArray(tr.x) || [];
    const raw = tr.marker && tr.marker.color;
    const colors = decodeArray(raw);
    const flat = typeof raw === "string" ? raw : null;
    for (let i = 0; i < xs.length; i++) {
      const t = gridTimeMs(xs[i]);
      const color = solid((colors && colors[i]) || flat);
      if (!isFinite(t) || !color) continue;
      add(name, {
        x0: t - NEIGHBOUR_MAP_MATCH_MS,
        x1: t + NEIGHBOUR_MAP_MATCH_MS,
        color: color,
        point: true,
      });
    }
  }
  return out;
}

function gridAlertsAt(marks, xval) {
  const out = new Map();
  for (const [key, list] of marks) {
    for (const m of list) {
      if (xval >= m.x0 && xval < m.x1) {
        out.set(key, m.color);
        break;
      }
    }
  }
  return out;
}

function windowAlertInfo(findings) {
  const out = new Map();
  const ranked = (findings || [])
    .filter((f) => f && f.station && f.section)
    .slice()
    .sort((a, b) => ovSeverity(b) - ovSeverity(a));
  for (const f of ranked) {
    const key = neighbourKey(f.station);
    if (!out.has(key)) out.set(key, []);
    const list = out.get(key);
    if (list.some((x) => x.section === f.section)) continue;
    list.push({ section: f.section, color: solid(f.color) || NEIGHBOUR_MAP_RING_FALLBACK });
  }
  return out;
}

function windowAlertColors(findings) {
  const best = new Map();
  for (const f of findings || []) {
    if (!f || !f.station) continue;
    const key = neighbourKey(f.station);
    const sev = ovSeverity(f);
    const have = best.get(key);
    if (have && have.sev >= sev) continue;
    best.set(key, { sev: sev, color: solid(f.color) || NEIGHBOUR_MAP_RING_FALLBACK });
  }
  const out = new Map();
  for (const [key, v] of best) out.set(key, v.color);
  return out;
}

function glSized(gl) {
  try {
    const box = gl.getContainer();
    const cv = gl.getCanvas();
    if (!box || !cv) return false;
    const w = Math.round(parseFloat(cv.style.width) || 0);
    const h = Math.round(parseFloat(cv.style.height) || 0);
    return (
      w > 0 && h > 0 &&
      w === Math.round(box.clientWidth) &&
      h === Math.round(box.clientHeight)
    );
  } catch (e) {
    return false;
  }
}

let _plotDragging = false;

let _plotPress = null;

const _plotDragEnds = new Set();

const PLOT_PRESS_MOVE_PX = 3;

function safeCall(fn, arg) {
  try {
    fn(arg);
  } catch (e) {
    void e;
  }
}

function endPlotDrag(ev) {
  if (!_plotDragging) return;
  _plotDragging = false;
  const press = _plotPress;
  _plotPress = null;
  const at = ev && typeof ev.clientX === "number" ? { x: ev.clientX, y: ev.clientY } : null;
  const run = Array.from(_plotDragEnds);
  _plotDragEnds.clear();
  setTimeout(() => {
    for (const fn of run) safeCall(fn);
    if (!press) return;
    for (const w of press.watchers) {
      if (w.done) continue;
      w.done = true;
      safeCall(w.end, at);
    }
  }, 0);
}

document.addEventListener("pointerdown", (ev) => {
  if (ev.button !== 0 || (ev.pointerType && ev.pointerType !== "mouse")) return;
  const t = ev.target;
  if (!t || !t.closest || !t.closest(".js-plotly-plot")) return;
  if (t.closest(".wx-nb-map")) return;
  _plotDragging = true;
  _plotPress = { x: ev.clientX, y: ev.clientY, moved: false, watchers: new Set() };
}, true);

document.addEventListener("pointermove", (ev) => {
  const press = _plotPress;
  if (!press || press.moved) return;
  if (
    Math.abs(ev.clientX - press.x) < PLOT_PRESS_MOVE_PX &&
    Math.abs(ev.clientY - press.y) < PLOT_PRESS_MOVE_PX
  ) {
    return;
  }
  press.moved = true;
  for (const w of press.watchers) {
    if (w.done) continue;
    w.done = true;
    safeCall(w.moved);
  }
}, true);

document.addEventListener("pointerup", endPlotDrag, true);

document.addEventListener("pointercancel", endPlotDrag, true);

window.addEventListener("blur", endPlotDrag);

function pointInside(node, at) {
  if (!at) return false;
  const hit = document.elementFromPoint(at.x, at.y);
  return !!hit && node.contains(hit);
}

function onPlotLeave(pd, fn) {
  pd.addEventListener("mouseleave", () => {
    const press = _plotPress;
    if (!_plotDragging || !press || press.moved) {
      fn();
      return;
    }
    press.watchers.add({
      done: false,
      moved: fn,
      end: (at) => {
        if (!pointInside(pd, at)) fn();
      },
    });
  });
}

function collapseMapAttribution(plot) {
  const fold = () => {
    const box = plot.querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show");
    if (!box) return false;
    box.classList.remove("maplibregl-compact-show");
    box.removeAttribute("open");
    return true;
  };
  if (fold()) return () => {};
  const watch = new MutationObserver(() => {
    if (fold()) stop();
  });
  const timer = setTimeout(() => stop(), NEIGHBOUR_MAP_ATTRIB_WAIT_MS);
  const stop = () => {
    watch.disconnect();
    clearTimeout(timer);
  };
  watch.observe(plot, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class", "open"],
  });
  return stop;
}

let _sharedNeighbourMap = null;

let _mapHolder = null;

function mapHolder() {
  if (_mapHolder && _mapHolder.isConnected) return _mapHolder;
  ensureNeighbourMapStyles();
  _mapHolder = el("div", "wx-nb-map-park");
  _mapHolder.setAttribute("aria-hidden", "true");
  document.body.appendChild(_mapHolder);
  return _mapHolder;
}

function sharedNeighbourMap() {
  if (!_sharedNeighbourMap) _sharedNeighbourMap = neighbourMap();
  return _sharedNeighbourMap;
}

const MAP_TILE_CONCURRENCY = 4;

const MAP_TILE_SEEN_MAX = 6000;

const MAP_TILE_MAX_ZOOM = 15;

const _tileSeen = new Set();

const _tileQueue = [];

let _tileActive = 0;

function mapTileUrl(z, x, y, tpl) {
  return (tpl || NEIGHBOUR_MAP_DEM_TILES).replace("{z}", z).replace("{x}", x).replace("{y}", y);
}

function mapTileTemplates() {
  const out = [];
  if (_nbSatOn) out.push(NB_SAT_TILES);
  out.push(NEIGHBOUR_MAP_DEM_TILES);
  return out;
}

function mapTilesFor(view, w, h, tz) {
  const world = 512 * Math.pow(2, view.zoom);
  const lat = Math.max(-85, Math.min(85, view.center.lat));
  const rad = (lat * Math.PI) / 180;
  const cx = ((view.center.lon + 180) / 360) * world;
  const cy = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * world;
  const n = Math.pow(2, tz);
  const ts = world / n;
  const x0 = Math.floor((cx - w / 2) / ts);
  const x1 = Math.floor((cx + w / 2) / ts);
  const y0 = Math.max(0, Math.floor((cy - h / 2) / ts));
  const y1 = Math.min(n - 1, Math.floor((cy + h / 2) / ts));
  const out = [];
  const tpls = mapTileTemplates();
  for (let x = x0; x <= x1; x++) {
    const wx = ((x % n) + n) % n;
    for (let y = y0; y <= y1; y++) {
      for (const tpl of tpls) out.push(mapTileUrl(tz, wx, y, tpl));
    }
  }
  return out;
}

function mapTileZoom(zoom) {
  return Math.max(0, Math.min(MAP_TILE_MAX_ZOOM, Math.round(zoom + 1)));
}

let _tilePaused = false;

function pauseMapTiles(on) {
  if (_tilePaused === on) return;
  _tilePaused = on;
  if (!on) pumpMapTiles();
}

function pumpMapTiles() {
  while (!_tilePaused && _tileActive < MAP_TILE_CONCURRENCY && _tileQueue.length) {
    const url = _tileQueue.shift();
    _tileActive += 1;
    fetch(url, { mode: "cors", credentials: "omit" })
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => {
        _tileSeen.delete(url);
      })
      .then(() => {
        _tileActive -= 1;
        pumpMapTiles();
      });
  }
}

function queueMapTiles(urls, front) {
  if (_tileSeen.size > MAP_TILE_SEEN_MAX) _tileSeen.clear();
  const fresh = [];
  for (const url of urls) {
    if (_tileSeen.has(url)) continue;
    _tileSeen.add(url);
    fresh.push(url);
  }
  if (!fresh.length) return;
  if (front) _tileQueue.unshift(...fresh);
  else _tileQueue.push(...fresh);
  pumpMapTiles();
}

function predictedMapView(name, size) {
  const at = stationCoord(name);
  if (!at || !size) return null;
  const ranked = (_nbGroups && _nbGroups.get(neighbourKey(name))) || [];
  const points = [at];
  for (const other of ranked) {
    if (neighbourKey(other) === neighbourKey(name)) continue;
    const p = stationCoord(other);
    if (p) points.push(p);
  }
  if (points.length < 2) return null;
  return neighbourMapView(points, size.w, size.h, null);
}

function stationTileSets(name, size) {
  const view = predictedMapView(name, size);
  if (!view) return null;
  const tz = mapTileZoom(view.zoom);
  return {
    parent: tz > 0 ? mapTilesFor(view, size.w, size.h, tz - 1) : [],
    exact: mapTilesFor(view, size.w, size.h, tz),
  };
}

function warmStationTiles(name) {
  const map = _sharedNeighbourMap;
  if (!map || !map.warmable()) return;
  const sets = stationTileSets(name, map.gridSize());
  if (!sets) return;
  queueMapTiles(sets.parent.concat(sets.exact), true);
}

function inActivePane(node) {
  return !!(node && node.closest && node.closest(".tab-pane.active"));
}

function inShownPane(node) {
  return inActivePane(node) && !($panes && $panes.classList.contains("wx-holding"));
}

function inHeldPane(node) {
  return !!(node && node.closest && node.closest(".tab-pane.active, .tab-pane.wx-stale"));
}

function fitRailPlots(row) {
  if (!row || !row.querySelectorAll || !window.Plotly) return;
  for (const pd of row.querySelectorAll(".wx-detail-plot")) {
    if (!pd._fullLayout || !pd.isConnected) continue;
    const w = Math.round(pd.clientWidth || 0);
    const cur = Math.round(pd._fullLayout.width || 0);
    if (!w || Math.abs(w - cur) < 2) continue;
    try {
      const p = Plotly.relayout(pd, { width: w });
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (e) {
      void e;
    }
  }
  const grids = Array.from(row.querySelectorAll(".station-grid")).filter(
    (g) => typeof g._wxRefresh === "function"
  );
  if (!grids.length) return;
  for (const g of grids) if (typeof g._wxRailFit === "function") g._wxRailFit();
  requestAnimationFrame(() => {
    for (const g of grids) if (g.isConnected) g._wxRefresh();
  });
}

const MAPLIBRE_VERSION = "5.24.2";

const MAPLIBRE_JS =
  "https://cdn.jsdelivr.net/npm/maplibre-gl@" + MAPLIBRE_VERSION + "/dist/maplibre-gl.js";

const MAPLIBRE_CSS =
  "https://cdn.jsdelivr.net/npm/maplibre-gl@" + MAPLIBRE_VERSION + "/dist/maplibre-gl.css";

let _maplibre = null;

let _maplibreLoad = null;

function loadMapLibre() {
  if (_maplibre) return Promise.resolve(_maplibre);
  if (_maplibreLoad) return _maplibreLoad;
  _maplibreLoad = new Promise((resolve, reject) => {
    if (!document.querySelector("link[data-wx-maplibre]")) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = MAPLIBRE_CSS;
      css.crossOrigin = "anonymous";
      css.setAttribute("data-wx-maplibre", "1");
      document.head.appendChild(css);
    }
    const js = document.createElement("script");
    js.src = MAPLIBRE_JS;
    js.async = true;
    js.crossOrigin = "anonymous";
    js.onload = () => {
      if (window.maplibregl && typeof window.maplibregl.Map === "function") {
        _maplibre = window.maplibregl;
        resolve(_maplibre);
      } else {
        reject(new Error("maplibre missing"));
      }
    };
    js.onerror = () => reject(new Error("maplibre load failed"));
    document.head.appendChild(js);
  });
  _maplibreLoad.catch(() => {
    _maplibreLoad = null;
  });
  return _maplibreLoad;
}

const NB_ST = "nb-st";

const NB_CAND = "nb-cand";

const NB_SPOKE = "nb-sp";

const NB_HIT_LAYERS = ["nb-dot", "nb-star", "nb-cand"];

const NB_TEXT_PX = 11;

const NB_TEXT_PX_BIG = 12;

const NB_PILL_PAD = [1, 5, 1, 5];

const NB_PILL_PAD_BIG = [2, 7, 2, 7];

const NB_DIST_PX = 12;

const NB_FONT_WAIT_MS = 1500;

const NB_DEFAULT_VO = ["left", [1, 0]];

const NB_FADE_MS = 300;

const NB_FADE_PROPS = [
  ["nb-rain", "circle-opacity"],
  ["nb-rain", "circle-stroke-opacity"],
  ["nb-spoke-shade", "line-opacity"],
  ["nb-spoke", "line-opacity"],
  ["nb-cand", "circle-opacity"],
  ["nb-cand", "circle-stroke-opacity"],
  ["nb-ring", "circle-opacity"],
  ["nb-halo", "circle-opacity"],
  ["nb-dot", "circle-opacity"],
  ["nb-dot", "circle-stroke-opacity"],
  ["nb-barb", "icon-opacity"],
  ["nb-star", "icon-opacity"],
  ["nb-dist", "text-opacity"],
  ["nb-lab-opt", "text-opacity"],
  ["nb-lab-opt", "icon-opacity"],
  ["nb-lab-req", "text-opacity"],
  ["nb-lab-req", "icon-opacity"],
];

function nbFontStacks() {
  const raw = cssVar("--wx-font", "\"BC Sans\", \"Noto Sans\", Verdana, Arial, sans-serif");
  const names = raw
    .split(",")
    .map((n) => n.trim().replace(/^["']|["']$/g, ""))
    .filter((n) => n && !/^(sans-serif|serif|monospace|system-ui)$/i.test(n));
  const list = names.length ? names : ["Arial"];
  return { regular: list, bold: [list[0] + " Bold"].concat(list), first: list[0] };
}

function nbFontsReady(first) {
  if (!document.fonts || typeof document.fonts.load !== "function") return Promise.resolve();
  const want = Promise.all([
    document.fonts.load(`400 ${NB_TEXT_PX}px "${first}"`),
    document.fonts.load(`700 ${NB_TEXT_PX}px "${first}"`),
  ]).catch(() => {});
  const cap = new Promise((resolve) => setTimeout(resolve, NB_FONT_WAIT_MS));
  return Promise.race([want, cap]);
}

const NB_HIT_PAD = 4;

function cssVar(name, fallback) {
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  } catch (e) {
    return fallback;
  }
}

function cssPx(name, fallback) {
  const v = parseFloat(cssVar(name, ""));
  return Number.isFinite(v) ? v : fallback;
}

function mapCanvas(w, h, ratio) {
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.ceil(w * ratio));
  cv.height = Math.max(1, Math.ceil(h * ratio));
  const ctx = cv.getContext("2d");
  ctx.scale(ratio, ratio);
  return { cv: cv, ctx: ctx };
}

function mapImageData(cv) {
  const ctx = cv.getContext("2d");
  return { width: cv.width, height: cv.height, data: ctx.getImageData(0, 0, cv.width, cv.height).data };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function drawBarbCanvas(ctx, speed, color) {
  const n = Math.round(speed / BARB_UNIT) * BARB_UNIT;
  const c = BARB_HALF;
  const tip = c - BARB_STAFF;
  const strokes = [];
  const fills = [];
  let calm = false;
  if (n < BARB_UNIT) {
    calm = true;
  } else {
    strokes.push([c, c, c, tip]);
    let rest = n;
    const pennants = Math.floor(rest / 50);
    rest -= pennants * 50;
    const fulls = Math.floor(rest / 10);
    rest -= fulls * 10;
    const half = rest >= 5;
    let y = tip;
    for (let i = 0; i < pennants; i++) {
      fills.push([c, y, c + BARB_FEATHER, y - BARB_SLANT, c, y + BARB_PENNANT]);
      y += BARB_PENNANT + 2;
    }
    for (let i = 0; i < fulls; i++) {
      strokes.push([c, y, c + BARB_FEATHER, y - BARB_SLANT]);
      y += BARB_STEP;
    }
    if (half) {
      if (!pennants && !fulls) y += BARB_STEP;
      strokes.push([c, y, c + BARB_FEATHER / 2, y - BARB_SLANT / 2]);
    }
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const pass = (ink, width) => {
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = width;
    if (calm) {
      ctx.beginPath();
      ctx.arc(c, c, BARB_CALM_R, 0, 2 * Math.PI);
      ctx.stroke();
    }
    for (const s of strokes) {
      ctx.beginPath();
      ctx.moveTo(s[0], s[1]);
      ctx.lineTo(s[2], s[3]);
      ctx.stroke();
    }
    for (const f of fills) {
      ctx.beginPath();
      ctx.moveTo(f[0], f[1]);
      ctx.lineTo(f[2], f[3]);
      ctx.lineTo(f[4], f[5]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  };
  pass("#fff", BARB_HALO);
  pass(color, BARB_STROKE);
  ctx.beginPath();
  ctx.arc(c, c, BARB_DOT_R, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "#fff";
  ctx.stroke();
}

function pitchedMapView(points, w, h, pad, pitch, fov) {
  const p = (pitch * Math.PI) / 180;
  if (!(p > 0.01) || !points.length) return neighbourMapView(points, w, h, pad);
  const room = pad || {};
  const box = {
    top: Math.max(room.top || 0, h * 0.16),
    bottom: Math.max(room.bottom || 0, h * 0.16),
    left: Math.max(room.left || 0, w * 0.2),
    right: Math.max(room.right || 0, w * 0.2),
  };
  const D = h / 2 / Math.tan(((fov || 36.87) * Math.PI) / 360);
  const sinp = Math.sin(p);
  const cosp = Math.cos(p);
  const merc = points.map((q) => {
    const r = (Math.max(-85, Math.min(85, q.lat)) * Math.PI) / 180;
    return {
      x: (q.lon + 180) / 360,
      y: (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2,
    };
  });
  const roomL = box.left;
  const roomR = w - box.right;
  const roomT = box.top;
  const roomB = h - box.bottom;
  const midX = (roomL + roomR) / 2;
  const midY = (roomT + roomB) / 2;
  const project = (cx, cy, s) => {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const m of merc) {
      const X = (m.x - cx) * s;
      const Y = (m.y - cy) * s;
      const den = D - Y * sinp;
      if (den <= D * 0.05) return null;
      const sx = w / 2 + (X * D) / den;
      const sy = h / 2 + (Y * cosp * D) / den;
      x0 = Math.min(x0, sx);
      x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy);
      y1 = Math.max(y1, sy);
    }
    return { x0: x0, x1: x1, y0: y0, y1: y1 };
  };
  let mx = 0;
  let my = 0;
  for (const m of merc) {
    mx += m.x;
    my += m.y;
  }
  mx /= merc.length;
  my /= merc.length;
  const settle = (zoom) => {
    const s = 512 * Math.pow(2, zoom);
    let cx = mx;
    let cy = my;
    for (let i = 0; i < 12; i++) {
      const b = project(cx, cy, s);
      if (!b) return null;
      const ex = (b.x0 + b.x1) / 2 - midX;
      const ey = (b.y0 + b.y1) / 2 - midY;
      if (Math.abs(ex) < 0.5 && Math.abs(ey) < 0.5) break;
      cx += ex / s;
      cy += ey / (s * cosp);
    }
    const b = project(cx, cy, s);
    if (!b) return null;
    return {
      fits: b.x1 - b.x0 <= roomR - roomL + 0.5 && b.y1 - b.y0 <= roomB - roomT + 0.5,
      cx: cx,
      cy: cy,
    };
  };
  let lo = NEIGHBOUR_MAP_ZOOM_MIN;
  let hi = NEIGHBOUR_MAP_ZOOM_MAX;
  let best = null;
  const top = settle(hi);
  if (top && top.fits) best = { zoom: hi, cx: top.cx, cy: top.cy };
  for (let i = 0; i < 18 && !best; i++) {
    const mid = (lo + hi) / 2;
    const r = settle(mid);
    if (r && r.fits) lo = mid;
    else hi = mid;
  }
  if (!best) {
    const r = settle(lo);
    if (!r) return neighbourMapView(points, w, h, pad);
    best = { zoom: lo, cx: r.cx, cy: r.cy };
  }
  return {
    center: {
      lon: best.cx * 360 - 180,
      lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * best.cy))) * 180) / Math.PI,
    },
    zoom: best.zoom,
  };
}

const NB_ANCHORS = [
  ["left", 1, 0, false],
  ["right", -1, 0, false],
  ["bottom", 0, -1, false],
  ["top", 0, 1, false],
  ["bottom-left", 1, -1, true],
  ["bottom-right", -1, -1, true],
  ["top-left", 1, 1, true],
  ["top-right", -1, 1, true],
];

function nbLabelAnchors(q, lw, lh, gap, pad, ts, w, h) {
  const inside = [];
  const outside = [];
  for (const [name, sx, sy, diag] of NB_ANCHORS) {
    const g = diag ? gap - 2 : gap;
    const x0 = sx > 0 ? q.x + g : sx < 0 ? q.x - g - lw : q.x - lw / 2;
    const y0 = sy > 0 ? q.y + g : sy < 0 ? q.y - g - lh : q.y - lh / 2;
    const ox = sx * (g + pad[1] + 1);
    const oy = sy * (g + pad[0] + 1);
    const entry = [name, [ox / ts, oy / ts]];
    const fits = x0 >= 2 && y0 >= 2 && x0 + lw <= w - 2 && y0 + lh <= h - 2;
    (fits ? inside : outside).push(entry);
  }
  const out = [];
  for (const e of inside.length ? inside : outside) out.push(e[0], e[1]);
  return out;
}

function nbMapStyle(colors, fonts) {
  const base = JSON.parse(JSON.stringify(NEIGHBOUR_MAP_STYLE));
  const empty = { type: "FeatureCollection", features: [] };
  base.sky = {
    "sky-color": "#c3d2de",
    "horizon-color": "#e4e9ec",
    "fog-color": "#e4e9ec",
    "sky-horizon-blend": 0.5,
    "horizon-fog-blend": 0.7,
    "fog-ground-blend": 0.9,
    "atmosphere-blend": 0,
  };
  base.sources[NB_TERRAIN_SOURCE] = {
    type: "raster-dem",
    tiles: [NEIGHBOUR_MAP_DEM_TILES],
    tileSize: 256,
    maxzoom: 15,
    encoding: "terrarium",
  };
  base.sources[NB_ST] = { type: "geojson", data: empty };
  base.sources[NB_CAND] = { type: "geojson", data: empty };
  base.sources[NB_SPOKE] = { type: "geojson", data: empty };
  const fs = (k) => ["boolean", ["feature-state", k], false];
  const flat = { "circle-pitch-alignment": "viewport", "circle-pitch-scale": "viewport" };
  const label = (id, filter, overlap) => ({
    id: id,
    type: "symbol",
    source: NB_ST,
    filter: filter,
    layout: {
      "text-field": [
        "format",
        ["get", "t1"],
        {
          "text-font": ["case", ["==", ["get", "bold"], true], ["literal", fonts.bold], ["literal", fonts.regular]],
          "text-color": ["to-color", ["get", "c1"]],
        },
        ["get", "t2"],
        { "text-color": ["to-color", ["get", "c2"]] },
      ],
      "text-font": ["literal", fonts.regular],
      "text-size": ["get", "ts"],
      "text-max-width": 100,
      "text-line-height": 1,
      "icon-image": ["get", "pill"],
      "icon-text-fit": "both",
      "icon-text-fit-padding": ["literal", NB_PILL_PAD],
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-pitch-alignment": "viewport",
      "icon-rotation-alignment": "viewport",
      "text-variable-anchor-offset": ["get", "vo"],
      "text-allow-overlap": overlap,
      "text-ignore-placement": false,
      "text-padding": 2,
      "text-pitch-alignment": "viewport",
      "text-rotation-alignment": "viewport",
      "symbol-sort-key": ["get", "o"],
    },
  });
  base.layers.push(
    {
      id: "nb-rain",
      type: "circle",
      source: NB_ST,
      paint: Object.assign({
        "circle-radius": ["number", ["feature-state", "rain"], 0],
        "circle-color": "rgba(86,180,233,0.28)",
        "circle-stroke-color": "rgba(42,125,176,0.45)",
        "circle-stroke-width": 1,
        "circle-opacity": ["case", [">", ["number", ["feature-state", "rain"], 0], 0], 1, 0],
        "circle-stroke-opacity": ["case", [">", ["number", ["feature-state", "rain"], 0], 0], 1, 0],
      }, flat),
    },
    {
      id: "nb-spoke-shade",
      type: "line",
      source: NB_SPOKE,
      layout: { "line-cap": "round" },
      paint: { "line-color": "rgba(0,0,0,0.55)", "line-width": 3.5, "line-blur": 1.5 },
    },
    {
      id: "nb-spoke",
      type: "line",
      source: NB_SPOKE,
      layout: { "line-cap": "round" },
      paint: {
        "line-color": NEIGHBOUR_MAP_LINE_COLOR,
        "line-opacity": NEIGHBOUR_MAP_LINE_OPACITY,
        "line-width": 1.5,
      },
    },
    {
      id: "nb-cand",
      type: "circle",
      source: NB_CAND,
      paint: Object.assign({
        "circle-radius": NEIGHBOUR_MAP_CAND_PX / 2,
        "circle-color": [
          "case",
          fs("hit"), colors.focus,
          ["all", fs("hover"), ["!", ["get", "x"]]], colors.muted,
          colors.disabled,
        ],
        "circle-stroke-color": "#fff",
        "circle-stroke-width": 2,
      }, flat),
    },
    {
      id: "nb-ring",
      type: "circle",
      source: NB_ST,
      paint: Object.assign({
        "circle-radius": ["+", ["get", "r"], 2 + NEIGHBOUR_MAP_RING_PX],
        "circle-color": ["coalesce", ["feature-state", "ring"], "rgba(0,0,0,0)"],
        "circle-opacity": ["case", ["to-boolean", ["feature-state", "ring"]], 1, 0],
      }, flat),
    },
    {
      id: "nb-halo",
      type: "circle",
      source: NB_ST,
      filter: ["!=", ["get", "f"], true],
      paint: Object.assign({
        "circle-radius": ["+", ["get", "r"], 3],
        "circle-color": colors.text,
        "circle-opacity": ["case", ["any", fs("hot"), fs("peek")], 1, 0],
      }, flat),
    },
    {
      id: "nb-dot",
      type: "circle",
      source: NB_ST,
      filter: ["!=", ["get", "f"], true],
      paint: Object.assign({
        "circle-radius": ["get", "r"],
        "circle-color": [
          "case",
          fs("hit"), colors.focus,
          ["to-boolean", ["feature-state", "tint"]], ["to-color", ["feature-state", "tint"]],
          NEIGHBOUR_MAP_STATION_COLOR,
        ],
        "circle-stroke-color": "#fff",
        "circle-stroke-width": ["case", ["any", fs("hot"), fs("peek")], 1, 2],
        "circle-opacity": ["case", fs("barbed"), 0, fs("off"), 0.35, 1],
        "circle-stroke-opacity": ["case", fs("barbed"), 0, fs("off"), 0.35, 1],
      }, flat),
    },
    {
      id: "nb-barb",
      type: "symbol",
      source: NB_ST,
      filter: ["!=", ["get", "b"], ""],
      layout: {
        "icon-image": ["get", "b"],
        "icon-rotate": ["get", "d"],
        "icon-rotation-alignment": "map",
        "icon-pitch-alignment": "viewport",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    },
    {
      id: "nb-star",
      type: "symbol",
      source: NB_ST,
      filter: ["==", ["get", "f"], true],
      layout: {
        "icon-image": "nb-star",
        "icon-pitch-alignment": "viewport",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
      },
    },
    {
      id: "nb-dist",
      type: "symbol",
      source: NB_SPOKE,
      layout: {
        "symbol-placement": "line-center",
        "text-field": ["get", "dt"],
        "text-font": ["literal", fonts.regular],
        "text-size": NB_DIST_PX,
        "text-max-width": 100,
        "text-line-height": 1,
        "text-rotation-alignment": "map",
        "text-pitch-alignment": "viewport",
        "text-keep-upright": true,
        "text-offset": [0, -0.8],
        "text-allow-overlap": false,
        "text-padding": 2,
      },
      paint: {
        "text-color": "#ffffff",
        "text-halo-color": "rgba(0,0,0,0.75)",
        "text-halo-width": 1.5,
        "text-halo-blur": 0.4,
      },
    },
    label("nb-lab-opt", ["==", ["get", "lab"], 2], false),
    label("nb-lab-req", ["==", ["get", "lab"], 1], true),
    {
      id: "nb-blk",
      type: "symbol",
      source: NB_ST,
      layout: {
        "icon-image": "nb-blk",
        "icon-size": ["get", "bs"],
        "icon-padding": 0,
        "icon-allow-overlap": true,
        "icon-ignore-placement": false,
        "icon-pitch-alignment": "viewport",
      },
      paint: { "icon-opacity": 0 },
    }
  );
  return base;
}

function neighbourMap() {
  ensureNeighbourMapStyles();
  loadMapLibre().catch(() => {});
  const node = el("div", "wx-nb-map");
  const plot = el("div", "wx-nb-map-plot");
  const chip = el("div", "wx-nb-map-time");
  const tip = el("div", "wx-nb-map-tip");
  const scaleBar = el("div", "wx-nb-map-scale");
  node.appendChild(plot);
  node.appendChild(chip);
  node.appendChild(tip);
  node.appendChild(scaleBar);
  const tools = el("div", "wx-nb-map-tools");
  const compassBtn = el("button", "wx-nb-map-compass");
  compassBtn.type = "button";
  compassBtn.title = "Reset north";
  compassBtn.setAttribute("aria-label", "Reset north");
  compassBtn.innerHTML = NB_COMPASS_SVG;
  const terrainBtn = el("button", "wx-nb-map-tool", "3D");
  terrainBtn.type = "button";
  terrainBtn.title = "Terrain. Right-drag or Ctrl+drag to tilt and rotate";
  tools.appendChild(compassBtn);
  tools.appendChild(terrainBtn);
  node.appendChild(tools);

  const paintScale = (lat, zoom) => {
    const step = mapScaleStep(lat, zoom);
    if (!step) {
      scaleBar.className = "wx-nb-map-scale";
      return;
    }
    scaleBar.style.width = step.px + "px";
    scaleBar.textContent = step.text;
    scaleBar.className = "wx-nb-map-scale on";
  };

  let gl = null;
  let glReady = false;
  let creating = false;
  let pending = null;
  let colors = null;
  let acts = null;
  let valuesAt = null;
  let owner = null;
  let expanded = !isMobile();
  let drawn = false;
  let sig = null;
  let last = null;
  let cur = null;
  let cands = [];
  let hoverAt = null;
  let shownAt = null;
  let hoverStation = null;
  let shownStation = null;
  let hoverRing = null;
  let shownRing = null;
  let home = null;
  let forceFit = false;
  let keepNext = false;
  let shownWide = false;
  let shownSet = null;
  let shownFocus = null;
  let marked = null;
  let peekKey = null;
  let peekColor = null;
  let zoomOn = false;
  let tool = null;
  let clearTimer = 0;
  let parked = false;
  let drawnSize = null;
  let drawnFc = null;
  let stale = false;
  let aimUntil = 0;
  let aimView = null;
  let dataSig = null;
  let spokeSig = null;
  let candSig = null;
  let stStates = [];
  let candStates = [];
  let hovered = null;
  let fonts = null;

  const zoomMode = () => !!(owner && owner._wxMapZoomLabels);

  const liveMap = () => (gl && glReady ? gl : null);

  const fixedSize = () =>
    owner && typeof owner._wxMapSize === "function" ? owner._wxMapSize() : null;

  const size = () =>
    fixedSize() ||
    (expanded
      ? { w: NEIGHBOUR_MAP_WIDTH_EXPANDED, h: NEIGHBOUR_MAP_HEIGHT_EXPANDED }
      : { w: NEIGHBOUR_MAP_WIDTH, h: NEIGHBOUR_MAP_HEIGHT });

  const folded = () => collapsed && !fixedSize();

  const syncChrome = () => {
    node.classList.toggle("wx-nb-map-flat", !!(owner && owner._wxMapFlat));
    const fixed = !!fixedSize();
    node.classList.toggle("wx-nb-map-fixed", fixed);
    node.classList.toggle("collapsed", collapsed && !fixed);
    node.classList.toggle("wx-expanded", fixed || expanded);
  };

  const replay = () => {
    if (!last) return;
    sig = null;
    show(last.focus, last.names, valuesAt, owner, acts, last.quiet);
  };

  const btn = expandButton(() => {
    expanded = !expanded;
    setExpandButton(btn, expanded);
    node.classList.toggle("wx-expanded", expanded);
    dataSig = null;
    replay();
  });
  setExpandButton(btn, expanded);
  node.classList.toggle("wx-expanded", expanded);
  node.appendChild(btn);

  let collapsed = isMobile();
  let refitOnOpen = false;
  node.classList.toggle("collapsed", collapsed);
  const minBtn = el("button", "wx-expand-btn wx-nb-map-min");
  minBtn.type = "button";
  minBtn.innerHTML = MAP_MIN_ICON;
  minBtn.setAttribute("aria-label", "Minimise map");
  const pill = el("button", "wx-nb-map-pill");
  pill.type = "button";
  pill.innerHTML = MAP_PILL_ICON;
  pill.appendChild(el("span", null, "Map"));
  const setCollapsed = (on) => {
    collapsed = on;
    node.classList.toggle("collapsed", on);
    hideTip();
    if (owner && node.classList.contains("show")) markRow(owner, true);
    if (on) return;
    if (refitOnOpen && last) {
      refitOnOpen = false;
      forceFit = true;
      replay();
      return;
    }
    requestAnimationFrame(() => {
      fitCanvas();
      paint();
    });
  };
  minBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    setCollapsed(true);
  });
  pill.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (!expanded && !isMobile()) {
      expanded = true;
      setExpandButton(btn, true);
      node.classList.toggle("wx-expanded", true);
      refitOnOpen = true;
    }
    setCollapsed(false);
  });
  node.appendChild(minBtn);
  node.appendChild(pill);

  const fitCanvas = () => {
    if (!gl) return;
    if (glSized(gl)) return;
    try {
      gl.resize();
    } catch (e) {
      void e;
    }
  };

  const reveal = () => node.classList.remove("wx-nb-map-wait");

  let fadeRaw = null;
  let fadeToken = 0;
  let fadeFrame = 0;

  const fadeSet = (map, t) => {
    NB_FADE_PROPS.forEach(([id, prop], i) => {
      const raw = fadeRaw[i];
      const base = raw === undefined ? 1 : raw;
      const v = t >= 1 ? raw : typeof base === "number" ? base * t : ["*", t, base];
      try {
        map.setPaintProperty(id, prop, v);
      } catch (e) {
        void e;
      }
    });
  };

  const fadeHide = (map) => {
    if (!fadeRaw) {
      fadeRaw = NB_FADE_PROPS.map(([id, prop]) => {
        try {
          return map.getPaintProperty(id, prop);
        } catch (e) {
          return undefined;
        }
      });
    }
    fadeToken += 1;
    const token = fadeToken;
    if (fadeFrame) {
      cancelAnimationFrame(fadeFrame);
      fadeFrame = 0;
    }
    fadeSet(map, 0);
    let started = false;
    const run = () => {
      if (started || token !== fadeToken) return;
      started = true;
      const t0 = performance.now();
      const step = () => {
        fadeFrame = 0;
        if (token !== fadeToken) return;
        const t = Math.min(1, (performance.now() - t0) / NB_FADE_MS);
        fadeSet(map, t);
        if (t < 1) fadeFrame = requestAnimationFrame(step);
      };
      step();
    };
    map.once("moveend", run);
    setTimeout(run, MAP_FC_EASE_MS + 150);
    return run;
  };

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = 0;
      if (!owner || !last || !node.isConnected || !drawn) return;
      const { w, h } = size();
      if (w + "x" + h !== drawnSize) replay();
    }, 150);
  });

  const readColors = () => ({
    disabled: cssVar("--disabled", "#c6c5c3"),
    muted: cssVar("--text-muted", "#6b6966"),
    focus: cssVar("--focus", "#2e5dd7"),
    text: cssVar("--text", "#2d2d2d"),
    secondary: cssVar("--text-secondary", "#474543"),
    line: cssVar("--line", "#d8d8d8"),
    lineDark: cssVar("--line-dark", "#898785"),
    radius: cssPx("--radius-small", 3),
  });

  const pixelRatio = () => Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));

  const big = () => node.classList.contains("wx-expanded");

  const barbIds = new Set();

  const barbImage = (speed) => {
    const n = Math.round(speed / BARB_UNIT) * BARB_UNIT;
    const id = "nb-barb-" + n;
    if (barbIds.has(id) && gl.hasImage(id)) return id;
    const r = pixelRatio();
    const { cv, ctx } = mapCanvas(BARB_BOX, BARB_BOX, r);
    drawBarbCanvas(ctx, n, NEIGHBOUR_MAP_STATION_COLOR);
    try {
      if (!gl.hasImage(id)) gl.addImage(id, mapImageData(cv), { pixelRatio: r });
      barbIds.add(id);
    } catch (e) {
      void e;
    }
    return id;
  };

  const pillImage = (edge, fill) => {
    const r = pixelRatio();
    const W = 20;
    const { cv, ctx } = mapCanvas(W, W, r);
    roundRectPath(ctx, 0.5, 0.5, W - 1, W - 1, Math.max(1, colors.radius));
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = edge;
      ctx.stroke();
    }
    const a = 6 * r;
    const b = (W - 6) * r;
    return {
      data: mapImageData(cv),
      opts: { pixelRatio: r, stretchX: [[a, b]], stretchY: [[a, b]], content: [a, a, b, b] },
    };
  };

  const addStaticImages = () => {
    const r = pixelRatio();
    const star = mapCanvas(NEIGHBOUR_MAP_STAR_PX + 4, NEIGHBOUR_MAP_STAR_PX + 4, r);
    const k = NEIGHBOUR_MAP_STAR_PX / 24;
    star.ctx.translate(2, 2);
    star.ctx.scale(k, k);
    const path = new Path2D(MAP_STAR_PATH);
    star.ctx.lineJoin = "round";
    star.ctx.lineWidth = 2.2;
    star.ctx.strokeStyle = "#fff";
    star.ctx.stroke(path);
    star.ctx.fillStyle = OVERLAY_FOCUS_COLOR;
    star.ctx.fill(path);
    gl.addImage("nb-star", mapImageData(star.cv), { pixelRatio: r });
    const blk = mapCanvas(10, 10, 1);
    gl.addImage("nb-blk", mapImageData(blk.cv), { pixelRatio: 1 });
    const pills = {
      "nb-pill": pillImage(colors.line, "#fff"),
      "nb-pill-d": pillImage(colors.lineDark, "#fff"),
    };
    for (const id in pills) gl.addImage(id, pills[id].data, pills[id].opts);
  };

  const measured = new Map();

  const measureLabel = (t, bold, ts) => {
    if (!t) return 0;
    const key = (bold ? "b" : "r") + ts + "|" + t;
    let v = measured.get(key);
    if (v !== undefined) return v;
    if (!measureCtx) measureCtx = mapCanvas(1, 1, 1).ctx;
    const fam = (fonts ? fonts.regular : ["sans-serif"]).map((n) => `"${n}"`).join(",");
    measureCtx.font = `${bold ? 700 : 400} ${ts}px ${fam}, sans-serif`;
    v = measureCtx.measureText(t).width;
    if (measured.size > 4000) measured.clear();
    measured.set(key, v);
    return v;
  };

  let measureCtx = null;

  let padSet = NB_PILL_PAD;

  const labelText = (display, meta, focus, reading) => {
    if (!reading) {
      return {
        t1: meta ? display + " " : display,
        c1: colors.text,
        bold: !!focus,
        t2: meta ? `(${meta})` : "",
        c2: colors.secondary,
      };
    }
    const off = reading.value === null;
    return {
      t1: meta ? `${display} (${meta}) ` : display + " ",
      c1: off ? colors.muted : colors.text,
      bold: !!focus,
      t2: off ? "no data" : reading.text,
      c2: off ? colors.muted : colors.text,
    };
  };

  const setStates = (source, list, i, next) => {
    const prev = list[i] || {};
    let changed = false;
    for (const k in next) {
      if (prev[k] !== next[k]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    list[i] = next;
    try {
      gl.setFeatureState({ source: source, id: i }, next);
    } catch (e) {
      void e;
    }
  };

  const paint = () => {
    if (!cur || !liveMap()) return;
    const status = typeof valuesAt === "function" ? valuesAt(hoverAt) : null;
    const readings = status && status.values ? status : null;
    const alerts = status && status.alerts ? status.alerts : null;
    const room = !!(readings && readings.barbs);
    shownAt = readings ? hoverAt : null;
    const ringKey = hoverAt !== null && hoverRing && hoverStation ? neighbourKey(hoverStation) : null;
    shownRing = ringKey ? hoverRing : null;
    const hot = hoverAt !== null && hoverStation ? neighbourKey(hoverStation) : null;
    shownStation = hoverStation;
    const zm = zoomMode();
    const ts = big() ? NB_TEXT_PX_BIG : NB_TEXT_PX;
    const vw = plot.clientWidth || size().w;
    const vh = plot.clientHeight || size().h;
    const pad = big() ? NB_PILL_PAD_BIG : NB_PILL_PAD;
    if (padSet !== pad) {
      padSet = pad;
      for (const id of ["nb-lab-opt", "nb-lab-req"]) {
        try {
          gl.setLayoutProperty(id, "icon-text-fit-padding", pad);
        } catch (e) {
          void e;
        }
      }
    }
    const feats = [];
    const keys = [];
    cur.forEach((s, i) => {
      const key = s.key;
      const ring = ringKey && key === ringKey
        ? solid(hoverRing) || hoverRing
        : alerts ? alerts.get(key) || null : null;
      let value = null;
      let barb = null;
      let rain = 0;
      let reading = null;
      if (readings) {
        const v = readings.values.get(key);
        value = v === undefined ? null : v;
        barb = readings.barbs ? readings.barbs.get(key) || null : null;
        const mm = readings.rain ? readings.rain.get(key) : null;
        rain = mm !== null && mm !== undefined && mm > 0 ? rainRadius(mm) : 0;
        const dirText = barb && barb.d !== null ? ` ${barb.d}\u00b0` : "";
        reading = {
          value: value,
          text: value === null ? "" : mapValueText(value, readings.col) + dirText,
        };
      }
      const barbOn = !!(barb && barb.s !== null && barb.d !== null);
      const on = !!peekKey && key === peekKey;
      const tint = on && peekColor && !s.isFocus ? solid(peekColor) || null : null;
      let lab = 0;
      if (s.isFocus || !s.quiet) lab = 1;
      else if (on) lab = 1;
      else if (zm && zoomOn) lab = 2;
      const text = lab
        ? s.quiet && zm
          ? labelText(s.display, on ? s.meta : null, s.isFocus, null)
          : labelText(s.display, s.meta, s.isFocus, reading)
        : { t1: "", c1: colors.text, bold: false, t2: "", c2: colors.text };
      const pill = on || key === hot ? "nb-pill-d" : "nb-pill";
      const b = barbOn ? barbImage(barb.s) : "";
      const reach = room ? BARB_STAFF : s.size / 2;
      let vo = NB_DEFAULT_VO;
      if (lab) {
        try {
          const q = gl.project([s.lon, s.lat]);
          const lw = measureLabel(text.t1, text.bold, ts) + measureLabel(text.t2, false, ts) +
            2 * pad[1] + 2;
          const lh = ts + 2 * pad[0] + 2;
          vo = nbLabelAnchors(q, lw, lh, reach + NEIGHBOUR_MAP_LABEL_GAP, pad, ts, vw, vh);
        } catch (e) {
          vo = NB_DEFAULT_VO;
        }
      }
      const voKey = lab ? vo.filter((x, k) => k % 2 === 0).join(".") : "";
      feats.push({
        type: "Feature",
        id: i,
        geometry: { type: "Point", coordinates: [s.lon, s.lat] },
        properties: {
          o: i,
          f: !!s.isFocus,
          r: s.size / 2,
          lab: lab,
          t1: text.t1,
          c1: text.c1,
          bold: text.bold,
          t2: text.t2,
          c2: text.c2,
          ts: ts,
          pill: pill,
          b: b,
          d: barbOn ? barb.d : 0,
          vo: vo,
          bs: (2 * reach) / 10,
        },
      });
      keys.push([i, lab, text.t1, text.c1, text.bold ? 1 : 0, text.t2, text.c2, ts, pill, b,
        barbOn ? barb.d : 0, voKey, reach].join("\u0002"));
      setStates(NB_ST, stStates, i, {
        ring: ring || null,
        rain: rain,
        off: !!readings && value === null,
        hot: !!hot && key === hot,
        peek: on,
        tint: tint,
        hit: !!marked && marked.has(key),
        barbed: barbOn,
      });
    });
    const nextSig = keys.join("\u0001");
    if (nextSig !== dataSig) {
      dataSig = nextSig;
      const src = gl.getSource(NB_ST);
      if (src) src.setData({ type: "FeatureCollection", features: feats });
    }
    cands.forEach((c, i) => {
      const prev = candStates[i] || {};
      setStates(NB_CAND, candStates, i, {
        hit: !!marked && marked.has(c.key),
        hover: !!prev.hover,
      });
    });
    if (readings) {
      chip.textContent = mapTimeLabel(hoverAt);
      chip.className = "wx-nb-map-time on";
    } else {
      chip.className = "wx-nb-map-time";
    }
  };

  const loadSets = (all, here) => {
    cur = all.map((p) => ({
      key: neighbourKey(p.name),
      name: p.name,
      display: mapStationName(p.name),
      meta: p.meta,
      dist: p.dist,
      isFocus: !!p.isFocus,
      quiet: !!p.quiet,
      lon: p.at.lon,
      lat: p.at.lat,
      size: p.size,
      ext: !inCurrentFc(p.name),
    }));
    const taken = new Set(cur.map((s) => s.key));
    const localOnly = !!(owner && owner._wxMapLocalOnly);
    cands = [];
    for (const at of localOnly ? [] : mapCandidates()) {
      const key = neighbourKey(at.name);
      if (taken.has(key)) continue;
      cands.push({
        key: key,
        name: at.name,
        lon: at.lon,
        lat: at.lat,
        meta: here ? neighbourMeta(here, at) : placeMeta(at),
        ext: !inCurrentFc(at.name),
      });
    }
    stStates = [];
    candStates = [];
    hovered = null;
    dataSig = null;
    try {
      gl.removeFeatureState({ source: NB_ST });
      gl.removeFeatureState({ source: NB_CAND });
    } catch (e) {
      void e;
    }
    const cSig = cands.map((c) => c.key).join(",");
    if (cSig !== candSig) {
      candSig = cSig;
      const src = gl.getSource(NB_CAND);
      if (src) {
        src.setData({
          type: "FeatureCollection",
          features: cands.map((c, i) => ({
            type: "Feature",
            id: i,
            geometry: { type: "Point", coordinates: [c.lon, c.lat] },
            properties: { x: c.ext },
          })),
        });
      }
    }
    const hub = cur.find((s) => s.isFocus);
    const lines = [];
    if (hub) {
      for (const s of cur) {
        if (!s.dist || s.isFocus) continue;
        lines.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: [[hub.lon, hub.lat], [s.lon, s.lat]] },
          properties: { dt: s.dist },
        });
      }
    }
    const sSig = lines.map((l) => l.geometry.coordinates.join() + l.properties.dt).join(";");
    if (sSig !== spokeSig) {
      spokeSig = sSig;
      const src = gl.getSource(NB_SPOKE);
      if (src) src.setData({ type: "FeatureCollection", features: lines });
    }
    paint();
  };

  const clearAfterDrag = () => setTime(null);

  let paintFrame = 0;

  const setTime = (xval, slot, station, ring) => {
    if (slot && slot !== owner) return;
    if (clearTimer) {
      clearTimeout(clearTimer);
      clearTimer = 0;
    }
    _plotDragEnds.delete(clearAfterDrag);
    if (xval === null || xval === undefined) {
      if (hoverAt === null) return;
      if (_plotDragging) {
        _plotDragEnds.add(clearAfterDrag);
        return;
      }
      clearTimer = setTimeout(() => {
        clearTimer = 0;
        hoverAt = null;
        paint();
      }, HOVER_HOLD_MS);
      return;
    }
    const who = station || null;
    hoverAt = xval;
    hoverStation = who;
    hoverRing = ring || null;
    if (shownAt === xval && shownStation === who && shownRing === hoverRing) return;
    if (paintFrame) return;
    paintFrame = requestAnimationFrame(() => {
      paintFrame = 0;
      paint();
    });
  };

  const syncToolButtons = () => {
    terrainBtn.classList.toggle("on", _nbTerrainOn);
    terrainBtn.setAttribute("aria-pressed", _nbTerrainOn ? "true" : "false");
  };

  const syncCompass = () => {
    const svg = compassBtn.firstChild;
    if (!gl || !svg) return;
    const tilt = Math.max(0.35, Math.cos(((gl.getPitch() || 0) * Math.PI) / 180));
    svg.style.transform = `scale(1, ${tilt.toFixed(3)}) rotate(${-gl.getBearing()}deg)`;
  };

  const syncRotate = () => {
    if (!gl) return;
    try {
      if (_nbTerrainOn) {
        gl.dragRotate.enable();
        gl.touchZoomRotate.enableRotation();
        gl.touchPitch.enable();
      } else {
        gl.dragRotate.disable();
        gl.touchZoomRotate.disableRotation();
        gl.touchPitch.disable();
      }
    } catch (e) {
      void e;
    }
  };

  const applyTerrain = (map, ms) => {
    if (!map) return;
    const tilt = ms >= 0;
    syncRotate();
    try {
      if (_nbTerrainOn) {
        if (!map.getTerrain()) {
          map.setTerrain({ source: NB_TERRAIN_SOURCE, exaggeration: NB_TERRAIN_EXAGGERATION });
        }
        if (tilt && map.getPitch() < NB_TERRAIN_PITCH - 1) {
          map.easeTo({ pitch: NB_TERRAIN_PITCH, duration: ms });
        }
      } else {
        const flat = () => {
          try {
            if (_nbTerrainOn || !map.getTerrain()) return;
            if (map.getPitch() > 0.5) {
              map.once("moveend", flat);
              return;
            }
            map.setTerrain(null);
          } catch (e) {
            void e;
          }
        };
        const tilted = map.getPitch() > 0.5 || Math.abs(map.getBearing()) > 0.5;
        if (tilt && tilted) {
          map.easeTo({ pitch: 0, bearing: 0, duration: ms });
          map.once("moveend", flat);
        } else if (tilted && map.isMoving()) {
          map.once("moveend", flat);
        } else {
          flat();
        }
      }
    } catch (e) {
      console.warn("terrain failed", e);
    }
  };

  syncToolButtons();
  terrainBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    _nbTerrainOn = !_nbTerrainOn;
    applyTerrain(liveMap(), NB_TERRAIN_EASE_MS);
    syncToolButtons();
  });
  compassBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const map = liveMap();
    if (map) map.easeTo({ bearing: 0, duration: MAP_EASE_MS });
  });

  const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

  const fovOf = () => {
    try {
      return gl && typeof gl.getVerticalFieldOfView === "function" ? gl.getVerticalFieldOfView() : 36.87;
    } catch (e) {
      return 36.87;
    }
  };

  const viewFor = (pts, w, h, pad, tilted) =>
    tilted
      ? pitchedMapView(pts, w, h, pad, NB_TERRAIN_PITCH, fovOf())
      : neighbourMapView(pts, w, h, pad);

  const nearView = (map, v) => {
    try {
      const z = map.getZoom();
      if (Math.abs(z - v.zoom) > 0.15) return false;
      const c = map.getCenter();
      const s = 512 * Math.pow(2, z);
      const dx = ((c.lng - v.center.lon) / 360) * s;
      const dy = ((mercY(c.lat) - mercY(v.center.lat)) / (2 * Math.PI)) * s;
      return Math.hypot(dx, dy) < 12;
    } catch (e) {
      return false;
    }
  };

  const aimBusy = () => {
    if (!aimUntil || performance.now() > aimUntil) return false;
    const map = liveMap();
    return !!map && map.isMoving();
  };

  const settleAim = () => {
    aimUntil = 0;
    const v = aimView;
    aimView = null;
    const map = liveMap();
    if (!v || !map || nearView(map, v)) return;
    try {
      map.easeTo({ center: [v.center.lon, v.center.lat], zoom: v.zoom, duration: MAP_EASE_MS });
    } catch (e) {
      void e;
    }
  };

  const keptView = (points, w, h) => {
    const map = liveMap();
    if (!drawn || !map || drawnSize !== w + "x" + h || drawnFc !== state.fc) return null;
    try {
      const b = map.getBounds();
      const inside = points.every((p) => b.contains([p.at.lon, p.at.lat]));
      if (!inside) return null;
      const c = map.getCenter();
      return { center: { lon: c.lng, lat: c.lat }, zoom: map.getZoom() };
    } catch (e) {
      return null;
    }
  };

  const markRow = (slot, on) => {
    const row = slot && slot.parentNode;
    if (!row || !row.classList || !row.classList.contains("wx-nb-stack")) return;
    row.classList.toggle("has-map", on);
    if (on) node.style.top = isMobile() ? "" : stickyOffset() + PANEL_MARGIN + "px";
    const rail = on ? (folded() ? "c" : String(size().w)) : "";
    if (row._wxRail === rail) return;
    const first = row._wxRail === undefined && !on;
    row._wxRail = rail;
    if (first) return;
    fitRailPlots(row);
    requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
  };

  const park = () => {
    const box = mapHolder();
    if (node.parentNode !== box) box.appendChild(node);
  };

  const reserve = (slot) => {
    if (!slot || !slot.isConnected || node.parentNode !== slot || isMobile()) return false;
    const w = Math.round(node.offsetWidth || 0) || (folded() ? 0 : size().w + 2);
    if (!(w > 0)) return false;
    slot.style.width = w + "px";
    slot._wxReserved = true;
    return true;
  };

  const unreserve = (slot) => {
    if (!slot || !slot._wxReserved) return;
    slot._wxReserved = false;
    slot.style.width = "";
    markRow(slot, false);
  };

  const hide = () => {
    park();
    markRow(owner, false);
    owner = null;
    hoverAt = null;
    shownAt = null;
    parked = true;
    if (clearTimer) {
      clearTimeout(clearTimer);
      clearTimer = 0;
    }
    chip.className = "wx-nb-map-time";
    leaveHover();
  };

  const showTip = (x, y, name, meta) => {
    tip.innerHTML = "";
    const head = el("div", "n");
    head.appendChild(document.createTextNode(name));
    if (meta) head.appendChild(document.createTextNode(` (${meta})`));
    tip.appendChild(head);
    tip.className = "wx-nb-map-tip on";
    const w = plot.clientWidth || size().w;
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    const tx = Math.max(4, Math.min(w - tw - 4, x - tw / 2));
    const above = y - th - 10;
    const ty = above >= 4 ? above : y + 10;
    tip.style.transform = `translate(${Math.round(tx)}px,${Math.round(ty)}px)`;
  };

  const hideTip = () => {
    tip.className = "wx-nb-map-tip";
  };

  const pickAt = (point) => {
    const map = liveMap();
    if (!map) return null;
    let hits;
    try {
      hits = map.queryRenderedFeatures(
        [
          [point.x - NB_HIT_PAD, point.y - NB_HIT_PAD],
          [point.x + NB_HIT_PAD, point.y + NB_HIT_PAD],
        ],
        { layers: NB_HIT_LAYERS }
      );
    } catch (e) {
      return null;
    }
    if (!hits || !hits.length) return null;
    const best =
      hits.find((f) => f.layer.id === "nb-star") ||
      hits.find((f) => f.layer.id === "nb-dot") ||
      hits[0];
    const i = typeof best.id === "number" ? best.id : -1;
    if (best.layer.id === "nb-cand") {
      const c = cands[i];
      return c ? { kind: "cand", i: i, item: c } : null;
    }
    const s = cur && cur[i];
    return s ? { kind: "st", i: i, item: s } : null;
  };

  const sameHit = (a, b) => !!a && !!b && a.kind === b.kind && a.i === b.i;

  const leaveHover = () => {
    const was = hovered;
    hovered = null;
    hideTip();
    if (gl && gl.getCanvas()) gl.getCanvas().style.cursor = "";
    if (!was) return;
    cancelPrefetch();
    if (was.kind === "cand" && candStates[was.i]) {
      setStates(NB_CAND, candStates, was.i, Object.assign({}, candStates[was.i], { hover: false }));
    }
  };

  const enterHover = (hit) => {
    leaveHover();
    hovered = hit;
    const item = hit.item;
    const open = !item.ext && !item.isFocus;
    gl.getCanvas().style.cursor = open ? "pointer" : "";
    if (hit.kind === "cand") {
      setStates(NB_CAND, candStates, hit.i, Object.assign({}, candStates[hit.i] || {}, { hover: true }));
    }
    const tipOn = hit.kind === "cand" || (item.quiet && !item.isFocus);
    if (tipOn) {
      const q = gl.project([item.lon, item.lat]);
      const name = hit.kind === "cand" ? mapStationName(item.name) : item.display;
      showTip(q.x, q.y, name, item.meta);
    }
    if (open) {
      warmStationTiles(item.name);
      if (acts && typeof acts.warm === "function") acts.warm(item.name);
    }
  };

  const wireMap = (map) => {
    map.on("mousemove", (e) => {
      if (map.isMoving()) return;
      const hit = pickAt(e.point);
      if (sameHit(hit, hovered)) return;
      if (hit) enterHover(hit);
      else leaveHover();
    });
    map.on("mouseout", leaveHover);
    map.on("movestart", () => {
      hideTip();
      pauseMapTiles(true);
    });
    map.on("moveend", () => {
      if (!map.isMoving()) pauseMapTiles(false);
    });
    map.on("click", (e) => {
      const hit = pickAt(e.point);
      if (!hit) return;
      const item = hit.item;
      if (item.ext || item.isFocus) return;
      hideTip();
      if (acts && typeof acts.open === "function") acts.open(item.name);
    });
    map.on("dblclick", (e) => {
      if (e && e.originalEvent) e.originalEvent.preventDefault();
      if (!home) return;
      map.easeTo({
        center: [home.center.lon, home.center.lat],
        zoom: home.zoom,
        bearing: 0,
        pitch: _nbTerrainOn ? NB_TERRAIN_PITCH : 0,
        duration: MAP_EASE_MS,
      });
    });
    map.on("move", () => {
      const c = map.getCenter();
      const z = map.getZoom();
      paintScale(c.lat, z);
      const want = zoomMode() && !!home && z >= home.zoom + MAP_ZOOM_LABEL_STEP;
      if (want !== zoomOn) {
        zoomOn = want;
        paint();
      }
    });
    map.on("moveend", () => {
      if (!map.isMoving()) paint();
    });
    map.on("rotate", syncCompass);
    map.on("pitch", syncCompass);
    map.on("error", (e) => {
      const err = e && e.error;
      const name = err && (err.name || (err.constructor && err.constructor.name));
      if (name === "AJAXError" || (err && typeof err.status === "number")) return;
      console.warn("neighbour map", err || e);
    });
    map.on("styleimagemissing", (e) => {
      try {
        if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
      } catch (err) {
        void err;
      }
    });
  };

  const create = (view, w, h) => {
    if (gl || creating) return;
    creating = true;
    fonts = nbFontStacks();
    Promise.all([loadMapLibre(), nbFontsReady(fonts.first)])
      .then(([lib]) => {
        creating = false;
        if (gl) return;
        colors = readColors();
        plot.style.width = w + "px";
        plot.style.height = h + "px";
        gl = new lib.Map({
          container: plot,
          style: nbMapStyle(colors, fonts),
          center: [view.center.lon, view.center.lat],
          zoom: view.zoom,
          pitch: _nbTerrainOn ? NB_TERRAIN_PITCH : 0,
          bearing: 0,
          maxPitch: NB_PITCH_MAX,
          attributionControl: { compact: true },
          fadeDuration: 0,
          doubleClickZoom: false,
          renderWorldCopies: false,
          trackResize: false,
          pitchWithRotate: true,
          localIdeographFontFamily: false,
          pixelRatio: NB_MAP_PIXEL_RATIO,
          maxTileCacheSize: NB_MAP_TILE_CACHE,
        });
        syncRotate();
        wireMap(gl);
        collapseMapAttribution(plot);
        gl.on("load", () => {
          glReady = true;
          addStaticImages();
          if (_nbTerrainOn) applyTerrain(gl, -1);
          syncCompass();
          const c = gl.getCenter();
          paintScale(c.lat, gl.getZoom());
          reveal();
          const p = pending;
          pending = null;
          if (p) {
            sig = null;
            drawn = true;
            show(p[0], p[1], p[2], p[3], p[4], p[5]);
          }
        });
      })
      .catch((e) => {
        creating = false;
        console.warn("neighbour map failed", e);
        reveal();
      });
  };

  const show = (focus, names, source, slot, actions, quiet) => {
    if (
      slot && owner && slot !== owner && owner.isConnected &&
      inHeldPane(owner) && !inShownPane(slot)
    ) {
      return;
    }
    if (actions) acts = actions;
    if (owner && owner !== slot && !(slot && reserve(owner))) markRow(owner, false);
    if (slot && node.parentNode !== slot) slot.appendChild(node);
    const want = (slot && slot._wxMapTool) || null;
    if (tool !== want) {
      if (tool && tool.parentNode === node) node.removeChild(tool);
      tool = want;
      if (tool) node.appendChild(tool);
    }
    if (slot && slot._wxReserved) {
      slot._wxReserved = false;
      slot.style.width = "";
    }
    const switched = owner !== (slot || null) || valuesAt !== (source || null);
    if (owner !== (slot || null)) {
      marked = null;
      peekKey = null;
      peekColor = null;
      zoomOn = false;
      const map = liveMap();
      if (owner && map && drawn && drawnFc === state.fc && shownSet) {
        try {
          const c = map.getCenter();
          owner._wxMapView = {
            fc: drawnFc,
            set: shownSet,
            center: { lon: c.lng, lat: c.lat },
            zoom: map.getZoom(),
          };
        } catch (e) {
          void e;
        }
      }
    }
    owner = slot || null;
    syncChrome();
    valuesAt = source || null;
    if (!node.isConnected) {
      last = { focus: focus, names: names, quiet: !!quiet };
      stale = true;
      return;
    }
    const here = focus ? stationCoord(focus) : null;
    if (!names || !names.length) {
      hide();
      return;
    }
    const items = [];
    names.forEach((name) => {
      const at = stationCoord(name);
      if (!at) return;
      items.push({
        name: name,
        at: at,
        meta: here ? (quiet ? neighbourMeta(here, at) : null) : placeMeta(at),
        dist: here && !quiet ? lineMeta(here, at) : null,
      });
    });
    if (!items.length) {
      hide();
      return;
    }

    last = { focus: focus, names: names, quiet: !!quiet };
    node.classList.add("show");
    if (slot && slot._wxMapFlat) goFlat();
    const { w, h } = size();
    const resized = drawnSize !== w + "x" + h;
    plot.style.width = w + "px";
    plot.style.height = h + "px";
    markRow(slot, true);
    const next = [here ? focus : "", w, h, quiet ? "q" : ""]
      .concat(items.map((it) => it.name))
      .join("\u0001");
    hideTip();
    const wasParked = parked || stale;
    parked = false;
    stale = false;
    const map = liveMap();
    if (map) fitCanvas();
    if (map && drawn && next === sig) {
      keepNext = false;
      if (forceFit) {
        forceFit = false;
        if (home) {
          try {
            map.easeTo({
              center: [home.center.lon, home.center.lat],
              zoom: home.zoom,
              duration: MAP_EASE_MS,
            });
          } catch (e) {
            void e;
          }
        }
      }
      if (switched || wasParked) {
        hoverAt = null;
        shownAt = null;
        paint();
      }
      return;
    }
    sig = next;

    const all = (here
      ? [{
          at: here,
          name: focus,
          meta: focusMeta(here),
          size: NEIGHBOUR_MAP_STAR_PX,
          isFocus: true,
        }]
      : []
    ).concat(items.map((it) => ({
      at: it.at,
      name: it.name,
      meta: it.meta,
      dist: it.dist,
      size: NEIGHBOUR_MAP_STATION_PX,
      quiet: !!quiet,
    })));

    const fit = viewFor(all.map((p) => p.at), w, h, slot ? slot._wxMapFitPad : null, _nbTerrainOn);
    home = fit;
    if (slot && !here) slot._wxWideHome = { fc: state.fc, w: w, h: h, view: fit };
    const fresh = forceFit;
    forceFit = false;
    const keepNow = keepNext && !fresh;
    keepNext = false;
    const wide = !here && !!quiet;
    const wideHold = switched && wide && shownWide;
    shownWide = wide;
    const setKey = [here ? focus : "", quiet ? "q" : ""]
      .concat(items.map((it) => it.name))
      .join("\u0001");
    const saved = slot && slot._wxMapView;
    const recall =
      !fresh && !keepNow && !wideHold && saved && saved.fc === state.fc && saved.set === setKey
        ? { center: saved.center, zoom: saved.zoom }
        : null;
    if (slot) slot._wxMapView = null;
    shownSet = setKey;
    const focusKey = here ? neighbourKey(focus) : "";
    const sameFocus = shownFocus === focusKey;
    shownFocus = focusKey;
    const holdPts = wideHold
      ? []
      : (keepNow || !switched) && slot && slot._wxMapHold
        ? (here ? all.slice(0, 1) : [])
        : sameFocus && !switched ? all : null;
    const held = (fresh && !wideHold) || recall || !holdPts ? null : keptView(holdPts, w, h);
    const view = recall || held || fit;
    const fcMoved = drawn && drawnFc !== state.fc;

    if (!map) {
      pending = [focus, names, source, slot, actions, quiet];
      sig = null;
      if (!gl) {
        node.classList.add("wx-nb-map-wait");
        create(view, w, h);
      }
      return;
    }

    const fadeRun = fcMoved ? fadeHide(map) : null;
    drawnSize = w + "x" + h;
    drawnFc = state.fc;
    drawn = true;
    if (switched || wasParked) {
      hoverAt = null;
      shownAt = null;
    }
    loadSets(all, here);

    const level = flatPose(map);
    if (resized) {
      fitCanvas();
      try {
        map.jumpTo(Object.assign({ center: [view.center.lon, view.center.lat], zoom: view.zoom }, level));
      } catch (e) {
        void e;
      }
      applyTerrain(map, -1);
      return;
    }
    if (!switched && aimBusy()) {
      aimView = held ? null : view;
      return;
    }
    if ((held || nearView(map, view)) && !level) {
      if (fadeRun) fadeRun();
      return;
    }
    const dest = held
      ? Object.assign({ duration: NB_TERRAIN_EASE_MS }, level)
      : Object.assign({
          center: [view.center.lon, view.center.lat],
          zoom: view.zoom,
          duration: fcMoved || level ? MAP_FC_EASE_MS : MAP_EASE_MS,
        }, level || {});
    try {
      map.easeTo(dest);
    } catch (e) {
      void e;
    }
    if (level) applyTerrain(map, -1);
  };

  const flatPose = (map) => {
    if (_nbTerrainOn) return null;
    try {
      const off = map.getPitch() > 0.5 || Math.abs(map.getBearing()) > 0.5;
      return off ? { pitch: 0, bearing: 0 } : null;
    } catch (e) {
      return null;
    }
  };

  const goFlat = () => {
    if (!_nbTerrainOn) return false;
    _nbTerrainOn = false;
    syncToolButtons();
    syncRotate();
    return true;
  };

  const aimFor = (station) => {
    const { w, h } = size();
    const pad = owner ? owner._wxMapFitPad : null;
    if (station) {
      const at = stationCoord(station);
      if (!at) return null;
      const points = [at];
      const ranked = (_nbGroups && _nbGroups.get(neighbourKey(station))) || [];
      for (const other of ranked) {
        if (neighbourKey(other) === neighbourKey(station)) continue;
        const p = stationCoord(other);
        if (p) points.push(p);
      }
      return points.length > 1 ? viewFor(points, w, h, pad, _nbTerrainOn) : null;
    }
    const wideHome = owner && owner._wxWideHome;
    if (wideHome && wideHome.fc === state.fc && wideHome.w === w && wideHome.h === h) {
      return wideHome.view;
    }
    const pts = mapCandidates();
    return pts.length ? viewFor(pts, w, h, pad, _nbTerrainOn) : null;
  };

  const aimNow = (station) => {
    if (!station) goFlat();
    const map = drawn && node.isConnected ? liveMap() : null;
    if (!map) return;
    const level = flatPose(map);
    const to = aimFor(station || null);
    if (!to || (nearView(map, to) && !level)) {
      if (level) applyTerrain(map, NB_TERRAIN_EASE_MS);
      return;
    }
    hideTip();
    try {
      map.easeTo(Object.assign({
        center: [to.center.lon, to.center.lat],
        zoom: to.zoom,
        duration: MAP_FC_EASE_MS,
      }, level || {}));
      if (level) applyTerrain(map, -1);
      aimUntil = performance.now() + MAP_FC_EASE_MS + 400;
      aimView = null;
      map.once("moveend", settleAim);
    } catch (e) {
      aimUntil = 0;
    }
  };

  return {
    node: node,
    show: show,
    aim: aimNow,
    flatten: () => {
      if (!goFlat()) return;
      const map = drawn ? liveMap() : null;
      if (map) applyTerrain(map, NB_TERRAIN_EASE_MS);
    },
    hide: (slot) => {
      if (slot && slot !== owner) {
        unreserve(slot);
        return;
      }
      hide();
    },
    park: () => {
      park();
      owner = null;
      hoverAt = null;
      shownAt = null;
      parked = true;
      if (clearTimer) {
        clearTimeout(clearTimer);
        clearTimer = 0;
      }
      chip.className = "wx-nb-map-time";
      leaveHover();
    },
    time: setTime,
    gridSize: () =>
      mapRailSize() ||
      (expanded
        ? { w: NEIGHBOUR_MAP_WIDTH_EXPANDED, h: NEIGHBOUR_MAP_HEIGHT_EXPANDED }
        : { w: NEIGHBOUR_MAP_WIDTH, h: NEIGHBOUR_MAP_HEIGHT }),
    warmable: () => !isMobile() || !collapsed,
    fit: () => {
      forceFit = true;
      keepNext = false;
    },
    keep: () => {
      keepNext = true;
      forceFit = false;
    },
    railWidth: () => {
      const rail = mapRailSize();
      if (rail) return rail.w + 2;
      return collapsed ? 0 : (expanded ? NEIGHBOUR_MAP_WIDTH_EXPANDED : NEIGHBOUR_MAP_WIDTH) + 2;
    },
    peek: (slot, name, color) => {
      if (slot && slot !== owner) return;
      const key = name ? neighbourKey(name) : null;
      const tint = key && color ? color : null;
      if (key === peekKey && tint === peekColor) return;
      peekKey = key;
      peekColor = tint;
      paint();
    },
    mark: (slot, keys) => {
      if (slot && slot !== owner) return;
      marked = keys && keys.size ? keys : null;
      paint();
    },
    refresh: (slot) => {
      if (slot && slot !== owner) return;
      if (hoverAt === null) return;
      paint();
    },
    collapse: (on) => setCollapsed(!!on),
    reset: () => {
      if (collapsed) refitOnOpen = true;
    },
  };
}

function buildOverlayFigure(fig, cells, rowPx, selected, link, ranges, rank, focus) {
  if (!selected || !selected.size) return null;

  const focusKey = focus ? neighbourKey(focus) : "";
  const isFocus = (cell) =>
    !!focusKey && neighbourKey(cell.station) === focusKey;

  const use = cells.filter(
    (cell) => selected.has(cell.station) || isFocus(cell)
  );
  if (!use.length) return null;

  const seat =
    rank && rank.size
      ? (cell) => {
          const at = rank.get(cell.station);
          return at === undefined ? Infinity : at;
        }
      : null;
  const lead = (cell) => (isFocus(cell) ? 0 : 1);
  use.sort(
    (a, b) =>
      lead(a) - lead(b) ||
      (seat ? seat(a) - seat(b) : 0) ||
      a.x0 - b.x0 ||
      b.y0 - a.y0
  );
  const hasFocus = isFocus(use[0]);

  const layout = cloneLayout(fig.layout);
  const host = use[0];
  const ax = layout[host.xkey];
  const ay = layout[host.ykey];
  if (!ax || !ay) return null;

  const hostX = host.id;
  const hostY = host.ykey === "yaxis" ? "y" : "y" + host.ykey.slice(5);

  for (const key of Object.keys(layout)) {
    if (!/^xaxis\d*$/.test(key) || key === host.xkey) continue;
    const other = layout[key];
    const idx = key === "xaxis" ? "" : key.slice(5);
    const anchor =
      other && typeof other.anchor === "string" && /^y\d*$/.test(other.anchor)
        ? other.anchor
        : "y" + idx;
    const ykey = "yaxis" + anchor.slice(1);
    if (ykey !== host.ykey) delete layout[ykey];
    delete layout[key];
  }

  const spread = !!(link && link.align && link.align[1] > link.align[0]);
  delete ax.matches;
  ax.visible = true;
  ax.domain = spread ? link.align.slice() : [0, 1];
  ay.visible = true;
  ay.domain = [0, 1];
  ay.showticklabels = true;
  restoreGridMargin(layout);

  let range = link && link.range ? link.range.slice() : null;
  if (!range && ranges) {
    for (const cell of use) {
      const hit = ranges.get(cell.station);
      if (hit) {
        range = [hit[0], hit[1]];
        break;
      }
    }
  }
  if (range) {
    ax.range = range;
    ax.autorange = false;
  }

  const placed = new Map();
  const slot = new Map();
  use.forEach((cell, i) => {
    placed.set(cell.id, {
      cell: cell,
      col: 0,
      x0: ax.domain[0],
      x1: ax.domain[1],
      y0: 0,
      y1: 1,
    });
    slot.set(cell.id, i);
  });

  const built = [];
  const named = new Set();
  for (const tr of fig.data || []) {
    const id = tr.xaxis || "x";
    if (!slot.has(id) || isAlertTrace(tr)) continue;
    const i = slot.get(id);
    const station = use[i].station;
    const front = hasFocus && i === 0;
    const color = front
      ? OVERLAY_FOCUS_COLOR
      : overlayColor(hasFocus ? i - 1 : i);
    const out = Object.assign({}, tr);
    out.xaxis = hostX;
    out.yaxis = hostY;
    out.visible = true;
    out.name = station;
    out.legendgroup = station;
    out.showlegend = !named.has(i);
    named.add(i);
    out.legendrank = i;
    out.opacity = front
      ? 1
      : hasFocus
        ? NEIGHBOUR_MUTED_OPACITY
        : NEIGHBOUR_LINE_OPACITY;
    if (tr.hovertemplate) out.hovertemplate = overlayHoverTemplate(tr.hovertemplate);
    out.line = Object.assign({}, tr.line, {
      color: color,
      width: front ? OVERLAY_FOCUS_WIDTH : NEIGHBOUR_LINE_WIDTH,
      dash: "solid",
    });
    if (tr.marker) out.marker = Object.assign({}, tr.marker, { color: color });
    delete out.fill;
    delete out.fillcolor;
    built.push({ rank: i, trace: out });
  }
  if (!built.length) return null;

  built.sort((a, b) => b.rank - a.rank);
  const data = built.map((b) => b.trace);

  const known = new Set(cells.map((cell) => cell.station));
  if (Array.isArray(layout.annotations)) {
    layout.annotations = layout.annotations.filter((a) => {
      if (!a || typeof a.text !== "string") return true;
      return !known.has(a._wxStation || a.text.replace(/<[^>]*>/g, "").trim());
    });
  }

  layout.shapes = [];
  applyDetailHoverStyle(layout);
  layout.showlegend = true;
  layout.legend = {
    orientation: "h",
    x: 0,
    xanchor: "left",
    y: 1,
    yanchor: "bottom",
    bgcolor: "rgba(255,255,255,0)",
    font: { size: 11, color: "#474543" },
    traceorder: "normal",
    tracegroupgap: 3,
    entrywidth: 1 / NEIGHBOUR_LEGEND_COLS,
    entrywidthmode: "fraction",
  };

  const legendRows = Math.max(
    1,
    Math.ceil(use.length / NEIGHBOUR_LEGEND_COLS)
  );
  const legendPx =
    NEIGHBOUR_LEGEND_MARGIN + (legendRows - 1) * NEIGHBOUR_LEGEND_ROW_PX;

  layout.margin = Object.assign({}, layout.margin, {
    t: Math.max(((layout.margin || {}).t) || 0, legendPx),
  });

  const yBase = link && link.yRange ? link.yRange : null;
  const yRange = stackYRange(fig, placed, yBase, spanMs(range));
  const detailYRange = yBase
    ? stackYRange(fig, placed, yBase, spanMs(range), gridColumnName(fig))
    : null;
  if (yRange) {
    ay.range = yRange.slice();
    ay.autorange = false;
  }

  delete layout.width;
  layout.autosize = true;
  layout.height = Math.round(
    rowPx * NEIGHBOUR_OVERLAY_ROWS +
      GRID_PAD_PX +
      (legendRows - 1) * NEIGHBOUR_LEGEND_ROW_PX
  );

  return {
    data: data,
    layout: layout,
    yRange: yRange,
    detailYRange: detailYRange,
    ids: new Set(placed.keys()),
  };
}

const _gridViewPick = new Map();

function rememberedGridView(suffix, list) {
  if (!suffix) return null;
  const pick = _gridViewPick.get(suffix);
  if (!pick || pick.fc !== state.fc) return null;
  return list.some((v) => v.key === pick.key) ? pick.key : null;
}

function rememberGridView(suffix, key) {
  if (!suffix) return;
  _gridViewPick.set(suffix, { fc: state.fc, key: key });
}

function stationGrid(c, views, opts) {
  const list = (views && views.length ? views : [{ key: "station_grid" }])
    .filter((v) => c && c[v.key]);
  if (!list.length) return el("div");
  const startView = rememberedGridView(opts && opts.suffix, list) || list[0].key;

  let fig = c[list[0].key];
  const scale = heightScale();
  const baseHeight = (fig.layout && fig.layout.height) || 400;
  const h = Math.round(
    Math.max(baseHeight - GRID_PAD_PX, 0) * scale +
      Math.min(baseHeight, GRID_PAD_PX)
  );
  const wrap = el("div", "station-grid");

  const known = new Set();
  for (const v of list) {
    for (const name of gridStationNames(c[v.key])) known.add(name);
  }
  wrap._wxStations = Array.from(known);
  wrap._wxAxisStations = new Map();

  let cells = [];
  let fills = null;
  let rowPx = 0;
  let gridCol = null;
  let baseSlots = null;
  let pendingRanges = null;
  let viewKey = null;
  let cumFrom = null;
  let cumData = null;

  const canCumulate = !!(opts && opts.cumulative);

  const useFigure = (key) => {
    fig = c[key];
    bareGridTicks(fig);
    viewKey = key;
    applyDetailHoverStyle(fig && fig.layout);
    captureStationAnnotations(fig, wrap._wxStations);
    wrap._wxAxisStations.clear();
    for (const [id, name] of gridAxisStations(fig)) {
      wrap._wxAxisStations.set(id, name);
    }
    cells = gridCells(fig);
    fills = gridZoneFills(fig, cells);
    rowPx = gridRowPx(fig, cells) * scale;
    gridCol = gridColumnName(fig);
    if (fig && Array.isArray(fig.data)) {
      fig.data = fig.data.map((tr) => unifiedBandTrace(tr, fig.layout));
    }
    if (!baseSlots) {
      baseSlots = new Map();
      for (const cell of cells) {
        baseSlots.set(cell.station, [cell.x0, cell.x1, cell.y0, cell.y1]);
      }
      return;
    }
    for (const cell of cells) {
      const slot = baseSlots.get(cell.station);
      if (!slot) continue;
      cell.x0 = slot[0];
      cell.x1 = slot[1];
      cell.y0 = slot[2];
      cell.y1 = slot[3];
    }
  };
  useFigure(list[0].key);
  if (startView !== list[0].key) useFigure(startView);

  const suffix = (opts && opts.suffix) || null;
  const foreign = new Map();
  let aug = null;
  let refreshQueued = false;

  const baseSrc = () => ({ key: "", base: fig, fig: fig, cells: cells, fills: fills });

  const queueRefresh = () => {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(() => {
      refreshQueued = false;
      if (selected && selected.size) apply();
    });
  };

  const foreignPart = (name) => {
    const k = viewKey + "|" + neighbourKey(name);
    if (foreign.has(k)) return foreign.get(k);
    const entry = { part: null, done: false, job: null };
    let finish = null;
    entry.job = new Promise((resolve) => {
      finish = resolve;
    });
    foreign.set(k, entry);
    const at = stationCoord(name);
    if (!at || !at.fc || !suffix) {
      entry.done = true;
      finish();
      return entry;
    }
    const vk = viewKey;
    const fc = state.fc;
    const hours = state.hours;
    const settle = () => {
      if (entry.done) return;
      entry.done = true;
      finish();
      queueRefresh();
    };
    setTimeout(settle, FOREIGN_WAIT_MS);
    Promise.resolve(loadCharts(at.fc, hours, suffix))
      .then((cc) => {
        if (state.fc !== fc || state.hours !== hours) return;
        entry.part = stationGridPart(cc && cc[vk], name);
        if (entry.done) {
          if (entry.part) queueRefresh();
          return;
        }
        settle();
      })
      .catch(() => {})
      .then(settle);
    return entry;
  };

  const foreignJobs = () => {
    const out = [];
    if (!selected || !selected.size) return out;
    const have = new Set(cells.map((cl) => neighbourKey(cl.station)));
    for (const name of selected) {
      if (have.has(neighbourKey(name))) continue;
      const entry = foreignPart(name);
      if (!entry.done) out.push(entry.job);
    }
    return out;
  };

  const foreignPending = () => foreignJobs().length > 0;

  const augmentWith = (parts, key) => {
    const layout = Object.assign({}, fig.layout);
    const data = (fig.data || []).slice();
    const shapes = ((fig.layout && fig.layout.shapes) || []).slice();
    const anns = ((fig.layout && fig.layout.annotations) || []).slice();
    const lead = cells.find((cl) => cl.matches);
    const matchX = lead ? lead.matches : null;
    const extra = [];
    parts.forEach((p, i) => {
      const n = FOREIGN_AXIS_BASE + i;
      const xid = "x" + n;
      const yid = "y" + n;
      const xa = deepClone(p.xaxis);
      xa.anchor = yid;
      if (matchX) xa.matches = matchX;
      else delete xa.matches;
      const ya = deepClone(p.yaxis);
      ya.anchor = xid;
      delete ya.matches;
      layout["xaxis" + n] = xa;
      layout["yaxis" + n] = ya;
      for (const tr of p.traces) data.push(Object.assign({}, tr, { xaxis: xid, yaxis: yid }));
      for (const sh of p.shapes) {
        const copy = deepClone(sh);
        copy.xref = retargetRef(sh.xref, p.xid, xid);
        copy.yref = retargetRef(sh.yref, p.yid, yid);
        shapes.push(copy);
      }
      if (p.annotation) {
        const a = deepClone(p.annotation);
        const title = mapStationName(p.name);
        if (String(a.text).replace(/<[^>]*>/g, "").trim() !== title) {
          a.text = String(a.text).replace(/(<[^>]*>)*[^<]+/, (m, tag) => (tag || "") + title);
        }
        a._wxStation = p.name;
        anns.push(a);
      }
      wrap._wxAxisStations.set(xid, p.name);
      const dx = Array.isArray(xa.domain) ? xa.domain : [0, 1];
      const dy = Array.isArray(ya.domain) ? ya.domain : [0, 1];
      extra.push({
        id: xid,
        xkey: "xaxis" + n,
        ykey: "yaxis" + n,
        station: p.name,
        x0: dx[0],
        x1: dx[1],
        y0: dy[0],
        y1: dy[1],
        matches: matchX,
      });
    });
    layout.shapes = shapes;
    layout.annotations = anns;
    return {
      key: key,
      base: fig,
      fig: { data: data, layout: layout },
      cells: cells.concat(extra),
      fills: fills,
    };
  };

  const srcNow = () => {
    if (!selected || !selected.size) return baseSrc();
    const have = new Set(cells.map((cl) => neighbourKey(cl.station)));
    const parts = [];
    for (const name of selected) {
      if (have.has(neighbourKey(name))) continue;
      const entry = foreignPart(name);
      if (entry && entry.part) parts.push(entry.part);
    }
    if (!parts.length) return baseSrc();
    parts.sort((a, b) => a.name.localeCompare(b.name));
    const key = viewKey + "|" + parts.map((p) => p.name).join("\u0001");
    if (aug && aug.key === key && aug.base === fig) return aug;
    aug = augmentWith(parts, key);
    return aug;
  };

  const g = graph(
    startView === list[0].key
      ? fig
      : buildGridFigure(fig, cells, fills, rowPx, null, null, null, null),
    { height: h, noModeBar: true, lite: true }
  );
  const selPd = el("div", "wx-plot wx-plot-sel");
  selPd._wxLite = true;
  selPd.style.width = "100%";
  selPd.style.display = "none";
  g.appendChild(selPd);
  const sigs = new WeakMap();
  const baseView = startView;
  const activePd = () => wrap._wxGridPlot || g._wxPlotDiv;
  const showPd = (pd) => {
    const was = activePd();
    if (was === pd && pd.style.display !== "none") return;
    if (typeof wrap._wxSpikeOff === "function") wrap._wxSpikeOff();
    const base = g._wxPlotDiv;
    base.style.display = pd === base ? "" : "none";
    selPd.style.display = pd === selPd ? "" : "none";
    wrap._wxGridPlot = pd;
    if (pd._wxSpikeAt) {
      wrap._wxSpikeAt = pd._wxSpikeAt;
      wrap._wxSpikeOff = pd._wxSpikeOff;
    }
  };
  const fitSel = () => {
    if (selPd._wxDrawn && selPd.style.display !== "none") fitPlot(selPd);
  };
  if (typeof ResizeObserver === "function") {
    let selTimer = 0;
    new ResizeObserver(() => {
      if (selTimer) clearTimeout(selTimer);
      selTimer = setTimeout(() => {
        selTimer = 0;
        if (!selPd._wxDrawn || selPd.style.display === "none" || g._wxHold) return;
        if (syncSize(selPd)) fitSel();
      }, SEL_RESIZE_SETTLE_MS);
    }).observe(selPd);
  }

  let selected = null;
  let order = null;
  let overlay = false;
  let cumulative = false;
  let autoExpanded = false;
  wrap._wxStacked = false;
  wrap._wxCumulative = false;

  let histInfo = null;
  let histKey = "";
  let histApi = null;
  let histQueued = false;
  const histCache = new Map();

  const historicalNow = () =>
    histInfo && histApi && panelPlot(wrap._wxPanel) ? histInfo : null;

  const histNormals = (name) => {
    const key = neighbourKey(name);
    if (histCache.has(key)) return histCache.get(key);
    const entry = { n: null, done: false, job: null };
    histCache.set(key, entry);
    entry.job = Promise.resolve(histApi.neighbourNormals(name))
      .then((n) => {
        entry.n = n || null;
      })
      .catch(() => {})
      .then(() => {
        entry.done = true;
        if (histQueued) return;
        histQueued = true;
        requestAnimationFrame(() => {
          histQueued = false;
          if (selected && selected.size) apply();
        });
      });
    return entry;
  };

  const histWanted = () => {
    if (!histApi && _detailRef) histApi = _detailRef;
    return !!(
      histApi &&
      gridCol &&
      !overlay &&
      typeof histApi.historicalOn === "function" &&
      histApi.historicalOn()
    );
  };

  const histJobs = () => {
    const out = [];
    if (!selected || !selected.size || !histWanted()) return out;
    for (const name of selected) {
      const entry = histNormals(name);
      if (!entry.done) out.push(entry.job);
    }
    return out;
  };

  const histPending = () => {
    if (!historicalNow() || overlay || !gridCol) return false;
    return histJobs().length > 0;
  };

  const historicalBands = (next, list, hist) => {
    if (!hist || !gridCol || !next || !next.ids) return "";
    const shown = list.filter((cell) => next.ids.has(cell.id));
    const entries = shown.map((cell) => histNormals(cell.station));
    if (entries.some((e) => !e.done)) return "";
    const bands = [];
    const lit = new Set();
    const names = [];
    for (let i = 0; i < shown.length; i++) {
      const cell = shown[i];
      const n = entries[i].n;
      if (!n) continue;
      const yid = "y" + cell.ykey.slice(5);
      const traces = histApi.normalsRangeTraces(
        n, gridCol, hist.startMs, hist.endMs, cell.id, yid
      );
      if (!traces || !traces.length) continue;
      for (const tr of traces) bands.push(tr);
      lit.add(cell.id);
      names.push(cell.station);
    }
    if (!bands.length) return "";
    next.data = bands.concat(
      next.data.map((tr) => {
        if (!tr || !lit.has(tr.xaxis || "x") || isAlertTrace(tr)) return tr;
        if (tr.meta && (tr.meta.band_hover || tr.meta.normals)) return tr;
        const out = Object.assign({}, tr);
        if (out.fill) out.fill = "none";
        if (out.line) out.line = Object.assign({}, out.line, { color: HIST_LINE_COLOR });
        if (out.marker) out.marker = Object.assign({}, out.marker, { color: HIST_LINE_COLOR });
        return out;
      })
    );
    return names.sort().join("\u0001");
  };

  wrap._wxHistorical = (info) => {
    const key = info ? info.startMs + "-" + info.endMs : "";
    if (key === histKey) return;
    histKey = key;
    histInfo = info || null;
    if (!histApi && _detailRef) histApi = _detailRef;
    detailModule()
      .then((m) => {
        histApi = m;
        if (selected && selected.size) apply();
      })
      .catch(() => {});
  };

  const cumulativeSource = (from) => {
    const f = from || srcNow().fig;
    const data = (f && f.data) || [];
    if (cumFrom !== data) {
      cumFrom = data;
      cumData = cumulativeTraces(data);
    }
    return { data: cumData, layout: f.layout };
  };

  const releasePushed = (dpd) => {
    if (!dpd || !wrap._wxYPushed) return;
    wrap._wxYPushed = false;
    try {
      Plotly.relayout(dpd, { "yaxis.autorange": true });
    } catch (e) {
      void e;
    }
  };

  const quietly = (fn) => {
    if (typeof wrap._wxNoAnim === "function") wrap._wxNoAnim(fn);
    else fn();
  };

  const sharedColumn = (dpd) => {
    const dcol = detailColumnName(dpd);
    return !!(gridCol && dcol && dcol.toLowerCase() === gridCol.toLowerCase());
  };

  const linkGeom = (totals) => {
    const pd = selPd._wxDrawn ? selPd : g._wxPlotDiv;
    const dpd = panelPlot(wrap._wxPanel);
    if (!pd || !dpd || !pd._fullLayout || !dpd._fullLayout) return null;
    const gs = pd._fullLayout._size;
    const ds = dpd._fullLayout._size;
    const dxa = dpd._fullLayout.xaxis;
    if (!gs || !ds || !dxa) return null;
    const gr = pd.getBoundingClientRect();
    const dr = dpd.getBoundingClientRect();
    if (!gr.width || !dr.width) return null;
    const lay = fig && fig.layout;
    const gl = !isMobile() && lay && typeof lay._wxMarginL === "number"
      ? lay._wxMarginL
      : gs.l || 0;
    const gw = gr.width - gl - (gs.r || 0);
    const dw = dr.width - (ds.l || 0) - (ds.r || 0);
    if (!(gw > 0) || !(dw > 0)) return null;
    const x0 = (dr.left + ds.l - gr.left - gl) / gw;
    const x1 = (dr.left + ds.l + dw - gr.left - gl) / gw;
    if (!(x1 > x0)) return null;
    const range = Array.isArray(dxa.range) ? dxa.range.slice() : null;
    return {
      align: [Math.max(0, Math.min(1, x0)), Math.max(0, Math.min(1, x1))],
      range: range,
      yRange:
        !totals && sharedColumn(dpd) ? detailFit(dpd, spanMs(range)) : null,
    };
  };

  let fitIds = null;
  let fitFrame = 0;

  const refit = () => {
    fitFrame = 0;
    const pd = activePd();
    const fl = pd && pd._fullLayout;
    if (!fl || !pd.layout || !fitIds || !wrap._wxStacked) return;
    const key = anchorXAxisKey(fl);
    const view = key ? spanMs(axisRange(fl, key)) : null;
    if (!view) return;
    const dpd = panelPlot(wrap._wxPanel);
    const totals = wrap._wxCumulative === true;
    const base =
      dpd && !totals && sharedColumn(dpd) ? detailFit(dpd, view) : null;
    const now = srcNow();
    const src = totals ? cumulativeSource(now.fig) : now.fig;
    const range = stackYRange(src, fitIds, base, view);
    if (!range) return;
    const own = base ? stackYRange(src, fitIds, base, view, gridCol) : null;
    const patch = {};
    let dirty = false;
    for (const k of Object.keys(pd.layout)) {
      if (!/^yaxis\d*$/.test(k)) continue;
      const ya = fl[k];
      if (!ya || ya.visible === false || sameRange(ya.range, range)) continue;
      patch[k + ".autorange"] = false;
      patch[k + ".range"] = range.slice();
      dirty = true;
    }
    try {
      if (dirty) Plotly.relayout(pd, patch);
      if (own && !sameRange(axisRange(dpd._fullLayout, "yaxis"), own)) {
        wrap._wxYPushed = true;
        Plotly.relayout(dpd, {
          "yaxis.autorange": false,
          "yaxis.range": own.slice(),
        });
      }
    } catch (e) {
      void e;
    }
  };

  wrap._wxShareY = (col, base, xrange) => {
    if (!base || !selected || !selected.size) return null;
    if (overlay && canCumulate && cumulative && order) return null;
    if (wrap._wxCumulative) return null;
    if (!gridCol || !col || String(col).toLowerCase() !== gridCol.toLowerCase()) {
      return null;
    }
    const view = spanMs(xrange);
    if (!view) return null;
    const lit = wrap._wxPanel;
    const focus = overlay && lit ? neighbourKey(lit._wxStation || "") : "";
    const now = srcNow();
    const ids = new Set();
    for (const cell of now.cells) {
      if (selected.has(cell.station) || (focus && neighbourKey(cell.station) === focus)) {
        ids.add(cell.id);
      }
    }
    return ids.size ? stackYRange(now.fig, ids, base, view, gridCol) : null;
  };

  let awaitTimer = 0;
  let awaiting = false;
  let veilNext = false;
  let veiled = false;
  let veilTimer = 0;
  const holdSpin = el("div", "wx-grid-holdspin wx-plot-wait");
  holdSpin.setAttribute("role", "status");
  holdSpin.setAttribute("aria-label", "Loading chart");
  holdSpin.appendChild(el("div", "wx-plot-spin"));

  const stackRowFor = (count) => {
    if (isMobile()) return rowPx;
    const width = g.getBoundingClientRect().width || 0;
    const byWidth = width * GRID_STACK_ROW_RATIO;
    const byView =
      ((window.innerHeight || 900) * GRID_STACK_VIEW_SHARE) / Math.max(1, count);
    const want = Math.min(GRID_STACK_ROW_MAX, byWidth, byView) * shortWindowScale(state.hours);
    return Math.round(Math.max(rowPx, want));
  };

  const expectedRows = () => {
    const have = new Set(cells.map((cl) => neighbourKey(cl.station)));
    let n = 0;
    for (const name of selected) {
      const key = neighbourKey(name);
      if (have.has(key)) {
        n++;
        continue;
      }
      const entry = foreign.get(viewKey + "|" + key);
      if (entry && entry.done) {
        if (entry.part) n++;
        continue;
      }
      const at = stationCoord(name);
      if (at && at.fc && suffix) n++;
    }
    return n;
  };

  const holdHeight = () => {
    if (isMobile() || overlay || !selected || !selected.size) return 0;
    const rows = expectedRows();
    if (!rows) return 0;
    const vis = activePd();
    const outer = wrap.getBoundingClientRect().height;
    const inner = vis ? vis.getBoundingClientRect().height : 0;
    const chrome = Math.max(0, Math.round(outer - inner));
    return Math.round(rows * stackRowFor(selected.size) + GRID_PAD_PX) + chrome;
  };

  let veilHeight = 0;

  const veil = () => {
    if (veilTimer) {
      clearTimeout(veilTimer);
      veilTimer = 0;
    }
    if (!veiled) {
      ensureGridHoldStyles();
      if (holdSpin.parentNode !== wrap) wrap.appendChild(holdSpin);
      veiled = true;
      veilHeight = 0;
      wrap.classList.add("wx-grid-hold");
    }
    const est = holdHeight();
    if (est > 0 && est !== veilHeight && typeof wrap._wxRebase === "function") {
      veilHeight = est;
      quietly(() => wrap._wxRebase(est));
    }
  };

  const unveil = () => {
    veilNext = false;
    if (veilTimer) {
      clearTimeout(veilTimer);
      veilTimer = 0;
    }
    if (!veiled) return;
    veiled = false;
    veilHeight = 0;
    wrap.classList.remove("wx-grid-hold");
  };

  const waitingDetail = () => !!(awaiting && !panelPlot(wrap._wxPanel));

  const blocked = () =>
    !!(selected && selected.size) &&
    (waitingDetail() || foreignPending() || histPending());

  const outdated = () =>
    !!(selected && selected.size) && (waitingDetail() || foreignPending());

  const veilSoon = () => {
    if (veiled || veilTimer || !outdated()) return;
    veilTimer = setTimeout(() => {
      veilTimer = 0;
      if (outdated()) veil();
    }, GRID_VEIL_DELAY_MS);
  };

  wrap._wxAwaitDetail = (on) => {
    if (awaitTimer) {
      clearTimeout(awaitTimer);
      awaitTimer = 0;
    }
    const was = awaiting;
    awaiting = !!on;
    if (awaiting) {
      veilNext = true;
      awaitTimer = setTimeout(() => {
        awaitTimer = 0;
        awaiting = false;
        apply();
      }, GRID_DETAIL_WAIT_MS);
      return;
    }
    if (was) apply();
  };

  wrap._wxReady = () => {
    const jobs = foreignJobs().concat(histJobs());
    return jobs.length ? Promise.all(jobs) : null;
  };

  wrap._wxRefit = () => {
    if (!fitFrame) fitFrame = requestAnimationFrame(refit);
  };

  const captureRanges = () => {
    const pd = activePd();
    const fl = pd && pd._fullLayout;
    if (!fl) return null;
    const out = new Map();
    for (const cell of srcNow().cells) {
      const xa = fl[cell.xkey];
      if (!xa || xa.visible === false) continue;
      if (!Array.isArray(xa.range) || xa.range.length !== 2) continue;
      out.set(cell.station, [xa.range[0], xa.range[1]]);
    }
    return out.size ? out : null;
  };

  const render = () => {
    if (!cells.length) return true;
    const filtered = !!(selected && selected.size);
    if (filtered) histJobs();
    if (blocked()) {
      if (veilNext || veiled) veil();
      else veilSoon();
      return true;
    }
    const base = g._wxPlotDiv;
    if (!base || !base.data || !base.isConnected) {
      if (filtered && (veilNext || veiled)) veil();
      return false;
    }
    const done = paint(base);
    unveil();
    return done;
  };

  const paint = (base) => {
    const visible = activePd();
    const pd = selected && selected.size ? selPd : base;

    const useRanges = pendingRanges;
    pendingRanges = null;

    const filtered = !!(selected && selected.size);
    wrap._wxStacked = filtered;
    wrap._wxOverlay = false;
    wrap._wxCumulative = false;
    if (!filtered) {
      if (typeof wrap._wxSpikeOff === "function") wrap._wxSpikeOff();
      const open = panelPlot(wrap._wxPanel);
      if (open && typeof open._wxSpikeOff === "function") open._wxSpikeOff();
      releasePushed(open);
    }
    const src = srcNow();
    syncMap(false);
    const wantOverlay = filtered && overlay;
    const wantCum = wantOverlay && canCumulate && cumulative && !!order;
    const hist = filtered && !wantOverlay ? historicalNow() : null;
    const histCum = !!(hist && gridCol && gridCol === histApi.NORMALS_RAIN_COL);
    const link = filtered ? linkGeom(wantCum || histCum) : null;
    const lit = wrap._wxPanel;
    const focus =
      wantOverlay && lit && lit.style.display !== "none"
        ? lit._wxStation || null
        : null;
    const stackRow =
      filtered && !wantOverlay ? stackRowFor(selected.size) : rowPx;
    let next = null;
    try {
      if (wantOverlay) {
        next = buildOverlayFigure(
          wantCum ? cumulativeSource(src.fig) : src.fig,
          src.cells, rowPx, selected, link, useRanges, order, focus
        );
      }
      wrap._wxOverlay = !!next;
      wrap._wxCumulative = !!next && wantCum;
      if (!next) {
        next = buildGridFigure(
          histCum ? cumulativeSource(src.fig) : src.fig,
          src.cells, src.fills, stackRow, selected, link, useRanges, order
        );
        if (histCum) wrap._wxCumulative = true;
      }
    } catch (e) {
      console.warn("station grid filter failed", e);
      return true;
    }
    if (filtered && !wrap._wxOverlay) styleNeighbourStack(next);
    let histSig = "";
    if (hist && !wrap._wxOverlay) {
      try {
        histSig = historicalBands(next, src.cells, hist);
      } catch (e) {
        console.warn("neighbour normals failed", e);
        histSig = "";
      }
    }
    const ids = filtered ? next.ids || null : null;
    if (ctlRef && typeof ctlRef._wxShown === "function") {
      let shown = null;
      if (filtered) {
        shown = 0;
        for (const cell of src.cells) if (selected.has(cell.station)) shown++;
      }
      ctlRef._wxShown(shown);
    }
    if (isMobile()) {
      try {
        next = buildMobileFigure(next, { height: next.layout.height });
      } catch (e) {
        void e;
      }
    }

    const natural = next.layout.height;
    const chrome = Math.max(
      0,
      Math.round(wrap.getBoundingClientRect().height - visible.getBoundingClientRect().height)
    );

    const canExpand = typeof wrap._wxExpand === "function";
    const isOpen = () => !!(wrap._wxIsExpanded && wrap._wxIsExpanded());
    const collapsing = canExpand && autoExpanded && !(filtered && wantOverlay);
    const expanding = canExpand && filtered && wantOverlay && !isOpen();
    const willOpen = collapsing ? false : expanding ? true : isOpen();

    const sig = [
      viewKey,
      src.key,
      wantOverlay ? "1" : "0",
      wantCum ? "1" : "0",
      focus || "",
      selected ? Array.from(selected).sort().join("\u0001") : "",
      order ? Array.from(order.keys()).join("\u0002") : "",
      Math.round(stackRow),
      Math.round(natural),
      chrome,
      hist ? hist.startMs + "-" + hist.endMs + (histCum ? "c" : "") : "",
      histSig,
      willOpen ? "1" : "0",
      link
        ? [
            (link.align || []).join(","),
            (link.range || []).join(","),
            (link.yRange || []).join(","),
          ].join("|")
        : "",
    ].join("~");

    const same =
      !useRanges &&
      pd._wxDrawn &&
      (sigs.has(pd)
        ? sigs.get(pd) === sig
        : pd === base && !filtered && viewKey === baseView && !wantOverlay);
    if (same && pd === visible) {
      if (veiled && typeof wrap._wxRebase === "function") {
        quietly(() => wrap._wxRebase(natural + chrome));
      }
      return true;
    }

    g._wxHold = true;
    try {
      quietly(() => {
        if (collapsing) {
          autoExpanded = false;
          wrap._wxExpand(false);
        }
        if (typeof wrap._wxRebase === "function") wrap._wxRebase(natural + chrome);
        if (expanding) {
          autoExpanded = true;
          wrap._wxExpand(true, true);
        }
      });

      showPd(pd);
      if (same) {
        if (syncSize(pd)) {
          if (pd === base) g._wxFit();
          else fitSel();
        }
        return true;
      }
      sigs.set(pd, sig);

      if (canExpand && isOpen()) {
        delete next.layout.height;
        next.layout.autosize = true;
      } else {
        pd.style.height = natural + "px";
      }

      quietHoverFigure(next);
      try {
        Plotly.react(pd, next.data, next.layout, g._wxConfig);
      } catch (e) {
        console.warn("station grid redraw failed", e);
        sigs.delete(pd);
        return true;
      }
      if (pd === selPd && !selPd._wxDrawn) {
        selPd._wxDrawn = true;
        if (typeof wrap._wxRewire === "function") wrap._wxRewire();
      }
      if (pd === selPd) selPd._wxWidth = selPd.clientWidth;
      fitIds = ids;

      if (link && link.yRange && next.detailYRange) {
        const dpd = panelPlot(wrap._wxPanel);
        if (dpd) {
          wrap._wxYPushed = true;
          pushRange(dpd, "yaxis", next.detailYRange);
        }
      } else if (wrap._wxCumulative) {
        releasePushed(panelPlot(wrap._wxPanel));
      }

    } finally {
      g._wxHold = false;
    }

    const fl = pd._fullLayout;
    const want = Math.round(pd.clientHeight || 0);
    if (pd !== base) {
      syncSize(pd);
      fitSel();
    } else if (fl && want && Math.abs(Math.round(fl.height || 0) - want) > 1) {
      if (typeof g._wxResize === "function") g._wxResize();
    } else if (typeof g._wxFit === "function") {
      g._wxFit();
    }
    return true;
  };

  const apply = () => {
    if (!render()) requestAnimationFrame(apply);
  };

  watchResize(wrap, () => {
    if (selected && selected.size && !overlay) apply();
  });

  wrap._wxRefresh = () => {
    if (selected && selected.size) apply();
  };

  wrap._wxHasFilter = () => !!(selected && selected.size);

  wrap._wxFilterNames = () => (selected ? Array.from(selected) : []);

  wrap._wxRailFit = () => {
    if (selected && selected.size) return;
    const pd = g._wxPlotDiv;
    if (!pd || !pd._wxDrawn || !pd._fullLayout || !pd.isConnected) return;
    if (pd.style.display === "none") return;
    const w = Math.round(pd.clientWidth || 0);
    if (!w || Math.abs(w - Math.round(pd._fullLayout.width || 0)) < 2) return;
    const drop = () => {
      if (pd.layout) delete pd.layout.width;
      pd._wxWidth = pd.clientWidth;
      fitPlot(pd);
    };
    g._wxHold = true;
    try {
      const p = Plotly.relayout(pd, { width: w });
      if (p && typeof p.then === "function") p.then(drop, drop);
      else drop();
    } catch (e) {
      void e;
    } finally {
      g._wxHold = false;
    }
  };

  const names = Array.from(new Set(Array.from(wrap._wxAxisStations.values()))).sort(
    (a, b) => a.localeCompare(b)
  );

  let bar = null;
  let nbMap = null;
  let ctlRef = null;
  let syncMap = () => {};
  if (names.length > 1 || list.length > 1) {
    ensureGridToggleStyles();
    bar = el("div", "wx-grid-toggle");
  }

  if (bar && list.length > 1) {
    const seg = el("div", "wx-grid-seg");
    const buttons = [];
    let active = startView;
    for (const v of list) {
      const btn = el("button", v.key === active ? "on" : null, v.label || v.key);
      btn.type = "button";
      buttons.push({ btn: btn, key: v.key });
      btn.addEventListener("click", () => {
        if (v.key === active) return;
        pendingRanges = captureRanges();
        active = v.key;
        rememberGridView(suffix, active);
        for (const b of buttons) b.btn.className = b.key === active ? "on" : "";
        useFigure(active);
        if (typeof wrap._wxHeaderSync === "function") wrap._wxHeaderSync();
        apply();
      });
      seg.appendChild(btn);
    }
    bar.appendChild(seg);
  }

  if (bar && names.length > 1) {
    warmNeighbours();

    const modeBtn = el("button", "wx-grid-mode");
    modeBtn.type = "button";
    modeBtn.appendChild(el("span", "box", CHECK_ICON));
    modeBtn.appendChild(el("span", null, OVERLAY_LABEL));

    let cumBtn = null;
    if (canCumulate) {
      cumBtn = el("button", "wx-grid-mode");
      cumBtn.type = "button";
      cumBtn.appendChild(el("span", "box", CHECK_ICON));
      cumBtn.appendChild(el("span", null, CUMULATIVE_LABEL));
    }

    const cumReady = () =>
      !!(cumBtn && overlay && order && selected && selected.size);

    const syncMode = () => {
      const pick = !!(selected && selected.size);
      modeBtn.className =
        "wx-grid-mode" + (pick ? " show" : "") + (overlay ? " on" : "");
      modeBtn.setAttribute("aria-pressed", overlay ? "true" : "false");
      if (!cumBtn) return;
      const ready = cumReady();
      if (!ready) cumulative = false;
      cumBtn.className =
        "wx-grid-mode" + (ready ? " show" : "") + (cumulative ? " on" : "");
      cumBtn.setAttribute("aria-pressed", cumulative ? "true" : "false");
    };

    modeBtn.addEventListener("click", () => {
      if (!selected || !selected.size) return;
      pendingRanges = captureRanges();
      overlay = !overlay;
      syncMode();
      apply();
    });

    if (cumBtn) {
      cumBtn.addEventListener("click", () => {
        if (!cumReady()) return;
        pendingRanges = captureRanges();
        cumulative = !cumulative;
        syncMode();
        apply();
      });
    }

    syncMode();
    bar.appendChild(modeBtn);
    if (cumBtn) bar.appendChild(cumBtn);

    let mapCache = null;
    const mapSeries = () => {
      const now = srcNow().fig;
      const src = (now && now.data) || [];
      const use = wrap._wxCumulative ? cumulativeSource(now).data : src;
      if (mapCache && mapCache.src === src && mapCache.use === use) return mapCache;
      const col = gridColumnName(now);
      mapCache = {
        src: src,
        use: use,
        col: col,
        series: gridStationSeries(use, src, wrap._wxAxisStations, col),
        hourly:
          col === NEIGHBOUR_MAP_RAIN_COL
            ? use === src
              ? null
              : gridStationSeries(src, src, wrap._wxAxisStations, col)
            : undefined,
      };
      return mapCache;
    };
    let markCache = null;
    const mapMarks = () => {
      const now = srcNow().fig;
      const src = (now && now.data) || [];
      if (markCache && markCache.src === src) return markCache.marks;
      markCache = { src: src, marks: gridAlertMarks(now, wrap._wxAxisStations) };
      return markCache.marks;
    };
    const barbMode = !!(opts && opts.barbs) && !!c[BARB_SPEED_KEY] && !!c[BARB_DIR_KEY];
    let barbLocal = null;
    const barbPick = (f) => {
      const out = new Map();
      if (!f) return out;
      const found = gridStationSeries(f.data, f.data, gridAxisStations(f), gridColumnName(f));
      for (const [name, s] of found) out.set(neighbourKey(name), s);
      return out;
    };
    const barbLocalSeries = () => {
      if (!barbLocal) {
        barbLocal = { s: barbPick(c[BARB_SPEED_KEY]), d: barbPick(c[BARB_DIR_KEY]) };
      }
      return barbLocal;
    };
    const barbForeign = new Map();
    const barbForeignFor = (name) => {
      const k = neighbourKey(name);
      if (barbForeign.has(k)) return barbForeign.get(k);
      const entry = { s: null, d: null };
      barbForeign.set(k, entry);
      const at = stationCoord(name);
      if (!at || !at.fc || !suffix) return entry;
      const fc = state.fc;
      const hours = state.hours;
      Promise.resolve(loadCharts(at.fc, hours, suffix))
        .then((cc) => {
          if (!cc || state.fc !== fc || state.hours !== hours) return;
          const one = (key) => {
            const p = stationGridPart(cc[key], name);
            if (!p) return null;
            const found = gridStationSeries(
              p.traces, p.traces, new Map([[p.xid, p.name]]), gridColumnName(cc[key])
            );
            return found.get(p.name) || null;
          };
          entry.s = one(BARB_SPEED_KEY);
          entry.d = one(BARB_DIR_KEY);
          if (_sharedNeighbourMap) _sharedNeighbourMap.refresh(mapSlot);
        })
        .catch(() => {});
      return entry;
    };
    const barbSource = (xval) => {
      const loc = barbLocalSeries();
      const values = new Map();
      const barbs = new Map();
      const put = (key, ss, ds) => {
        const s = ss ? gridSeriesAt(ss, xval) : null;
        const d0 = ds ? gridSeriesAt(ds, xval) : null;
        const d = d0 === null ? null : ((Math.round(d0) % 360) + 360) % 360;
        values.set(key, s);
        barbs.set(key, { s: s, d: d });
      };
      for (const key of new Set([...loc.s.keys(), ...loc.d.keys()])) {
        put(key, loc.s.get(key), loc.d.get(key));
      }
      const want = mapArgs ? [mapArgs.focus].concat(mapArgs.rank || []) : [];
      for (const name of want) {
        if (!name) continue;
        const key = neighbourKey(name);
        if (barbs.has(key)) continue;
        const entry = barbForeignFor(name);
        put(key, entry.s, entry.d);
      }
      return {
        col: gridColumnName(c[BARB_SPEED_KEY]) || BARB_SPEED_COL,
        values: values,
        alerts: gridAlertsAt(mapMarks(), xval),
        barbs: barbs,
      };
    };
    const mapSource = (xval) => {
      if (xval === null || xval === undefined) {
        return { col: null, values: null, alerts: null };
      }
      if (barbMode) return barbSource(xval);
      const cache = mapSeries();
      const values = new Map();
      for (const [name, series] of cache.series) {
        values.set(neighbourKey(name), gridSeriesAt(series, xval));
      }
      const out = { col: cache.col, values: values, alerts: gridAlertsAt(mapMarks(), xval) };
      if (cache.hourly !== undefined) {
        const hourly = cache.hourly || cache.series;
        out.rain = new Map();
        for (const [name, series] of hourly) {
          out.rain.set(neighbourKey(name), gridSeriesAt(series, xval));
        }
      }
      return out;
    };
    ensureNeighbourMapStyles();
    const headWrap = el("div", "wx-grid-headwrap");
    const head = el("div", "wx-grid-head");
    const resetLink = el("button", "wx-grid-mode");
    resetLink.appendChild(el("span", null, NEIGHBOUR_RESET_LABEL));
    resetLink.type = "button";
    resetLink.title = "Go back to the default neighbours";
    resetLink.addEventListener("click", () => {
      if (ctlRef && typeof ctlRef._wxNbReset === "function") ctlRef._wxNbReset();
    });
    headWrap.appendChild(head);
    bar.insertBefore(headWrap, bar.firstChild);
    let headFocus = null;
    const syncHeader = () => {
      const edited = !!(
        headFocus && ctlRef && typeof ctlRef._wxNbEdited === "function" && ctlRef._wxNbEdited()
      );
      resetLink.className = "wx-grid-mode" + (edited ? " show" : "");
      headWrap.className = "wx-grid-headwrap" + (headFocus ? " show" : "");
      if (!headFocus) {
        head.className = "wx-grid-head";
        head.textContent = "";
        return;
      }
      const col = gridColumnName(fig);
      const u = col ? NEIGHBOUR_MAP_UNITS[col] : null;
      const attr = col ? (u && u.unit ? `${col} (${u.unit})` : col) : "";
      const extra = !!(
        ctlRef && typeof ctlRef._wxNbExtra === "function" && ctlRef._wxNbExtra()
      );
      const lead = `${headFocus} ${extra ? "comparison" : "neighbours"}`;
      head.textContent = attr ? `${lead} ${attr}` : lead;
      head.title = head.textContent;
      head.className = "wx-grid-head show";
    };
    wrap._wxHeaderSync = syncHeader;
    const mapSlot = el("div", "wx-nb-map-slot");
    mapSlot._wxMapSize = mapRailSize;
    let mapArgs = null;
    const mapActions = {
      alerts: (name) => {
        const info = wrap._wxAlertInfo;
        return info ? info.get(neighbourKey(name)) || null : null;
      },
      open: (name) => {
        const panel = wrap._wxPanel;
        if (!panel) return;
        const lit = panel.style.display !== "none" ? panel._wxStation : null;
        if (lit && neighbourKey(lit) === neighbourKey(name)) return;
        const key = neighbourKey(name);
        const local = names.find((n) => neighbourKey(n) === key);
        if (ctlRef && typeof ctlRef._wxReplacePicks === "function") ctlRef._wxReplacePicks();
        openStationChart(panel, local || name, state.activeTab);
      },
      warm: (name) => {
        const panel = wrap._wxPanel;
        if (!panel) return;
        const lit = panel.style.display !== "none" ? panel._wxStation : null;
        if (lit && neighbourKey(lit) === neighbourKey(name)) return;
        const key = neighbourKey(name);
        const local = names.find((n) => neighbourKey(n) === key);
        prefetchDetail(local || name, state.activeTab);
      },
    };
    mapSlot._wxMapTool = mapSearch(mapSlot, state.fc, (name) => mapActions.open(name));
    nbMap = {
      slot: mapSlot,
      show: (focus, rank, fresh, quiet) => {
        mapArgs = { focus: focus, rank: rank, quiet: !!quiet };
        const map = sharedNeighbourMap();
        map.show(focus, rank, mapSource, mapSlot, mapActions, !!quiet);
      },
      hide: () => {
        mapArgs = null;
        if (_sharedNeighbourMap) _sharedNeighbourMap.hide(mapSlot);
      },
      claim: () => {
        if (mapArgs) {
          sharedNeighbourMap().show(
            mapArgs.focus, mapArgs.rank, mapSource, mapSlot, mapActions, mapArgs.quiet
          );
        }
      },
    };
    let gridPeek = false;
    wrap._wxMapTime = (xval, station, ring) => {
      if (!_sharedNeighbourMap) return;
      _sharedNeighbourMap.time(xval, mapSlot, station, ring);
      const panel = wrap._wxPanel;
      const open = !!(panel && panel.style.display !== "none" && panel._wxStation);
      const name = !open && xval !== null && xval !== undefined ? station || null : null;
      if (!name && !gridPeek) return;
      gridPeek = !!name;
      _sharedNeighbourMap.peek(mapSlot, name, null);
    };
    wrap._wxMapClaim = nbMap.claim;
    const wholeMap = (focus) => {
      const key = neighbourKey(focus);
      const rest = names.filter((n) => neighbourKey(n) !== key);
      return rest.length ? { focus: focus, names: rest, quiet: true } : null;
    };
    const pendingList = (focus) => {
      const key = neighbourKey(focus);
      if (headFocus && neighbourKey(headFocus) === key) return null;
      const ahead = neighboursFor(focus, names);
      if (!ahead.some((n) => neighbourKey(n) !== key)) return wholeMap(focus);
      const picking = !!(selected && selected.size) && !headFocus;
      if (headFocus || (!picking && !isMobile())) return { focus: focus, names: ahead };
      return null;
    };
    const mapList = () => {
      const panel = wrap._wxPanel;
      const focus =
        panel && panel.style.display !== "none" ? panel._wxStation || null : null;
      if (focus && !panelPlot(panel)) {
        const pending = pendingList(focus);
        if (pending) return pending;
      }
      if (selected && selected.size && order && headFocus) {
        return { focus: headFocus, names: Array.from(order.keys()) };
      }
      if (!focus) return names.length ? { focus: null, names: names, quiet: true } : null;
      const key = neighbourKey(focus);
      if (selected && selected.size) {
        const picks = Array.from(selected).filter((n) => neighbourKey(n) !== key);
        if (picks.length) return { focus: focus, names: picks };
      }
      const around = neighboursFor(focus, names).filter((n) => neighbourKey(n) !== key);
      return around.length ? { focus: focus, names: around, quiet: true } : wholeMap(focus);
    };
    syncMap = (fresh) => {
      const m = mapList();
      if (!m || !m.names.length) {
        nbMap.hide();
        return;
      }
      nbMap.show(m.focus, m.names, fresh, !!m.quiet);
    };
    wrap._wxMapSync = () => syncMap(false);
    wrap._wxMapPark = () => {
      if (_sharedNeighbourMap) _sharedNeighbourMap.hide(mapSlot);
    };

    const ctl = stationFilterControl(names, (sel, rank, focus, fresh) => {
      selected = sel;
      order = rank && rank.length
        ? new Map(rank.map((name, i) => [name, i]))
        : null;
      if (!selected || !selected.size) overlay = false;
      syncMode();
      headFocus = order && focus ? focus : null;
      syncHeader();
      syncMap(fresh);
      apply();
    }, false, {
      focus: () => {
        const panel = wrap._wxPanel;
        if (!panel || panel.style.display === "none") return null;
        return panel._wxStation || null;
      },
      resolve: (station) => neighboursFor(station, names),
      open: (station) => {
        const panel = wrap._wxPanel;
        if (!panel || !station) return false;
        openStationChart(panel, station, state.activeTab);
        return true;
      },
    });
    ctlRef = ctl;
    wrap._wxClearFilter = () =>
      typeof ctl._wxClear === "function" ? ctl._wxClear() : false;
    wrap._wxNeighbourSync = () =>
      typeof ctl._wxNbRetarget === "function" ? ctl._wxNbRetarget() : false;
    wrap._wxGridState = (withNeighbours) => ({
      filter: ctl._wxState(withNeighbours),
      overlay: overlay,
      cumulative: cumulative,
    });
    wrap._wxGridRestore = (st) => {
      if (!st || !st.filter) return;
      const wasOverlay = overlay;
      const wasCumulative = cumulative;
      const wasVeil = veilNext;
      overlay = !!st.overlay;
      cumulative = !!st.cumulative;
      veilNext = true;
      if (!ctl._wxRestore(st.filter) || !selected || !selected.size) {
        overlay = wasOverlay;
        cumulative = wasCumulative;
        veilNext = wasVeil;
        syncMode();
        return;
      }
      syncMode();
      apply();
    };
    bar.appendChild(resetLink);
    bar.appendChild(ctl);
    warmNeighbours(() => syncMap(false));
  }

  if (bar) wrap.appendChild(bar);
  wrap._wxNbMap = nbMap;

  wrap.appendChild(g);
  wrap._wxGridPlot = g._wxPlotDiv;
  wrap._wxGraphWrap = g;
  if (!isMobile()) makeCardExpandable(wrap, g);
  wireGridStationClicks(wrap, g);

  return wrap;
}

async function insightBanner(fc, hours, tab, panel, onPick) {
  const source = INSIGHT_SOURCES.find((s) => s[0] === tab);
  const { text, rows: palette } = await loadInsights(fc, hours, tab);

  const parsed = source ? parseFindings(text || "", source) : [];
  const findings = tab === DATA_SUFFIX
    ? parsed.filter((f) => isDataSection(f.section) || sectionId(f.section) === UNCONFIGURED_SECTION)
    : parsed;
  ensureOverviewStyles();
  ensureInsightStyles();

  const shell = el("div", "wx-insight-shell");
  shell._wxAlertLabel = source ? source[2] : null;
  const grid = panel ? panel._wxGrid : null;
  if (!findings.length) {
    const missing = text === null || text === undefined;
    shell.appendChild(emptyTable(missing ? SENSOR_MISSING_TEXT : SENSOR_EMPTY_TEXT));
    return shell;
  }

  const colors = colorMap(palette);
  const limits = sectionLimits(palette);
  for (const f of findings) {
    f.color = colors.get(colorKey(f.section, f.station)) || null;
    f.limit = sectionLimit(limits, f.section);
  }
  applySeverity(findings);
  if (grid) {
    grid._wxAlertColors = windowAlertColors(findings);
    grid._wxAlertInfo = windowAlertInfo(findings);
  }

  const wrap = sensorTable(findings, panel, null, {
    areas: source ? [source[2]] : AREA_ORDER,
    headers: false,
    onPick: onPick,
  });
  shell.appendChild(wrap);
  makeBoxExpandable(shell, wrap);
  return shell;
}

function insightStack(banner, panel, grid) {
  const nbMap = grid ? grid._wxNbMap : null;
  if (!nbMap) {
    const flat = document.createDocumentFragment();
    flat.appendChild(banner);
    flat.appendChild(panel);
    flat.appendChild(grid);
    return flat;
  }
  ensureNeighbourMapStyles();
  const main = el("div", "wx-nb-main");
  const side = !isMobile();
  if (side) main.appendChild(banner);
  main.appendChild(panel);
  main.appendChild(grid);
  const stack = el("div", "wx-nb-stack");
  stack.appendChild(main);
  stack.appendChild(nbMap.slot);
  if (side) {
    const w = sharedNeighbourMap().railWidth();
    if (w) {
      nbMap.slot.style.width = w + "px";
      nbMap.slot._wxReserved = true;
      stack.classList.add("has-map");
      stack._wxRail = String(w - 2);
    }
  }
  const out = document.createDocumentFragment();
  if (!side) out.appendChild(banner);
  out.appendChild(stack);
  return out;
}

const OVERVIEW_TAB = "tab-overview";

const DATA_TAB = "tab-data";

const DATA_SUFFIX = "data";

const DATA_AREA = "Data";

const INSIGHT_SOURCES = [
  [DATA_SUFFIX, DATA_TAB, DATA_AREA],
  ["rh", "tab-rh", "RH"],
  ["wind", "tab-wind", "Wind"],
  ["temp", "tab-temp", "Temp"],
  ["rn1", "tab-rn1", "Precip"],
  ["power", "tab-power", "Power"],
];

const DATA_SECTION = "MISSING DATA";

const UNCONFIGURED_SECTION = "UNCONFIGURED SENSORS";

const OVERVIEW_DATA_LIMIT = 5;

const DATA_OUTAGE_TIEBREAK = 0.5;

const MISSING_HOURS_RE = /(\d+)h\b/g;

const MISSING_OUTAGE_RE = /^Outage\b/i;

function sectionId(section) {
  return String(section || "").toUpperCase();
}

function isDataSection(section) {
  return sectionId(section) === DATA_SECTION;
}

function dataRowOrder(a, b) {
  const aMissing = isDataSection(a.f.section) ? 0 : 1;
  const bMissing = isDataSection(b.f.section) ? 0 : 1;
  if (aMissing !== bMissing) return aMissing - bMissing;
  const aAt = a.f.at === null || a.f.at === undefined ? -Infinity : a.f.at;
  const bAt = b.f.at === null || b.f.at === undefined ? -Infinity : b.f.at;
  if (aAt !== bAt) return bAt > aAt ? 1 : -1;
  return ovSeverity(b.f) - ovSeverity(a.f) || a.i - b.i;
}

function missingHours(f) {
  let max = 0;
  for (const m of String(f.detail || "").matchAll(MISSING_HOURS_RE)) {
    max = Math.max(max, Number(m[1]));
  }
  return max;
}

const MONTH_INDEX = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

const BRACKET_STAMP_RE =
  /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/g;

const TIME_BRACKET_RE =
  /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d|ongoing|since|last |until |from /i;

const STAMP_FUTURE_SLACK_MS = 30 * 24 * 3600 * 1000;

const FINDING_LABEL_MAX = 44;

const BRACKET_SAME_DAY_END_RE = /^\s*[\u2013-]\s*(\d{1,2}):(\d{2})(?!\d)/;

function bracketStamp(when) {
  if (!when) return null;
  const now = Date.now();
  const year = new Date(now).getUTCFullYear();
  let best = null;
  let m;
  BRACKET_STAMP_RE.lastIndex = 0;
  while ((m = BRACKET_STAMP_RE.exec(when)) !== null) {
    const mon = MONTH_INDEX[m[1]];
    if (mon === undefined) continue;
    const day = Number(m[2]);
    const hh = m[3] ? Number(m[3]) : 0;
    const mm = m[4] ? Number(m[4]) : 0;
    let endHh = hh;
    let endMm = mm;
    const tail = BRACKET_SAME_DAY_END_RE.exec(when.slice(BRACKET_STAMP_RE.lastIndex));
    if (tail) {
      endHh = Number(tail[1]);
      endMm = Number(tail[2]);
    }
    let ms = Date.UTC(year, mon, day, endHh, endMm);
    if (ms > now + STAMP_FUTURE_SLACK_MS) ms = Date.UTC(year - 1, mon, day, endHh, endMm);
    if (best === null || ms > best) best = ms;
  }
  return best;
}

function stripInsightWrapper(text) {
  let out = String(text || "");
  if (out.startsWith("<!-- hash:")) {
    const nl = out.indexOf("\n");
    out = nl >= 0 ? out.slice(nl + 1) : "";
  }
  out = out.trim();
  if (out.startsWith("```")) {
    out = out.slice(3);
    if (out.endsWith("```")) out = out.slice(0, -3);
  }
  return out.trim();
}

function parseFindings(text, source) {
  const out = [];
  let section = "";
  for (const raw of stripInsightWrapper(text).split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) continue;
    const colon = line.indexOf(":");
    const label = colon > 0 ? line.slice(0, colon).trim() : "";
    const indented = /^\s/.test(line);
    const isFinding =
      !!label &&
      (colon <= FINDING_LABEL_MAX || indented) &&
      label === label.toUpperCase() &&
      /[A-Z0-9]/.test(label);
    if (!isFinding) {
      section = line.trim();
      continue;
    }
    let detail = line.slice(colon + 1).trim();
    let when = "";
    const bracket = /\s*\[([^\]]+)\]$/.exec(detail);
    if (bracket && TIME_BRACKET_RE.test(bracket[1])) {
      when = bracket[1].trim();
      detail = detail.slice(0, bracket.index).trim();
    }
    if (!detail) continue;
    out.push({
      station: label,
      section: section,
      detail: detail,
      when: when,
      ongoing: /ongoing/i.test(when),
      at: bracketStamp(when),
      tab: source[1],
      area: source[2],
    });
  }
  return out;
}

function colorKey(section, station) {
  return sectionId(section) + "\u0000" + String(station || "");
}

function colorMap(records) {
  const map = new Map();
  if (!Array.isArray(records)) return map;
  for (const r of records) {
    if (!r || !r.color) continue;
    map.set(colorKey(r.section, r.station), String(r.color));
  }
  return map;
}

const SECTION_ROW_LIMIT = 5;

function sectionLimits(records) {
  const map = new Map();
  if (!Array.isArray(records)) return map;
  for (const r of records) {
    if (!r || !Object.prototype.hasOwnProperty.call(r, "limit")) continue;
    const key = String(r.section || "");
    if (map.has(key)) continue;
    const n = Number(r.limit);
    map.set(key, r.limit === null || !Number.isFinite(n) ? null : n);
  }
  return map;
}

function sectionLimit(limits, section) {
  const key = String(section || "");
  return limits.has(key) ? limits.get(key) : SECTION_ROW_LIMIT;
}

async function collectFindings(fc, hours) {
  const bundles = await Promise.all(
    INSIGHT_SOURCES.map((s) => loadInsights(fc, hours, s[0]))
  );
  const texts = bundles.map((b) => b.text);
  const palettes = bundles.map((b) => b.rows);
  const out = [];
  const dataRows = [];
  const missing = new Set();
  texts.forEach((text, i) => {
    if (text === null || text === undefined) missing.add(INSIGHT_SOURCES[i][2]);
    if (!text) return;
    const palette = colorMap(palettes[i]);
    const limits = sectionLimits(palettes[i]);
    for (const f of parseFindings(text, INSIGHT_SOURCES[i])) {
      f.color = palette.get(colorKey(f.section, f.station)) || null;
      f.limit = sectionLimit(limits, f.section);
      if (f.area === DATA_AREA) {
        if (isDataSection(f.section)) dataRows.push(f);
        continue;
      }
      out.push(f);
    }
  });
  applySeverity(dataRows)
    .map((f, i) => ({ f: f, i: i }))
    .sort(dataRowOrder)
    .slice(0, OVERVIEW_DATA_LIMIT)
    .forEach((e) => out.push(e.f));
  return { findings: applySeverity(out), missing: missing };
}

const SEVERITY_CATEGORY_STEP = 100;
const SEVERITY_DURATION_WEIGHT = 12;
const SEVERITY_MAGNITUDE_WEIGHT = 12;
const SEVERITY_FREQUENCY_WEIGHT = 8;
const SEVERITY_ONGOING_BONUS = 4;
const SEVERITY_DRY_PERSIST_BONUS = 4;

const SEVERITY_MAX_MODIFIER =
  SEVERITY_DURATION_WEIGHT +
  SEVERITY_MAGNITUDE_WEIGHT +
  SEVERITY_FREQUENCY_WEIGHT +
  SEVERITY_ONGOING_BONUS +
  SEVERITY_DRY_PERSIST_BONUS;

const SEVERITY_RANK_FLOOR = 26;

const SEVERITY_DEFAULT_RANK = 25;

const SEVERITY_AREA_DEFAULT_RANK = {
  Power: 3,
  RH: 22,
  Wind: 24,
  Temp: 23,
  Precip: 21,
  Data: 22,
};

const SEV_RE = {
  readings: /^(\d+)\s+reading/i,
  shifts: /^(\d+)\s+shift/i,
  hours: /^(\d+)\s+hour/i,
  changes: /^(\d+)\s+change/i,
  parenReadings: /\((\d+)\s+reading/i,
  rhMax: /max\s+(-?\d+(?:\.\d+)?)\s*%/i,
  rhMin: /min\s+(-?\d+(?:\.\d+)?)\s*%/i,
  rhPeak: /peak\s+\u0394\s*([+-]?\d+(?:\.\d+)?)\s*%\/h/i,
  tempPeak: /peak\s+\u0394?\s*([+-]?\d+(?:\.\d+)?)\s*\u00b0C\/h/i,
  peakKmh: /peak\s+(-?\d+(?:\.\d+)?)\s*km\/h/i,
  leadKmh: /^(-?\d+(?:\.\d+)?)\s*km\/h/i,
  leadMmh: /^(-?\d+(?:\.\d+)?)\s*mm\/h/i,
  leadTemp: /^(-?\d+(?:\.\d+)?)\s*\u00b0C/i,
  parenTemp: /\((-?\d+(?:\.\d+)?)\s*\u00b0C\)/i,
  rainMm: /(-?\d+(?:\.\d+)?)\s*mm\s+precipitation/i,
  forHours: /for\s+(\d+(?:\.\d+)?)\s*h\b/i,
  silentHours: /silent\s+(\d+(?:\.\d+)?)\s*h\s+straight/i,
  neighbourZero: /(\d+)\s+of\s+(\d+)\s+neighbour/i,
  silentZero: /silent\s+(\d+)\s+of\s+(\d+)\s+neighbour/i,
  behindMm: /vs\s+(\d+(?:\.\d+)?)/i,
  vbatMin: /min\s+(-?\d+(?:\.\d+)?)\s*V/i,
  vbatDrop: /dropped\s+(-?\d+(?:\.\d+)?)\s*V/i,
  noCharge: /^(\d+)\s+daytime/i,
  dryPersist: /no precipitation/i,
};

const SEVERITY_CATEGORIES = [
  ["Power", "LOW BATTERY VOLTAGE", 1, { mag: { re: SEV_RE.vbatMin, invert: true } }],
  ["Power", "NO DAYTIME CHARGING", 2, { freq: { re: SEV_RE.noCharge } }],
  ["Power", "BATTERY VOLTAGE DECLINING", 3, { mag: { re: SEV_RE.vbatDrop } }],
  ["Data", "MISSING DATA", 3, {}],
  ["RH", "RH AT 0%", 4, { freq: { re: SEV_RE.readings } }],
  ["RH", "RH EXCEEDED 100%", 5, {
    freq: { re: SEV_RE.readings },
    mag: { re: SEV_RE.rhMax },
  }],
  ["Wind", "SUSTAINED WIND EXCEEDED GUST", 6, {
    freq: { re: SEV_RE.readings },
    mag: { re: SEV_RE.peakKmh },
  }],
  ["Precip", "SILENT RAIN GAUGES (\u22656 CONSECUTIVE NEIGHBOUR RAIN HOURS)", 7, {
    dur: { re: SEV_RE.silentHours },
    freq: { re: SEV_RE.neighbourZero },
  }],
  ["Precip", "SILENT RAIN GAUGES (SILENT \u226560% OF NEIGHBOUR RAIN HOURS)", 8, {
    freq: { re: SEV_RE.silentZero },
  }],
  ["Precip", "RAIN GAUGES MISSING NEIGHBOUR RAIN", 7, {
    noOngoing: true,
    noSpan: true,
  }],
  ["Precip", "PRECIPITATION RECORDED WHILE RH WAS BELOW 10%", 8, {
    freq: { re: SEV_RE.hours },
    mag: { re: SEV_RE.rainMm },
  }],
  ["Precip", "PRECIPITATION RECORDED WHILE RH WAS 10\u201325%", 9, {
    freq: { re: SEV_RE.hours },
    mag: { re: SEV_RE.rainMm },
  }],
  ["Wind", "LOW WIND SPEED DAYS (<1 KM/H FOR \u226590% OF DAY)", 10, {
    noOngoing: true,
    noSpan: true,
  }],
  ["RH", "RH CHANGED >50%/H, OR \u226520%/H DECOUPLED FROM TEMPERATURE AND WIND", 11, {
    freq: { re: SEV_RE.shifts },
    mag: { re: SEV_RE.rhPeak, abs: true },
  }],
  ["RH", "RH BELOW 10%", 12, {
    freq: { re: SEV_RE.readings },
    mag: { re: SEV_RE.rhMin, invert: true },
  }],
  ["Temp", "TEMPERATURE CHANGED >5\u00b0C/H, UNCORRELATED WITH RH", 13, {
    freq: { re: SEV_RE.changes },
    mag: { re: SEV_RE.tempPeak, abs: true },
  }],
  ["RH", "CONSTANT RH", 14, {
    dur: { re: SEV_RE.forHours },
    dry: SEV_RE.dryPersist,
  }],
  ["Temp", "CONSTANT TEMPERATURE", 15, { dur: { re: SEV_RE.forHours } }],
  ["Wind", "DAILY DIRECTION CONCENTRATION", 16, {
    noOngoing: true,
    noSpan: true,
  }],
  ["Wind", "GUSTS EXCEEDED 80 KM/H", 18, {
    mag: { re: SEV_RE.leadKmh },
    freq: { re: SEV_RE.parenReadings },
  }],
  ["Wind", "SUSTAINED WIND EXCEEDED 60 KM/H", 19, {
    mag: { re: SEV_RE.leadKmh },
    freq: { re: SEV_RE.parenReadings },
  }],
  ["Temp", "TEMPERATURE EXCEEDED 35\u00b0C", 20, {
    mag: { re: SEV_RE.leadTemp, abs: true },
  }],
  ["Temp", "TEMPERATURE DROPPED BELOW -35\u00b0C", 20, {
    mag: { re: SEV_RE.leadTemp, abs: true },
  }],
  ["Precip", "HIGH PRECIPITATION", 21, { mag: { re: SEV_RE.leadMmh } }],
  ["Temp", "EXTREME VALUES", 23, { mag: { re: SEV_RE.parenTemp, abs: true } }],
  ["Wind", "WIND SPEED OUTLIERS", 24, { mag: { re: SEV_RE.leadKmh } }],
  ["Wind", "GUST OUTLIERS", 24, { mag: { re: SEV_RE.leadKmh } }],
];

function severityKey(area, section) {
  return String(area || "") + "\u0000" + sectionId(section);
}

const SEVERITY_RANKS = new Map();
const SEVERITY_RULES = new Map();

for (const [area, section, rank, rules] of SEVERITY_CATEGORIES) {
  const key = severityKey(area, section);
  SEVERITY_RANKS.set(key, rank);
  SEVERITY_RULES.set(key, rules || {});
}

function severityRankGap() {
  const ranks = Array.from(new Set(Array.from(SEVERITY_RANKS.values()))).sort(
    (a, b) => a - b
  );
  let gap = Infinity;
  for (let i = 1; i < ranks.length; i++) {
    gap = Math.min(gap, ranks[i] - ranks[i - 1]);
  }
  return ranks.length > 1 ? gap : Infinity;
}

function severityScaleOk() {
  return severityRankGap() * SEVERITY_CATEGORY_STEP > SEVERITY_MAX_MODIFIER;
}

if (!severityScaleOk()) {
  console.warn("severity modifiers can reorder categories");
}

function severityRank(area, section) {
  const hit = SEVERITY_RANKS.get(severityKey(area, section));
  if (hit !== undefined) return hit;
  const fallback = SEVERITY_AREA_DEFAULT_RANK[area];
  return fallback === undefined ? SEVERITY_DEFAULT_RANK : fallback;
}

function severityBase(area, section) {
  return (SEVERITY_RANK_FLOOR - severityRank(area, section)) * SEVERITY_CATEGORY_STEP;
}

function readMetric(text, rule) {
  if (!rule || !rule.re) return null;
  const m = rule.re.exec(text);
  if (!m) return null;
  const v = Number(m[rule.index || 1]);
  if (!isFinite(v)) return null;
  if (rule.abs) return Math.abs(v);
  return rule.invert ? -v : v;
}

function bracketSpanHours(when) {
  if (!when) return null;
  const now = Date.now();
  const year = new Date(now).getUTCFullYear();
  let lo = null;
  let hi = null;
  let m;
  BRACKET_STAMP_RE.lastIndex = 0;
  while ((m = BRACKET_STAMP_RE.exec(when)) !== null) {
    const mon = MONTH_INDEX[m[1]];
    if (mon === undefined) continue;
    const day = Number(m[2]);
    const hh = m[3] ? Number(m[3]) : 0;
    const mm = m[4] ? Number(m[4]) : 0;
    let ms = Date.UTC(year, mon, day, hh, mm);
    if (ms > now + STAMP_FUTURE_SLACK_MS) ms = Date.UTC(year - 1, mon, day, hh, mm);
    if (lo === null || ms < lo) lo = ms;
    if (hi === null || ms > hi) hi = ms;
  }
  if (lo === null || hi === null || hi <= lo) return null;
  return (hi - lo) / 3600000;
}

function severityMetrics(f) {
  const rules = SEVERITY_RULES.get(severityKey(f.area, f.section)) || {};
  const detail = String(f.detail || "");
  const out = {
    dur: readMetric(detail, rules.dur),
    mag: readMetric(detail, rules.mag),
    freq: readMetric(detail, rules.freq),
    dry: !!(rules.dry && rules.dry.test(detail)),
  };
  if (out.dur === null && !rules.noSpan) out.dur = bracketSpanHours(f.when);
  return out;
}

const SEVERITY_METRIC_KEYS = ["dur", "mag", "freq"];

function severityUnit(v, range) {
  if (v === null || !range) return 0;
  const lo = range[0];
  const hi = range[1];
  if (!(hi > lo)) return 0;
  return (v - lo) / (hi - lo);
}

function applySeverity(findings) {
  const groups = new Map();
  for (const f of findings) {
    const key = severityKey(f.area, f.section);
    const metrics = severityMetrics(f);
    f._severityMetrics = metrics;
    let g = groups.get(key);
    if (!g) {
      g = { dur: null, mag: null, freq: null };
      groups.set(key, g);
    }
    for (const k of SEVERITY_METRIC_KEYS) {
      const v = metrics[k];
      if (v === null || !isFinite(v)) continue;
      if (!g[k]) g[k] = [v, v];
      else {
        g[k][0] = Math.min(g[k][0], v);
        g[k][1] = Math.max(g[k][1], v);
      }
    }
  }

  for (const f of findings) {
    const g = groups.get(severityKey(f.area, f.section)) || {};
    const m = f._severityMetrics;
    let score = severityBase(f.area, f.section);
    score += SEVERITY_DURATION_WEIGHT * severityUnit(m.dur, g.dur);
    score += SEVERITY_MAGNITUDE_WEIGHT * severityUnit(m.mag, g.mag);
    score += SEVERITY_FREQUENCY_WEIGHT * severityUnit(m.freq, g.freq);
    const rules = SEVERITY_RULES.get(severityKey(f.area, f.section)) || {};
    if (f.ongoing && !rules.noOngoing) score += SEVERITY_ONGOING_BONUS;
    if (m.dry) score += SEVERITY_DRY_PERSIST_BONUS;
    f.severity = score;
  }

  for (const f of findings) {
    if (f.area !== DATA_AREA || !isDataSection(f.section)) continue;
    f.severity =
      severityBase(f.area, f.section) +
      missingHours(f) +
      (MISSING_OUTAGE_RE.test(String(f.detail || "")) ? DATA_OUTAGE_TIEBREAK : 0);
  }

  return findings;
}

function ovSeverity(f) {
  return typeof f.severity === "number" && isFinite(f.severity) ? f.severity : 0;
}

function ensureOverviewStyles() {
  if (document.getElementById("wx-overview-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-overview-styles";
  st.textContent = [
    ".wx-ov-shell{display:flex;flex-direction:column;min-height:320px;}",
    ".wx-ov-chart{flex:0 0 auto;background:var(--surface);overflow:hidden;",
    "border:1px solid var(--line);border-radius:var(--radius);padding:12px;",
    "box-shadow:none;margin-bottom:10px;}",
    ".wx-ov-wrap{flex:0 1 auto;min-height:0;overflow:auto;",
    "background:var(--surface);border:1px solid var(--line);",
    "border-radius:var(--radius);box-shadow:none;}",
    ".wx-ov-table{width:100%;border-collapse:separate;border-spacing:0;}",
    ".wx-ov-table th{position:sticky;top:0;z-index:1;padding:7px 12px;",
    "text-align:left;font-size:12px;font-weight:700;",
    "color:var(--text-muted);background:var(--bg);",
    "white-space:nowrap;cursor:pointer;user-select:none;",
    "border-bottom:1px solid var(--line);}",
    ".wx-ov-table th:hover{color:var(--text);}",
    ".wx-ov-table th .a{margin-left:5px;color:var(--accent);}",
    ".wx-ov-table td{padding:5px 12px;vertical-align:top;",
    "border-top:1px solid var(--grid);}",
    ".wx-ov-mark{display:inline-block;box-sizing:border-box;margin-right:7px;",
    "vertical-align:-1px;border:1px solid transparent;}",
    ".wx-ov-mark.dot{width:8px;height:8px;border-radius:50%;margin-left:2.5px;margin-right:9.5px;}",
    ".wx-ov-mark.bar{width:13px;height:8px;border-radius:2px;}",
    ".wx-ov-table tbody tr:first-child td{border-top:none;}",
    ".wx-ov-row{cursor:pointer;}",
    ".wx-ov-row:hover td{background:var(--bg);}",
    ".wx-ov-row.sel td{background:var(--selected);}",
    ".wx-ov-sensor{font-size:12px;font-weight:700;",
    "color:var(--text-muted);white-space:nowrap;}",
    ".wx-ov-name{font-size:12px;font-weight:700;",
    "color:var(--text);white-space:nowrap;}",
    ".wx-ov-type{font-size:12px;color:var(--text-muted);}",
    ".wx-ov-detail{font-size:12px;color:var(--text);line-height:1.35;}",
    ".wx-ov-detail b{font-weight:400;}",
    ".wx-ov-when{font-size:12px;color:var(--text-muted);white-space:nowrap;}",
    ".wx-ov-sect td{padding-top:4px;padding-bottom:4px;line-height:16px;",
    "vertical-align:baseline;}",
    ".wx-ov-sect .wx-ov-detail{width:100%;}",
    ".wx-ov-sect .wx-ov-group td{position:sticky;top:0;z-index:2;",
    "padding-top:2px;padding-bottom:2px;font-size:12px;font-weight:700;",
    "color:var(--text);",
    "background:var(--hover);border-top:1px solid var(--line);",
    "border-bottom:1px solid var(--line);}",
    ".wx-ov-table tbody tr.wx-ov-group:first-child td{border-top:none;}",
    ".wx-ov-sect .wx-ov-group + tr td{border-top:none;}",
    ".wx-ov-sect .wx-ov-sub td{padding-top:3px;padding-bottom:3px;",
    "font-size:12px;font-weight:400;",
    "color:var(--text-muted);background:var(--bg);}",
    ".wx-ov-sect .wx-ov-none td{padding-top:5px;padding-bottom:5px;",
    "font-size:12px;font-weight:400;",
    "color:var(--text-muted);}",
    ".wx-ov-sect .wx-ov-more td{padding:3px 12px 6px;border-top:none;}",
    ".wx-ov-more-btn{all:unset;box-sizing:border-box;display:inline-flex;",
    "align-items:center;gap:5px;margin-left:-7px;padding:1px 9px 1px 6px;",
    "font-family:inherit;font-size:12px;font-weight:400;",
    "line-height:16px;color:var(--text-muted);cursor:pointer;",
    "border:1px solid transparent;border-radius:var(--radius);",
    "transition:color .12s ease,border-color .12s ease,background-color .12s ease;}",
    ".wx-ov-more-btn:hover{color:var(--text);background:var(--bg);",
    "border-color:var(--line);}",
    ".wx-ov-more-btn:focus-visible{outline:2px solid var(--focus);",
    "outline-offset:1px;}",
    ".wx-ov-more-btn svg{width:9px;height:9px;flex:0 0 auto;fill:none;",
    "stroke:currentColor;stroke-width:1.6;stroke-linecap:round;",
    "stroke-linejoin:round;transition:transform .15s ease;}",
    ".wx-ov-more-btn[aria-expanded=\"true\"] svg{transform:rotate(180deg);}",
    "@media (max-width:768px){.wx-ov-sect .wx-ov-more td{padding:4px 8px 8px;}",
    ".wx-ov-more-btn{min-height:30px;font-size:12px;padding:4px 10px 4px 7px;}}",
    "@media (max-width:768px){.wx-ov-chart{padding:8px;}",
    ".wx-ov-table th,.wx-ov-table td{padding:5px 8px;}}",
  ].join("");
  document.head.appendChild(st);
}

function ovText(tag, className, txt) {
  const n = el(tag, className);
  n.textContent = txt == null ? "" : String(txt);
  return n;
}

const EXTREME_SECTION = "EXTREME VALUES";

const EXTREME_PREFIX_RE = /^(Highest|Lowest)\b/;

const SENSOR_COLUMNS = ["Station", "Alert", "Time"];

const TAB_COLUMNS = ["Station", "Alert", "Type", "Time"];

const OVERVIEW_CELLS = {
  Sensor: (f) => ovText("td", "wx-ov-sensor", f.area),
  Station: (f) => ovText("td", "wx-ov-name", f.station),
  Alert: (f) => ovDetailCell(ovDetail(f)),
  Type: (f) => ovText("td", "wx-ov-type", f.section),
  Time: (f) => ovText("td", "wx-ov-when", ovWhen(f)),
};

const OVERVIEW_PLOT_MAX = 420;

const OVERVIEW_PLOT_MIN = 220;

const OVERVIEW_PLOT_SHARE = 0.5;

const PANEL_CHROME = 96;

const OVERVIEW_SORTS = {
  Sensor: (a, b) => ovAreaRank(a) - ovAreaRank(b),
  Type: (a, b) => String(a.section || "").localeCompare(String(b.section || "")),
  Alert: (a, b) => ovDetail(a).localeCompare(ovDetail(b)),
  Time: (a, b) => ovStamp(a) - ovStamp(b),
};

const OVERVIEW_BLANK = {
  Type: (f) => !f.section,
  Time: (f) => f.at === null || f.at === undefined,
};

const AREA_RANK = new Map(INSIGHT_SOURCES.map((s, i) => [s[2], i]));

const AREA_ORDER = INSIGHT_SOURCES.map((s) => s[2]);

const SENSOR_EMPTY_TEXT = "No alerts";

const SENSOR_MISSING_TEXT = "Not available";

const SENSOR_SORTS = {
  Station: (a, b) =>
    String(a.station || "").localeCompare(String(b.station || "")),
  Alert: (a, b) => ovDetail(a).localeCompare(ovDetail(b)),
  Time: (a, b) => ovStamp(a) - ovStamp(b),
};

function ovAreaRank(f) {
  const i = AREA_RANK.get(f.area);
  return i === undefined ? AREA_RANK.size : i;
}

function ovStamp(f) {
  return f.at === null || f.at === undefined ? 0 : f.at;
}

function ovWhen(f) {
  return String(f.when || "").trim();
}

const OV_KEY_VALUE_RE = new RegExp(
  "(?<![\\w.<>\u2264\u2265\u00b1/])" +
  "(?<!(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) )" +
  "[+\\-\u2212]?\\d+(?:\\.\\d+)?" +
  "(?:\\s?[\u2013-]\\s?\\d+(?:\\.\\d+)?)?" +
  "(?:\\s?(?:%\\/h|\u00b0C\\/h|km\\/h|mm\\/h|mm|\u00b0C|%|\u00b0|V|h|\u00d7)(?![A-Za-z]))?",
  "g"
);

function ovDetailCell(text) {
  const cell = el("td", "wx-ov-detail");
  const str = text == null ? "" : String(text);
  let at = 0;
  for (const m of str.matchAll(OV_KEY_VALUE_RE)) {
    if (m.index > at) cell.appendChild(document.createTextNode(str.slice(at, m.index)));
    const b = document.createElement("b");
    b.textContent = m[0];
    cell.appendChild(b);
    at = m.index + m[0].length;
  }
  if (at < str.length) cell.appendChild(document.createTextNode(str.slice(at)));
  return cell;
}

function ovDetail(f) {
  const text = String(f.detail || "");
  if (sectionId(f.section) === EXTREME_SECTION && EXTREME_PREFIX_RE.test(text)) {
    return text.replace(EXTREME_PREFIX_RE, "$1 in window");
  }
  return text;
}

function chartPanel() {
  const panel = el("div", "wx-ov-chart");
  panel.style.display = "none";
  return panel;
}

function tabPanel(grid) {
  const panel = chartPanel();
  if (grid) {
    grid._wxPanel = panel;
    panel._wxGrid = grid;
  }
  return panel;
}

function releasePanelState(panel) {
  if (typeof panel._wxRowWatch === "function") {
    try { panel._wxRowWatch(); } catch (e) {}
  }
  panel._wxRowWatch = null;
  panel._wxStation = null;
  panel._wxTab = null;
  panel._wxPick = null;
  if (panel._wxRow) {
    panel._wxRow.classList.remove("sel");
    panel._wxRow = null;
  }
}

function purgeDetail(root, cleanup, selector) {
  if (typeof cleanup === "function") {
    try { cleanup(); } catch (e) {}
    drainGlPool();
    return;
  }
  for (const pd of root.querySelectorAll(selector)) {
    try { Plotly.purge(pd); } catch (e) {}
  }
  drainGlPool();
}

function dropOverviewGhost(panel) {
  const ghost = panel._wxGhost;
  if (!ghost) return;
  panel._wxGhost = null;
  panel.classList.remove("wx-ghosting");
  panel.style.minHeight = "";
  purgeDetail(ghost.node, ghost.cleanup, ".wx-detail-plot-ghost");
  if (ghost.node.parentNode) ghost.node.parentNode.removeChild(ghost.node);
}

function dimGhostNow(ghost) {
  if (!ghost) return;
  const inner = ghost.querySelector(".wx-detail-ghost-in");
  if (inner) {
    inner.style.animation = "none";
    inner.style.opacity = "0.45";
  }
  const spin = ghost.querySelector(":scope > .wx-plot-wait");
  if (spin) {
    spin.style.animation = "none";
    spin.style.opacity = "1";
  }
}

function ghostOverviewChart(panel, dim) {
  releasePanelState(panel);
  const cleanup = panel._wxCleanup;
  panel._wxCleanup = null;
  const prior = panel._wxGhost;
  if (prior) {
    const rest = Array.from(panel.childNodes).filter((n) => n !== prior.node);
    const scrap = el("div");
    for (const n of rest) scrap.appendChild(n);
    purgeDetail(scrap, cleanup, ".wx-detail-plot");
    if (dim) dimGhostNow(prior.node);
    return;
  }
  ensureStaleStyles();
  const cs = window.getComputedStyle(panel);
  const padTop = parseFloat(cs.paddingTop) || 0;
  const padBottom = parseFloat(cs.paddingBottom) || 0;
  const room = Math.max(0, Math.round(panel.clientHeight - padTop - padBottom));
  const ghost = el("div", "wx-detail-ghost");
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.padding = cs.padding;
  const inner = el("div", "wx-detail-ghost-in");
  while (panel.firstChild) inner.appendChild(panel.firstChild);
  for (const pd of inner.querySelectorAll(".wx-detail-plot")) {
    pd.classList.remove("wx-detail-plot");
    pd.classList.add("wx-detail-plot-ghost");
  }
  ghost.appendChild(inner);
  const spin = el("div", "wx-plot-wait");
  spin.appendChild(el("div", "wx-plot-spin"));
  ghost.appendChild(spin);
  if (dim) dimGhostNow(ghost);
  panel._wxGhost = { node: ghost, cleanup: cleanup };
  panel.classList.add("wx-ghosting");
  if (room) panel.style.minHeight = room + "px";
}

function resetOverviewChart(panel) {
  dropOverviewGhost(panel);
  releasePanelState(panel);
  purgeDetail(panel, panel._wxCleanup, ".wx-detail-plot");
  panel._wxCleanup = null;
  panel.innerHTML = "";
}

function paneBanner(panel) {
  const pane = panel && panel.closest ? panel.closest(".tab-pane") : null;
  return pane ? pane.querySelector(".wx-insight-shell") : null;
}

function filterRows(shell, station) {
  if (!shell) return;
  const key = station ? neighbourKey(station) : null;
  const old = shell.querySelector("tr.wx-filter-note");
  if (old) old.remove();
  let hits = 0;
  for (const r of shell.querySelectorAll(".wx-ov-row")) {
    const on = !!key && !!r._wxStation && neighbourKey(r._wxStation) === key;
    r.classList.toggle("wx-hit", on);
    if (on) hits++;
  }
  if (key && !hits) {
    const body = shell.querySelector("tbody");
    if (body) {
      const note = spanRow(
        "wx-ov-none wx-hit wx-filter-note",
        alertNote(shell._wxAlertLabel, station),
        SENSOR_COLUMNS.length
      );
      body.insertBefore(note, body.firstChild);
    }
  }
  shell.classList.toggle("wx-filtered", !!key);
}

function filterBanner(panel, station) {
  filterRows(paneBanner(panel), station);
  focusPaneCharts(panel && panel.closest ? panel.closest(".tab-pane") : null, station);
}

function fullHasStation(g, station) {
  const full = g._wxFullFig;
  const key = focusKeyOf(station);
  return !!(full && key && focusFigure(full.data || [], full.layout || {}, key).present);
}

function setRowsAll(g, on) {
  const box = g._wxRowsBox;
  if (!box || typeof box._wxAll !== "function" || box._wxAll() === on) return;
  const btn = box.querySelector("button");
  if (btn) btn.click();
}

function alertNote(label, station) {
  return `No ${label ? label + " " : ""}alerts for ${station} in this window`;
}

function focusPaneCharts(pane, station) {
  if (!pane) return;
  const key = station ? focusKeyOf(station) || null : null;
  if ((pane._wxChartFocus || null) === key) return;
  pane._wxChartFocus = key;
  for (const g of pane.querySelectorAll(".wx-graph")) {
    if (g.closest(".wx-nb-stack, .wx-insight-shell, .wx-ov-chart")) continue;
    if (typeof g._wxFocus !== "function") continue;
    let show = true;
    if (key) {
      show = g._wxHasStation(station);
      if (!show && fullHasStation(g, station)) {
        g._wxFocusOpened = true;
        setRowsAll(g, true);
        show = true;
      }
    } else if (g._wxFocusOpened) {
      g._wxFocusOpened = false;
      setRowsAll(g, false);
    }
    if (g._wxRowsBox) g._wxRowsBox.style.display = key ? "none" : "";
    g._wxFocus(show ? station : null);
    if (typeof g._wxNote === "function") g._wxNote(key && !show ? "No alerts" : null, station);
  }
}

function showFilteredView(shell, target) {
  if (!shell || !shell.classList.contains("wx-filtered")) {
    showPanel(target);
    return;
  }
  const guard = stickyOffset() + PANEL_MARGIN;
  const top = shell.getBoundingClientRect().top;
  const room = window.innerHeight || 0;
  if (top >= guard && target.getBoundingClientRect().bottom <= room) return;
  try {
    window.scrollTo(0, Math.max(0, top + window.scrollY - guard));
  } catch (e) {
    void e;
  }
}

function showDetailView(panel) {
  showFilteredView(paneBanner(panel), panel);
}

function closeOverviewChart(panel, keepGrid) {
  filterBanner(panel, null);
  const token = (panel._wxCloseToken || 0) + 1;
  panel._wxCloseToken = token;
  panel._wxOpenToken = (panel._wxOpenToken || 0) + 1;
  if (panel._wxRow) panel._wxRow.classList.remove("sel");
  panel.style.display = "none";
  panel.style.height = "";
  aimMapAt(null);
  noteRouteStation(null);
  if (typeof panel._wxMapFocus === "function") panel._wxMapFocus();
  const grid = panel._wxGrid;
  if (grid && !keepGrid) {
    grid._wxYPushed = false;
    const cleared =
      typeof grid._wxClearFilter === "function" && grid._wxClearFilter();
    if (!cleared && typeof grid._wxRefresh === "function") grid._wxRefresh();
  }
  if (grid && typeof grid._wxAwaitDetail === "function") grid._wxAwaitDetail(false);
  if (grid && typeof grid._wxMapSync === "function") grid._wxMapSync();
  afterPaint().then(() => {
    if (panel._wxCloseToken !== token || panel.style.display !== "none") return;
    resetOverviewChart(panel);
  });
}

function detailPlotMax() {
  return Math.round(OVERVIEW_PLOT_MAX * heightScale());
}

function overviewPlotCap(panel) {
  const shell = panel.parentNode;
  if (!shell || !shell.classList.contains("wx-ov-shell")) {
    return detailPlotMax();
  }
  const room = shell.clientHeight;
  if (!room) return detailPlotMax();
  return Math.max(
    OVERVIEW_PLOT_MIN,
    Math.min(detailPlotMax(), Math.round(room * OVERVIEW_PLOT_SHARE))
  );
}

const PANEL_MARGIN = 12;

function navOffset() {
  const nav = document.getElementById("wx-nav");
  if (!nav) return 0;
  const pos = getComputedStyle(nav).position;
  if (pos !== "sticky" && pos !== "fixed") return 0;
  return Math.round(nav.getBoundingClientRect().height);
}

function tabBarOffset() {
  const bar = $main ? $main.querySelector(":scope > .al-tabs") : null;
  if (!bar || !bar.isConnected) return 0;
  const pos = getComputedStyle(bar).position;
  if (pos !== "sticky" && pos !== "fixed") return 0;
  return Math.round(bar.getBoundingClientRect().height);
}

function stickyOffset() {
  return navOffset() + tabBarOffset();
}

function syncNavOffset() {
  try {
    document.documentElement.style.setProperty("--wx-nav-h", navOffset() + "px");
  } catch (e) {
    void e;
  }
}

function watchNavOffset() {
  syncNavOffset();
  const nav = document.getElementById("wx-nav");
  if (nav && typeof ResizeObserver === "function") {
    try {
      new ResizeObserver(syncNavOffset).observe(nav);
    } catch (e) {
      void e;
    }
  }
  window.addEventListener("resize", syncNavOffset, { passive: true });
}

function scrollPageTop() {
  try {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  } catch (e) {
    try {
      window.scrollTo(0, 0);
    } catch (err) {
      void err;
    }
  }
}

function focusTarget(pane) {
  if (!pane) return null;
  const panel = pane.querySelector(".wx-ov-chart");
  if (panel && panel.style.display !== "none" && panel._wxStation) {
    const shell = paneBanner(panel);
    return shell && shell.classList.contains("wx-filtered") ? shell : panel;
  }
  const stack = pane.querySelector(".wx-data-stack");
  if (stack && typeof stack._wxDataPicked === "function" && stack._wxDataPicked()) {
    const shell = pane.querySelector(".wx-insight-shell");
    return shell && shell.classList.contains("wx-filtered")
      ? shell
      : stack.querySelector(".wx-nb-main > :first-child");
  }
  return null;
}

function viewingDetail() {
  const target = focusTarget(activePane());
  if (!target) return false;
  return target.getBoundingClientRect().top <= stickyOffset() + PANEL_MARGIN + 4;
}

let _alignDetail = false;

let _detailMode = false;

function leaveDetailMode() {
  _detailMode = false;
  _alignDetail = false;
  scrollPageTop();
}

function alignDetail(pane, last) {
  if (!_alignDetail) return;
  const target = focusTarget(pane);
  if (!target) {
    if (!last) return;
    _alignDetail = false;
    scrollPageTop();
    return;
  }
  _alignDetail = false;
  const top =
    target.getBoundingClientRect().top + window.scrollY - stickyOffset() - PANEL_MARGIN;
  try {
    window.scrollTo(0, Math.max(0, top));
  } catch (e) {
    void e;
  }
}

function openTabByUser(tabId) {
  _dataPick = null;
  const fresh = tabId !== state.activeTab;
  cancelPrefetch();
  if (fresh) {
    const here = state.activeTab;
    const holding = CARRY_TABS.has(here) || (here === DATA_TAB && !!focusTarget(activePane()));
    if (holding) _detailMode = viewingDetail();
  }
  const keep = fresh && _detailMode;
  _alignDetail = keep;
  if (fresh && !keep) scrollPageTop();
  renderTab(tabId);
}

function panelInView(panel) {
  const rect = panel.getBoundingClientRect();
  const room = window.innerHeight || 0;
  const guard = stickyOffset() + PANEL_MARGIN;
  return rect.top >= guard && rect.bottom <= room;
}

function showPanel(panel) {
  if (panelInView(panel)) return;
  const rect = panel.getBoundingClientRect();
  const guard = stickyOffset() + PANEL_MARGIN;
  const top = rect.top + window.scrollY - guard;
  try {
    window.scrollTo(0, Math.max(0, top));
  } catch (e) {
    void e;
  }
}

function revealRow(row) {
  const wrap = row.closest ? row.closest(".wx-ov-wrap") : null;
  if (!wrap) return;
  const head = wrap.querySelector("thead");
  const group = wrap.querySelector(".wx-ov-group");
  const box = wrap.getBoundingClientRect();
  const seen = row.getBoundingClientRect();
  const top =
    box.top +
    (head ? head.getBoundingClientRect().height : 0) +
    (group ? group.getBoundingClientRect().height : 0);
  if (seen.top < top) wrap.scrollTop -= top - seen.top;
  else if (seen.bottom > box.bottom) wrap.scrollTop += seen.bottom - box.bottom;
}

function watchRowVisible(panel, row) {
  if (typeof ResizeObserver !== "function") return;
  let raf = 0;
  const run = () => {
    raf = 0;
    if (panel._wxRow !== row || !row.isConnected) return;
    revealRow(row);
  };
  const obs = new ResizeObserver(() => {
    if (raf) return;
    raf = requestAnimationFrame(run);
  });
  try {
    obs.observe(panel);
  } catch (e) {
    return;
  }
  panel._wxRowWatch = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    try { obs.disconnect(); } catch (e) {}
  };
}

function aimMapAt(station) {
  if (_sharedNeighbourMap) _sharedNeighbourMap.aim(station || null);
}

function openStationChart(panel, station, tabId) {
  if (!panel || !station) return;
  if (panel.style.display !== "none" && panel._wxStation === station) {
    closeDetailByUser(panel);
    return;
  }
  openOverviewChart(panel, { station: station, tab: tabId || null }, null);
}

function toggleOverviewChart(panel, f, row) {
  if (panel.style.display !== "none" && panel._wxRow === row) {
    closeDetailByUser(panel);
    return;
  }
  openOverviewChart(panel, f, row);
}

function detailSpacer() {
  const wrap = el("div", "wx-detail-control wx-detail-spacer");
  wrap.setAttribute("aria-hidden", "true");
  wrap.appendChild(el("label", null, "\u00a0"));
  const sel = document.createElement("select");
  sel.className = "wx-detail-select";
  sel.tabIndex = -1;
  wrap.appendChild(sel);
  return wrap;
}

function holdHeightFor(panel) {
  const cap = overviewPlotCap(panel);
  if (_detailRef && typeof _detailRef.plotHeight === "function") {
    return _detailRef.plotHeight(cap, state.hours);
  }
  return cap;
}

function openOverviewChart(panel, f, row, pick, view, restore) {
  ensureOverviewStyles();
  ensureDetailStyles();
  const openToken = (panel._wxOpenToken || 0) + 1;
  panel._wxOpenToken = openToken;
  const wasOpen = panel.style.display !== "none";
  const ghostable =
    wasOpen && !restore && !isMobile() && f.tab !== DATA_TAB &&
    (!!panel._wxGhost || !!panelPlot(panel));
  if (ghostable) ghostOverviewChart(panel, !panelInView(panel));
  else resetOverviewChart(panel);
  panel.style.display = "";
  aimMapAt(f.station);
  panel._wxRow = row || null;
  panel._wxStation = f.station || null;
  panel._wxTab = f.tab || null;
  noteRouteStation(f.tab === DATA_TAB ? null : f.station);
  filterBanner(panel, f.tab === DATA_TAB ? null : f.station);
  if (row && typeof row._wxReveal === "function") row._wxReveal();
  if (row) row.classList.add("sel");
  if (typeof panel._wxMapFocus === "function") panel._wxMapFocus();

  if (!wasOpen) {
    panel.style.height = "";
  }

  const fold = f.tab !== DATA_TAB && !isMobile();
  const head = el("div", fold ? "wx-detail-head wx-detail-controls" : "wx-detail-head");
  const title = el("span", "t");
  title.textContent = f.station;
  const close = el("button", fold ? "wx-detail-close" : null, "Close");
  close.type = "button";
  close.addEventListener("click", () => {
    closeDetailByUser(panel);
    leaveDetailMode();
  });
  head.appendChild(title);
  if (fold) head.appendChild(detailSpacer());
  head.appendChild(close);

  const body = el("div", "wx-detail-body");
  const loading = el("div", fold ? "al-loading wx-detail-hold" : "al-loading");
  loading.appendChild(el("div", "spinner"));
  loading.appendChild(el("span", null, "Loading\u2026"));
  body.appendChild(loading);

  panel.appendChild(head);
  panel.appendChild(body);
  if (panel._wxGhost) panel.appendChild(panel._wxGhost.node);
  if (fold) loading.style.height = holdHeightFor(panel) + "px";
  if (row) {
    watchRowVisible(panel, row);
    requestAnimationFrame(() => {
      if (panel._wxRow !== row) return;
      revealRow(row);
      if (!restore) showDetailView(panel);
    });
  } else if (!restore) {
    requestAnimationFrame(() => {
      if (panel._wxRow === null) showDetailView(panel);
    });
  }

  if (f.tab === DATA_TAB) {
    mountGantt(panel, body, f, row);
    return;
  }

  const mapGrid = panel._wxGrid;
  if (mapGrid && typeof mapGrid._wxMapSync === "function") mapGrid._wxMapSync();

  const opts = detailOpts(f.station, f.tab);
  opts.maxHeight = () => overviewPlotCap(panel);
  opts.hold = !!restore;
  opts.gate = () => {
    const grid = panel._wxGrid;
    return grid && typeof grid._wxReady === "function" ? grid._wxReady() : null;
  };
  opts.onFit = () => {
    const grid = panel._wxGrid;
    if (!grid) return;
    if (typeof grid._wxAwaitDetail === "function") grid._wxAwaitDetail(false);
    if (typeof grid._wxRefit === "function") grid._wxRefit();
  };
  opts.onHistorical = (info) => {
    const grid = panel._wxGrid;
    if (grid && typeof grid._wxHistorical === "function") grid._wxHistorical(info);
  };
  opts.foldHead = fold;
  opts.pick = pick || null;
  opts.view = view || null;
  opts.shareY = (col, base, xrange) => {
    const grid = panel._wxGrid;
    return grid && typeof grid._wxShareY === "function"
      ? grid._wxShareY(col, base, xrange)
      : null;
  };
  detailModule()
    .then((m) => {
      if (panel._wxOpenToken !== openToken) return null;
      if (fold && loading.isConnected && typeof m.plotHeight === "function") {
        loading.style.height = m.plotHeight(opts.maxHeight, opts.hours) + "px";
      }
      return m.mount(panel, opts);
    })
    .then(() => {
      if (panel._wxOpenToken !== openToken) return;
      dropOverviewGhost(panel);
      if (_stalePane && _mountHold) {
        const held = panel._wxGrid;
        if (held) {
          mountWithin(held);
          if (typeof held._wxAwaitDetail === "function") held._wxAwaitDetail(false);
          if (typeof held._wxRefresh === "function") held._wxRefresh();
        }
        drainMounts();
      }
      wirePanelHover(panel);
      wireHoverReach(panelPlot(panel));
      const grid = panel._wxGrid;
      if (grid) {
        requestAnimationFrame(() => {
          if (panel._wxOpenToken !== openToken) return;
          if (typeof grid._wxAwaitDetail === "function") grid._wxAwaitDetail(false);
          if (
            typeof grid._wxNeighbourSync === "function" &&
            grid._wxNeighbourSync()
          ) {
            return;
          }
          if (typeof grid._wxMapSync === "function") grid._wxMapSync();
          if (typeof grid._wxRefresh === "function") grid._wxRefresh();
        });
      }
      if (panel._wxRow !== (row || null)) return;
      if (!row && restore) return;
      requestAnimationFrame(() => {
        if (panel._wxRow !== (row || null)) return;
        if (row) revealRow(row);
        if (!restore) showDetailView(panel);
      });
    })
    .catch((e) => {
      console.warn("detail module failed", e);
      if (panel._wxOpenToken !== openToken) return;
      dropOverviewGhost(panel);
      const held = panel._wxGrid;
      if (held && typeof held._wxAwaitDetail === "function") {
        held._wxAwaitDetail(false);
        if (typeof held._wxRefresh === "function") held._wxRefresh();
      }
      if (!panel.isConnected) return;
      body.innerHTML = "";
      body.appendChild(
        el("div", "wx-detail-msg", "Could not load the station chart.")
      );
    });
}

const GANTT_TAG_RE = /<[^>]*>/g;

const GANTT_PCT_RE = /\s+\(\d+%\)$/;

const GANTT_NC_SEP = " \u2715 ";

const GANTT_SUB_PREFIX = "\u2514";

const GANTT_ROW_PX = 40;

const GANTT_PANEL_PAD = 84;

const GANTT_PANEL_MIN = 160;

const GANTT_CLICK_DELAY = 300;

function ganttRowOwners(labels) {
  const owners = [];
  let current = null;
  for (const raw of labels) {
    const text = String(raw == null ? "" : raw).replace(GANTT_TAG_RE, "").trim();
    if (text.indexOf(GANTT_SUB_PREFIX) === 0) {
      owners.push(current);
      continue;
    }
    const nc = text.indexOf(GANTT_NC_SEP);
    if (nc > 0) {
      current = null;
      owners.push(text.slice(0, nc).trim());
      continue;
    }
    current = text.replace(GANTT_PCT_RE, "").trim() || null;
    owners.push(current);
  }
  return owners;
}

function ganttTrace(tr, keep) {
  const ys = tr ? decodeArray(tr.y) : null;
  if (!ys) return null;
  const n = ys.length;
  const picks = [];
  for (let i = 0; i < n; i++) {
    const at = keep.get(Math.round(Number(ys[i])));
    if (at !== undefined) picks.push([i, at]);
  }
  if (!picks.length) return null;
  const out = Object.assign({}, tr);
  out.y = picks.map((p) => p[1]);
  for (const key of ["x", "base", "text", "hovertext", "customdata"]) {
    const arr = decodeArray(tr[key]);
    if (!arr) continue;
    if (arr.length !== n) return null;
    out[key] = picks.map((p) => arr[p[0]]);
  }
  return out;
}

function ganttRows(layout) {
  const ya = layout && layout.yaxis;
  const labels = ya ? decodeArray(ya.ticktext) : null;
  const vals = ya ? decodeArray(ya.tickvals) : null;
  if (!labels || !vals || labels.length !== vals.length) return null;
  return { labels: labels, vals: vals };
}

function ganttRebuild(fig, kept, keepAll, keepData, hidden) {
  const data = [];
  for (const tr of fig.data || []) {
    if (tr && tr.type === "bar") {
      if (hidden && hidden.has(ganttTraceKey(tr))) {
        data.push(Object.assign({}, tr, { visible: "legendonly" }));
        continue;
      }
      const out = ganttTrace(tr, keepAll);
      if (out) data.push(Object.assign(out, { visible: true }));
      continue;
    }
    const out = ganttTrace(tr, keepData);
    if (out) data.push(out);
  }
  const layout = cloneLayout(fig.layout || {});
  const n = kept.length;
  const margin = layout.margin || {};
  layout.yaxis = Object.assign({}, layout.yaxis, {
    tickvals: kept.map((_v, i) => i),
    ticktext: kept,
    range: [Math.max(n, 1) - 0.5, -0.5],
    autorange: false,
    automargin: true,
  });
  layout.height = Math.max(
    GANTT_PANEL_MIN,
    n * GANTT_ROW_PX + (Number(margin.t) || 0) + (Number(margin.b) || 0)
  );
  return { data: data, layout: layout };
}

function ganttForStation(fig, station) {
  const rows = fig && Array.isArray(fig.data) ? ganttRows(fig.layout) : null;
  if (!rows) return null;
  const want = neighbourKey(station);
  const owners = ganttRowOwners(rows.labels);
  const kept = [];
  const keep = new Map();
  owners.forEach((owner, i) => {
    if (!owner || neighbourKey(owner) !== want) return;
    keep.set(Math.round(Number(rows.vals[i])), kept.length);
    kept.push(rows.labels[i]);
  });
  if (!kept.length) return null;
  const out = ganttRebuild(fig, kept, keep, keep, null);
  if (!out.data.some((tr) => tr.type === "bar")) return null;
  delete out.layout.title;
  out.layout.annotations = [];
  out.layout.margin = Object.assign({}, out.layout.margin, { t: 24 });
  out.layout.height = Math.max(GANTT_PANEL_MIN, kept.length * GANTT_ROW_PX + GANTT_PANEL_PAD);
  return out;
}

function ganttTraceKey(tr) {
  return String((tr && (tr.legendgroup || tr.name)) || "");
}

const GANTT_HOVER_STEP_MS = 3600000;

const GANTT_CURSOR_Y = -0.5;

const GANTT_CURSOR_META = "wx-gantt-cursor";

const GANTT_NC_NAME = "Not configured";

const GANTT_OUTAGE_NAME = "Outage";

const GANTT_POINT_KEYS = ["x", "base", "text", "hovertext", "customdata"];

function ganttHoverSpan(layout, bars) {
  const ax = layout && layout.xaxis;
  const range = ax && Array.isArray(ax.range) && ax.range.length === 2 ? ax.range : null;
  if (range) {
    const lo = stampMs(range[0]);
    const hi = stampMs(range[1]);
    if (isFinite(lo) && isFinite(hi) && hi > lo) return [lo, hi];
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (const tr of bars) {
    const base = decodeArray(tr.base) || [];
    const size = decodeArray(tr.x) || [];
    base.forEach((b, i) => {
      const start = stampMs(b);
      if (!isFinite(start)) return;
      lo = Math.min(lo, start);
      hi = Math.max(hi, start + (Number(size[i]) || 0));
    });
  }
  return hi > lo ? [lo, hi] : null;
}

function ganttUnified(fig) {
  const parts = [];
  const rest = [];
  let rank = 0;
  for (const tr of (fig && fig.data) || []) {
    if (!tr) continue;
    if (tr.type !== "bar") {
      rest.push(tr);
      continue;
    }
    rank += 1;
    const quiet = ganttTraceKey(tr) === GANTT_NC_NAME;
    const ys = decodeArray(tr.y);
    if (!ys || !ys.length) {
      rest.push(Object.assign({}, tr, { hoverinfo: quiet ? "skip" : "none" }));
      continue;
    }
    const cols = {};
    for (const key of GANTT_POINT_KEYS) {
      const arr = decodeArray(tr[key]);
      if (arr && arr.length === ys.length) cols[key] = arr;
    }
    const rows = new Map();
    ys.forEach((y, i) => {
      const row = Math.round(Number(y));
      if (!rows.has(row)) rows.set(row, []);
      rows.get(row).push(i);
    });
    const legend = tr.showlegend !== false;
    const order = tr.legendrank === undefined ? rank : tr.legendrank;
    for (const [row, idx] of rows) {
      const part = Object.assign({}, tr, { showlegend: false, legendrank: order });
      part.y = idx.map((i) => ys[i]);
      for (const key of Object.keys(cols)) part[key] = idx.map((i) => cols[key][i]);
      part.hoverinfo = quiet ? "skip" : "none";
      parts.push({ row: row, at: parts.length, legend: legend, tr: part });
    }
  }
  parts.sort((a, b) => a.row - b.row || a.at - b.at);
  const listed = new Set();
  for (const p of parts) {
    const key = ganttTraceKey(p.tr);
    if (!p.legend || listed.has(key)) continue;
    listed.add(key);
    p.tr.showlegend = true;
  }
  const bars = parts.map((p) => p.tr);
  const data = bars.concat(rest);
  const layout = cloneLayout((fig && fig.layout) || {});
  const live = bars.filter((tr) => tr.visible !== "legendonly" && tr.hoverinfo !== "skip");
  const span = live.length ? ganttHoverSpan(layout, live) : null;
  if (span) {
    const xs = [];
    const first = Math.ceil(span[0] / GANTT_HOVER_STEP_MS) * GANTT_HOVER_STEP_MS;
    for (let t = first; t <= span[1]; t += GANTT_HOVER_STEP_MS) xs.push(isoStampMs(t));
    if (xs.length) {
      data.push({
        type: "scatter",
        mode: "lines",
        x: xs,
        y: xs.map(() => GANTT_CURSOR_Y),
        line: { width: 0 },
        hoverinfo: "none",
        meta: GANTT_CURSOR_META,
        showlegend: false,
      });
    }
  }
  layout.hovermode = "x unified";
  layout.xaxis = Object.assign({}, layout.xaxis, { showspikes: false });
  return { data: data, layout: layout };
}

function ganttNothing(base, station) {
  const layout = cloneLayout((base && base.layout) || {});
  delete layout.title;
  layout.showlegend = false;
  layout.annotations = [{
    text: `No missing-data rows for ${station} in this window.`,
    xref: "paper",
    yref: "paper",
    x: 0.5,
    y: 0.5,
    xanchor: "center",
    yanchor: "middle",
    showarrow: false,
    font: { size: 12, color: "#6b6966" },
  }];
  layout.yaxis = Object.assign({}, layout.yaxis, {
    tickvals: [],
    ticktext: [],
    range: [0, 1],
    autorange: false,
    showgrid: false,
    zeroline: false,
    showticklabels: false,
  });
  layout.margin = Object.assign({}, layout.margin, { t: 24 });
  layout.height = GANTT_PANEL_MIN;
  return { data: [], layout: layout };
}

function ganttCompact(base, hidden) {
  if (!base || !hidden.size || !Array.isArray(base.data)) return base;
  const rows = ganttRows(base.layout);
  if (!rows) return base;

  const rowAt = new Map();
  rows.vals.forEach((v, i) => rowAt.set(Math.round(Number(v)), i));
  const owners = ganttRowOwners(rows.labels);

  const dataRows = new Set();
  for (const tr of base.data) {
    if (!tr || tr.type !== "bar" || hidden.has(ganttTraceKey(tr))) continue;
    for (const y of decodeArray(tr.y) || []) {
      const i = rowAt.get(Math.round(Number(y)));
      if (i !== undefined) dataRows.add(i);
    }
  }

  const live = new Set();
  dataRows.forEach((i) => {
    if (owners[i]) live.add(neighbourKey(owners[i]));
  });

  const kept = [];
  const keepAll = new Map();
  const keepData = new Map();
  rows.labels.forEach((label, i) => {
    const text = String(label == null ? "" : label).replace(GANTT_TAG_RE, "").trim();
    const header = text.indexOf(GANTT_SUB_PREFIX) !== 0 && text.indexOf(GANTT_NC_SEP) < 0;
    const hasData = dataRows.has(i);
    if (!hasData && !(header && !!owners[i] && live.has(neighbourKey(owners[i])))) return;
    const y = Math.round(Number(rows.vals[i]));
    keepAll.set(y, kept.length);
    if (hasData) keepData.set(y, kept.length);
    kept.push(label);
  });

  return ganttRebuild(base, kept, keepAll, keepData, hidden);
}

function wholeGantt(fig) {
  const layout = cloneLayout(fig.layout || {});
  delete layout.width;
  layout.autosize = true;
  layout.height = layout.height || 420;
  return { data: fig.data || [], layout: layout };
}

const HOVER_TIP_GAP = 14;

const HOVER_TIP_EDGE = 8;

const HOVER_TIP_GRACE_MS = 90;

const HOVER_ANCHOR_GAP = 16;

const HOVER_RANK_DEFAULT = 1000;

const HOVER_SVG_NS = "http://www.w3.org/2000/svg";

const HOVER_ARROW_PATH = "M0,-5L3.2,4.6L-3.2,4.6Z";

const HOVER_ARROW_STROKE = 1.3;

const HOVER_GLYPH_SIZE = 6;

const HOVER_GLYPH_MIN_R = 2;

const HOVER_GLYPH_MAX_R = 5;

const HOVER_GLYPH_MIN_ALPHA = 0.35;

const HOVER_ALERT_SIZE = 9;

const HOVER_BOX_SPEC = ".2f";

const HOVER_BOX_STATS = [
  ["max", "max"],
  ["uf", "upper fence"],
  ["q3", "q3"],
  ["med", "median"],
  ["mean", "mean"],
  ["q1", "q1"],
  ["lf", "lower fence"],
  ["min", "min"],
];

const HOVER_BARE_TYPES = new Set(["heatmap", "heatmapgl", "histogram2d", "contour"]);

const HOVER_BLANK_SWATCH = { shape: "box", fill: "transparent", edge: "transparent" };

const HOVER_WHITE_RE = /^(white|#fff(fff)?|rgba?\(\s*255\s*,\s*255\s*,\s*255\b.*)$/i;

const HOVER_BREAK_RE = /<br\s*\/?>/i;

const HOVER_EXTRA_RE = /<extra>[\s\S]*?<\/extra>/gi;

const HOVER_TOKEN_RE = /%\{([^}:|]+)(?::([^}|]*))?(?:\|([^}]*))?\}/g;

const HOVER_PATH_RE = /^([A-Za-z_][A-Za-z0-9_.]*)(?:\[(\d+)\])?$/;

const HOVER_NUM_RE = /^(,)?(?:\.(\d+))?([f%])?$/;

const HOVER_BOLD_RE = /<b>/i;

const HOVER_NEG_ZERO_RE = /^-0(?:\.0+)?$/;

const HOVER_ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'" };

const HOVER_ENTITY_RE = /&(amp|lt|gt|quot|#39);/g;

let _hoverTip = null;

function ensureHoverTipStyles() {
  if (document.getElementById("wx-hover-tip-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-hover-tip-styles";
  st.textContent = [
    ".wx-hover-tip{position:fixed;left:0;top:0;z-index:60;display:none;pointer-events:none;",
    "box-sizing:border-box;max-width:320px;max-height:calc(100vh - 16px);overflow:hidden;",
    "padding:7px 9px;background:#fff;border:1px solid var(--line);border-radius:var(--radius);",
    "box-shadow:var(--shadow-float);font-size:12px;line-height:1.4;",
    "color:var(--text);}",
    ".wx-hover-tip.on{display:block;}",
    ".wx-hover-tip .h{font-size:12px;font-weight:700;",
    "color:var(--text-muted);}",
    ".wx-hover-tip .e{display:flex;align-items:flex-start;gap:7px;margin-top:5px;}",
    ".wx-hover-tip .e i{flex:0 0 auto;width:9px;height:9px;margin-top:3px;border-radius:2px;",
    "border:1px solid;box-sizing:border-box;}",
    ".wx-hover-tip .e i.line{height:3px;margin-top:6px;border-radius:2px;}",
    ".wx-hover-tip .e b{font-weight:700;}",
    ".wx-hover-tip .e.bare{display:block;}",
    ".wx-hover-tip .e svg{flex:0 0 auto;width:12px;height:12px;margin-top:1px;overflow:visible;}",
    ".wx-gantt-spike{position:absolute;top:0;left:0;width:0;display:none;pointer-events:none;",
    "z-index:2;border-left:1px dashed var(--text);opacity:.7;}",
    ".wx-gantt-spike.on{display:block;}",
  ].join("");
  document.head.appendChild(st);
}

function hoverTip() {
  ensureHoverTipStyles();
  if (!_hoverTip || !_hoverTip.isConnected) {
    _hoverTip = el("div", "wx-hover-tip");
    document.body.appendChild(_hoverTip);
  }
  return _hoverTip;
}

function hoverText(raw) {
  return String(raw)
    .replace(GANTT_TAG_RE, "")
    .replace(HOVER_ENTITY_RE, (m) => HOVER_ENTITIES[m] || m)
    .trim();
}

function hoverLines(html) {
  const out = [];
  for (const part of String(html == null ? "" : html).split(HOVER_BREAK_RE)) {
    const text = hoverText(part);
    if (text) out.push({ text: text, bold: HOVER_BOLD_RE.test(part) });
  }
  return out;
}

function fillHoverTip(tip, at, entries) {
  tip.innerHTML = "";
  if (at !== null && Number.isFinite(at)) tip.appendChild(el("div", "h", mapTimeLabel(at)));
  for (const entry of entries) {
    const row = el("div", "e");
    const sw = entry.swatch || {};
    if (!entry.swatch) {
      row.classList.add("bare");
    } else if (sw.shape === "glyph") {
      row.appendChild(hoverGlyph(sw));
    } else {
      const mark = el("i", sw.shape === "line" ? "line" : null);
      mark.style.background = sw.fill || "";
      mark.style.borderColor = sw.edge || sw.fill || "";
      row.appendChild(mark);
    }
    const body = el("div");
    entry.lines.forEach((line, i) => {
      if (i) body.appendChild(el("br"));
      if (line.bold) {
        const b = el("b");
        b.textContent = line.text;
        body.appendChild(b);
      } else {
        body.appendChild(document.createTextNode(line.text));
      }
    });
    row.appendChild(body);
    tip.appendChild(row);
  }
}

function pointerOf(e) {
  if (!e) return null;
  if (typeof e.clientX === "number") return { x: e.clientX, y: e.clientY };
  const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
  return t ? { x: t.clientX, y: t.clientY } : null;
}

function boxAnchor(pt) {
  const b = pt && pt.bbox;
  if (!b) return null;
  const x = (Number(b.x0) + Number(b.x1)) / 2;
  const y = (Number(b.y0) + Number(b.y1)) / 2;
  return Number.isFinite(x) && Number.isFinite(y) ? { x: x, y: y } : null;
}

function hoverAnchor(ev) {
  const pts = (ev && ev.points) || [];
  const first = pts[0];
  const xa = first && first.xaxis;
  if (!xa || typeof xa.d2l !== "function" || typeof xa.l2p !== "function") {
    return boxAnchor(first);
  }
  const x = xa._offset + xa.l2p(xa.d2l(first.x));
  if (!Number.isFinite(x)) return null;
  let sum = 0;
  let n = 0;
  for (const pt of pts) {
    const ya = pt && pt.yaxis;
    if (!ya || typeof ya.d2l !== "function" || typeof ya.l2p !== "function") continue;
    if (pt.y === undefined || pt.y === null) continue;
    const v = ya.d2l(pt.y);
    if (!Number.isFinite(v)) continue;
    const py = ya._offset + ya.l2p(v);
    if (!Number.isFinite(py)) continue;
    sum += py;
    n += 1;
  }
  const ya = first.yaxis;
  const y = n ? sum / n : ya ? ya._offset + ya._length / 2 : NaN;
  return Number.isFinite(y) ? { x: x, y: y } : null;
}

function wireHoverTip(pd, build, hooks, opts) {
  const anchored = !!(opts && opts.anchor);
  let showing = false;
  let pointer = null;
  let anchor = null;

  const placeAtPointer = (tip, w, h, vw, vh) => {
    let left = pointer.x + HOVER_TIP_GAP;
    if (left + w > vw - HOVER_TIP_EDGE) left = pointer.x - HOVER_TIP_GAP - w;
    left = Math.max(HOVER_TIP_EDGE, left);
    const top = Math.max(
      HOVER_TIP_EDGE,
      Math.min(vh - h - HOVER_TIP_EDGE, pointer.y - h / 2)
    );
    tip.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
  };

  const placeAtAnchor = (tip, w, h, vw, vh) => {
    const box = pd.getBoundingClientRect();
    const ax = box.left + anchor.x;
    const ay = box.top + anchor.y;
    const right = Math.min(vw - HOVER_TIP_EDGE, box.right);
    const px = pointer ? pointer.x : ax;
    let left = Math.max(ax, px) + HOVER_ANCHOR_GAP;
    if (left + w > right) left = Math.min(ax, px) - HOVER_ANCHOR_GAP - w;
    left = Math.max(HOVER_TIP_EDGE, left);
    const lo = Math.max(HOVER_TIP_EDGE, box.top);
    const hi = Math.min(vh - HOVER_TIP_EDGE, box.bottom) - h;
    let top = ay - h / 2;
    top = hi >= lo
      ? Math.max(lo, Math.min(hi, top))
      : Math.max(HOVER_TIP_EDGE, Math.min(vh - h - HOVER_TIP_EDGE, top));
    tip.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
  };

  const place = () => {
    if (!showing) return;
    if (anchored ? !anchor : !pointer) return;
    const tip = hoverTip();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    if (anchored) placeAtAnchor(tip, w, h, vw, vh);
    else placeAtPointer(tip, w, h, vw, vh);
  };

  const overChart = () => {
    if (!pointer) return false;
    const hit = document.elementFromPoint(pointer.x, pointer.y);
    return !!hit && pd.contains(hit);
  };

  let tracking = false;
  let onScroll = null;
  const track = (on) => {
    if (on === tracking) return;
    tracking = on;
    if (on) window.addEventListener("scroll", onScroll, { passive: true });
    else window.removeEventListener("scroll", onScroll);
  };

  const hide = () => {
    showing = false;
    if (_hoverTip && _hoverTip._wxOwner === pd) _hoverTip.classList.remove("on");
    if (hooks && typeof hooks.hide === "function") hooks.hide();
  };

  let grace = 0;
  const cancelGrace = () => {
    if (!grace) return;
    clearTimeout(grace);
    grace = 0;
  };

  const leave = () => {
    cancelGrace();
    track(false);
    hide();
  };

  const softLeave = () => {
    cancelGrace();
    grace = setTimeout(() => {
      grace = 0;
      leave();
    }, HOVER_TIP_GRACE_MS);
  };

  onScroll = () => {
    if (overChart()) {
      place();
      return;
    }
    leave();
    try {
      if (window.Plotly && Plotly.Fx && typeof Plotly.Fx.unhover === "function") {
        Plotly.Fx.unhover(pd, { target: pd });
      }
    } catch (e) {
      void e;
    }
  };

  pd.on("plotly_hover", (ev) => {
    const at = pointerOf(ev && ev.event) || (pd.matches(":hover") ? pointer : null);
    if (!at) return;
    cancelGrace();
    pointer = at;
    track(true);
    const hit = build(ev);
    const spot = anchored ? hoverAnchor(ev) : null;
    if (!hit || !hit.entries.length || (anchored && !spot)) {
      hide();
      return;
    }
    const tip = hoverTip();
    tip._wxOwner = pd;
    fillHoverTip(tip, hit.at, hit.entries);
    tip.style.borderColor = hit.border || "";
    showing = true;
    tip.classList.add("on");
    anchor = spot;
    place();
    if (hooks && typeof hooks.show === "function") hooks.show(ev, hit);
  });
  pd.on("plotly_unhover", softLeave);
  onPlotLeave(pd, leave);
  pd.addEventListener("mousemove", (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    place();
  });
}

function traceTemplate(tr) {
  if (!tr) return "";
  if (typeof tr.hovertemplate === "string") return tr.hovertemplate;
  if (typeof tr.wxTemplate === "string") return tr.wxTemplate;
  return "";
}

function quietTrace(tr) {
  if (!tr || tr.wxQuiet || tr.hoverinfo === "skip") return tr;
  const out = Object.assign({}, tr, {
    hoverinfo: "none",
    wxQuiet: true,
    wxInfo: tr.hoverinfo || "all",
  });
  if (tr.hovertemplate !== undefined) {
    out.wxTemplate = tr.hovertemplate;
    delete out.hovertemplate;
  }
  return out;
}

function quietHoverFigure(fig) {
  if (!fig) return fig;
  if (Array.isArray(fig.data)) fig.data = fig.data.map(quietTrace);
  const layout = fig.layout;
  if (layout) {
    for (const key of Object.keys(layout)) {
      if (!/^xaxis\d*$/.test(key) || !layout[key]) continue;
      layout[key] = Object.assign({}, layout[key], { showspikes: false });
    }
  }
  return fig;
}

function hoverPathValue(pt, key) {
  const m = HOVER_PATH_RE.exec(key);
  if (!m) return undefined;
  const path = m[1];
  let v;
  if (path.indexOf(".") > 0) {
    v = path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), pt);
  } else if (pt[path] !== undefined) {
    v = pt[path];
  } else {
    const tr = pt.data || {};
    const arr = decodeArray(tr[path]);
    v = arr ? arr[pt.pointNumber] : tr[path];
  }
  if (m[2] !== undefined) v = v == null ? undefined : v[Number(m[2])];
  return v;
}

function hoverNumber(v, spec) {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  const m = HOVER_NUM_RE.exec(spec || "");
  if (!m || (m[1] === undefined && m[2] === undefined && m[3] === undefined)) {
    return String(Math.round(n * 10000) / 10000);
  }
  const x = m[3] === "%" ? n * 100 : n;
  const digits = m[2] !== undefined ? Number(m[2]) : m[3] ? 6 : 0;
  const raw = m[1]
    ? x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : x.toFixed(digits);
  const s = HOVER_NEG_ZERO_RE.test(raw) ? raw.slice(1) : raw;
  return m[3] === "%" ? s + "%" : s;
}

function hoverDate(v, fmt) {
  const ms = typeof v === "number" ? v : stampMs(v);
  if (!Number.isFinite(ms)) return String(v);
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return String(fmt).replace(/%([YymdeHMSb])/g, (m, c) => {
    switch (c) {
      case "Y": return String(d.getUTCFullYear());
      case "y": return p(d.getUTCFullYear() % 100);
      case "m": return p(d.getUTCMonth() + 1);
      case "d": return p(d.getUTCDate());
      case "e": return String(d.getUTCDate());
      case "H": return p(d.getUTCHours());
      case "M": return p(d.getUTCMinutes());
      case "S": return p(d.getUTCSeconds());
      case "b": return MONTH_ABBR[d.getUTCMonth()];
      default: return m;
    }
  });
}

function fillHoverTemplate(tpl, pt) {
  return String(tpl)
    .replace(HOVER_EXTRA_RE, "")
    .replace(HOVER_TOKEN_RE, (m, key, num, date) => {
      const v = hoverPathValue(pt, key.trim());
      if (v === undefined || v === null || v === "") return "";
      if (date !== undefined) return hoverDate(v, date);
      if (typeof v === "number" || num) return hoverNumber(v, num || "");
      return String(v);
    });
}

function pointValue(value, index) {
  if (Array.isArray(value)) return value[index];
  return value;
}

function hoverGlyph(sw) {
  const svg = document.createElementNS(HOVER_SVG_NS, "svg");
  svg.setAttribute("viewBox", "-6 -6 12 12");
  svg.setAttribute("aria-hidden", "true");
  const open = /-open$/.test(sw.symbol);
  const color = sw.fill || "";
  let shape;
  if (/^arrow/.test(sw.symbol)) {
    shape = document.createElementNS(HOVER_SVG_NS, "path");
    shape.setAttribute("d", HOVER_ARROW_PATH);
    shape.setAttribute("transform", `rotate(${sw.angle || 0})`);
    shape.setAttribute("fill", open ? "none" : color);
    shape.setAttribute("stroke", color);
    shape.setAttribute("stroke-width", String(HOVER_ARROW_STROKE));
    shape.setAttribute("stroke-linejoin", "round");
  } else {
    const r = Math.max(HOVER_GLYPH_MIN_R, Math.min(HOVER_GLYPH_MAX_R, (sw.size || HOVER_GLYPH_SIZE) / 2));
    shape = document.createElementNS(HOVER_SVG_NS, "circle");
    shape.setAttribute("r", String(r));
    shape.setAttribute("fill", open ? "none" : color);
    const lined =
      open ||
      (sw.edgeWidth > 0 && sw.edge && sw.edge !== color && !HOVER_WHITE_RE.test(sw.edge));
    shape.setAttribute("stroke", lined ? sw.edge || color : "none");
    if (lined) shape.setAttribute("stroke-width", "1");
  }
  svg.appendChild(shape);
  svg.style.opacity = String(Math.max(HOVER_GLYPH_MIN_ALPHA, Math.min(1, sw.opacity)));
  return svg;
}

function pointColor(value, index) {
  if (Array.isArray(value)) {
    const v = value[index];
    return typeof v === "string" ? v : null;
  }
  return typeof value === "string" ? value : null;
}

function hoverSwatch(pt) {
  const tr = pt.data || {};
  const full = pt.fullData || {};
  const meta = tr.meta || {};
  const type = String(tr.type || full.type || "scatter");
  if (HOVER_BARE_TYPES.has(type)) return null;
  if (meta.noswatch) return HOVER_BLANK_SWATCH;
  if (type === "bar") {
    const mk = tr.marker || {};
    const fullMk = full.marker || {};
    const fill = pointColor(mk.color, pt.pointNumber) || pointColor(fullMk.color, pt.pointNumber);
    const edge =
      pointColor(mk.line && mk.line.color, pt.pointNumber) ||
      pointColor(fullMk.line && fullMk.line.color, pt.pointNumber);
    return fill ? { shape: "box", fill: fill, edge: edge || fill } : null;
  }
  if (meta.install) {
    const color = meta.install_color || INSTALL_SWATCH_FALLBACK;
    return { shape: "line", fill: color, edge: color };
  }
  if (meta.band_hover) {
    const fill = meta.band_fill || BAND_FILL_FALLBACK;
    return { shape: "box", fill: fill, edge: solid(fill) || meta.band_color || BAND_GLYPH_FALLBACK };
  }
  const i = pt.pointNumber;
  const mode = String(tr.mode || full.mode || "");
  const mk = tr.marker || {};
  const fullMk = full.marker || {};
  const marker = pointColor(mk.color, i) || pointColor(fullMk.color, i);
  if (mode.indexOf("lines") < 0 && marker) {
    const symbol = pointValue(mk.symbol, i) || pointValue(fullMk.symbol, i) || "circle";
    const size = Number(pointValue(mk.size, i));
    const angle = Number(pointValue(mk.angle, i));
    const alpha = Number(pointValue(mk.opacity, i));
    const traceAlpha = Number(tr.opacity);
    const edge = pointColor(mk.line && mk.line.color, i);
    const edgeWidth = Number(mk.line && mk.line.width);
    return {
      shape: "glyph",
      symbol: String(symbol),
      size: Number.isFinite(size) ? size : HOVER_GLYPH_SIZE,
      angle: Number.isFinite(angle) ? angle : 0,
      opacity:
        (Number.isFinite(alpha) ? alpha : 1) * (Number.isFinite(traceAlpha) ? traceAlpha : 1),
      fill: marker,
      edge: edgeWidth > 0 && edge ? edge : marker,
      edgeWidth: Number.isFinite(edgeWidth) ? edgeWidth : 0,
    };
  }
  const width = tr.line && tr.line.width !== undefined ? Number(tr.line.width) : 1;
  const fill = tr.fillcolor || full.fillcolor;
  if (!(width > 0) && fill) return { shape: "box", fill: fill, edge: solid(fill) || fill };
  const line =
    pointColor(tr.line && tr.line.color, i) ||
    pointColor(full.line && full.line.color, i) ||
    marker ||
    fill ||
    "";
  return { shape: "line", fill: line, edge: line };
}

function hoverPointLines(pt) {
  const tr = pt.data || {};
  const raw = Array.isArray(tr.wxTemplate) ? tr.wxTemplate[pt.pointNumber] : tr.wxTemplate;
  if (typeof raw === "string" && raw) {
    return hoverLines(fillHoverTemplate(overlayHoverTemplate(raw), pt));
  }
  const info = String(tr.wxInfo || "all");
  const scalar = (v) => (typeof v === "string" ? v : undefined);
  const text =
    pt.hovertext !== undefined ? pt.hovertext
      : pt.text !== undefined ? pt.text
        : scalar(tr.hovertext) !== undefined ? tr.hovertext
          : scalar(tr.text);
  if ((info === "all" || info.indexOf("text") >= 0) && text) return hoverLines(text);
  if (pt.y === undefined || pt.y === null) return [];
  const name = typeof tr.name === "string" && tr.name ? tr.name + ": " : "";
  return [{ text: name + hoverNumber(pt.y, ""), bold: false }];
}

function alertGlyph(color) {
  const fill = solid(color) || color || NEIGHBOUR_MAP_RING_FALLBACK;
  return {
    shape: "glyph",
    symbol: "circle",
    size: HOVER_ALERT_SIZE,
    angle: 0,
    opacity: 1,
    fill: fill,
    edge: fill,
    edgeWidth: 0,
  };
}

function boxStatsAt(pd, pt) {
  const cd = pd && pd.calcdata && pd.calcdata[pt.curveNumber];
  if (!Array.isArray(cd)) return null;
  const tr = pt.data || {};
  const pa = tr.orientation === "h" ? pt.yaxis : pt.xaxis;
  const raw = tr.orientation === "h" ? pt.y : pt.x;
  if (!pa || typeof pa.d2c !== "function") return null;
  const pos = pa.d2c(raw);
  for (const box of cd) {
    if (box && Number.isFinite(box.pos) && Math.abs(box.pos - pos) < 1e-6) return box;
  }
  return null;
}

function templateSpec(tr, key) {
  const tpl = traceTemplate(tr);
  const m = tpl ? new RegExp("%\\{" + key + ":([^}|]+)\\}").exec(tpl) : null;
  return m ? m[1] : HOVER_BOX_SPEC;
}

function boxExtent(tr, name) {
  const all = tr && tr.meta && tr.meta.box_extent;
  const ext = all && typeof all === "object" ? all[name] : null;
  return Array.isArray(ext) && ext.length === 2 ? ext : null;
}

function boxEntry(pd, pts) {
  const pt = pts[0];
  const tr = pt.data || {};
  const full = pt.fullData || {};
  const horizontal = tr.orientation === "h";
  const valueKey = horizontal ? "x" : "y";
  const spec = templateSpec(tr, valueKey);
  const vals = pts.map((p) => Number(p[valueKey])).filter(Number.isFinite);
  const cat = horizontal ? pt.y : pt.x;
  const lines = [{ text: hoverText(cat), bold: true }];
  const box = boxStatsAt(pd, pt);
  const ext = boxExtent(tr, String(cat));
  if (box) {
    for (const [key, label] of HOVER_BOX_STATS) {
      const own = ext && (key === "min" ? ext[0] : key === "max" ? ext[1] : null);
      const known = own !== null && own !== undefined;
      const v = Number(known ? own : box[key]);
      if (!Number.isFinite(v)) continue;
      const tol = 1e-9 * Math.max(1, Math.abs(v));
      if (!known && !vals.some((y) => Math.abs(y - v) <= tol)) continue;
      lines.push({ text: `${label}: ${hoverNumber(v, spec)}`, bold: false });
    }
  }
  if (lines.length === 1) {
    for (const v of vals.slice().sort((a, b) => b - a)) {
      lines.push({ text: hoverNumber(v, spec), bold: false });
    }
  }
  const fill = tr.fillcolor || full.fillcolor || "";
  const edge = (tr.line && tr.line.color) || (full.line && full.line.color) || fill;
  const legendRank = Number(tr.legendrank);
  return {
    rank: Number.isFinite(legendRank) ? legendRank : HOVER_RANK_DEFAULT,
    order: pt.curveNumber,
    sub: 0,
    lines: lines,
    swatch: fill || edge ? { shape: "box", fill: fill || edge, edge: edge } : null,
  };
}

function hoverBorder(pt, fl) {
  const hl = pt && pt.data && pt.data.hoverlabel;
  const own = hl ? pointValue(hl.bordercolor, pt.pointNumber) : null;
  if (typeof own === "string" && own) return own;
  const shared = fl && fl.hoverlabel && fl.hoverlabel.bordercolor;
  return typeof shared === "string" && shared ? shared : null;
}

const ALERT_HOVER_PX = 8;

function axisMsPerPx(xa) {
  if (!xa || !(xa._length > 0)) return 0;
  const r = Array.isArray(xa._rl) ? xa._rl : xa.range;
  if (!Array.isArray(r) || r.length !== 2) return 0;
  const lo = stampMs(r[0]);
  const hi = stampMs(r[1]);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return 0;
  return Math.abs(hi - lo) / xa._length;
}

function alertsNear(pt) {
  const list = pt && pt.data && pt.data.wxAlerts;
  const i = pt ? pt.pointNumber : null;
  if (!Array.isArray(list) || typeof i !== "number") {
    const own = pointValue(list, i);
    return Array.isArray(own) ? own : [];
  }
  const xs = pt.data.x;
  const x0 = Array.isArray(xs) ? stampMs(xs[i]) : NaN;
  const reach = ALERT_HOVER_PX * axisMsPerPx(pt.xaxis);
  if (!Number.isFinite(x0) || !(reach > 0)) return Array.isArray(list[i]) ? list[i] : [];
  const near = [];
  const take = (j) => {
    if (!Array.isArray(list[j])) return;
    const d = Math.abs(stampMs(xs[j]) - x0);
    for (const a of list[j]) near.push({ a: a, d: d, j: j });
  };
  take(i);
  for (let j = i - 1; j >= 0; j--) {
    const t = stampMs(xs[j]);
    if (Number.isFinite(t) && x0 - t > reach) break;
    take(j);
  }
  for (let j = i + 1; j < list.length; j++) {
    const t = stampMs(xs[j]);
    if (Number.isFinite(t) && t - x0 > reach) break;
    take(j);
  }
  near.sort((p, q) => p.d - q.d || p.j - q.j);
  const seen = new Set();
  const out = [];
  for (const n of near) {
    const key = String((n.a && n.a.text) || "") + "|" + String((n.a && n.a.color) || "");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(n.a);
  }
  return out;
}

function onePointPerTrace(points) {
  const lead = points.find((pt) => pt && pt.data);
  if (!lead) return points;
  const at = stampMs(lead.x);
  const dist = (pt) => {
    const v = stampMs(pt.x);
    return Number.isFinite(v) && Number.isFinite(at) ? Math.abs(v - at) : Infinity;
  };
  const key = (pt) =>
    pt.data.name ? pt.data.name + "|" + (pt.data.yaxis || "y") : "#" + pt.curveNumber;
  const best = new Map();
  for (const pt of points) {
    if (!pt || !pt.data || pt.hoverOnBox) continue;
    const have = best.get(key(pt));
    if (!have || dist(pt) < dist(have)) best.set(key(pt), pt);
  }
  return points.filter((pt) => !pt || !pt.data || pt.hoverOnBox || best.get(key(pt)) === pt);
}

function chartHoverAt(ev, pd) {
  const fl = pd && pd._fullLayout;
  const unified = !!(fl && /unified/.test(String(fl.hovermode || "")));
  const entries = [];
  const boxes = new Map();
  let first = null;
  const points = unified ? onePointPerTrace((ev && ev.points) || []) : (ev && ev.points) || [];
  for (const pt of points) {
    if (!pt || !pt.data) continue;
    if (!first) first = pt;
    if (pt.hoverOnBox) {
      const key = pt.curveNumber + "|" + String(pt.data.orientation === "h" ? pt.y : pt.x);
      if (!boxes.has(key)) boxes.set(key, []);
      boxes.get(key).push(pt);
      continue;
    }
    const lines = hoverPointLines(pt);
    if (!lines.length) continue;
    const legendRank = Number(pt.data.legendrank);
    const rank = Number.isFinite(legendRank) ? legendRank : HOVER_RANK_DEFAULT;
    entries.push({
      rank: rank,
      order: pt.curveNumber,
      sub: 0,
      lines: lines,
      swatch: hoverSwatch(pt),
    });
    const folded = alertsNear(pt);
    if (!folded.length) continue;
    folded.forEach((a, k) => {
      const text = hoverLines(a && a.text);
      if (!text.length) return;
      entries.push({
        rank: rank,
        order: pt.curveNumber,
        sub: k + 1,
        lines: text,
        swatch: alertGlyph(a.color),
      });
    });
  }
  for (const group of boxes.values()) entries.push(boxEntry(pd, group));
  entries.sort((a, b) => a.rank - b.rank || a.order - b.order || a.sub - b.sub);
  const xa = first && first.xaxis;
  const dated = unified && !!xa && xa.type === "date";
  return {
    at: dated ? stampMs(first.x) : NaN,
    entries: entries,
    border: unified ? null : hoverBorder(first, fl),
  };
}

function wireChartHover(pd) {
  if (!pd || typeof pd.on !== "function" || pd._wxChartHoverWired) return;
  pd._wxChartHoverWired = true;
  wireHoverTip(pd, (ev) => chartHoverAt(ev, pd), null, { anchor: true });
}

function plotYSpan(pd) {
  const fl = pd && pd._fullLayout;
  if (!fl) return null;
  let top = Infinity;
  let bottom = -Infinity;
  for (const key of Object.keys(fl)) {
    if (!/^yaxis\d*$/.test(key)) continue;
    const ya = fl[key];
    if (!ya || ya.visible === false || typeof ya._offset !== "number" || !ya._length) continue;
    top = Math.min(top, ya._offset);
    bottom = Math.max(bottom, ya._offset + ya._length);
  }
  return bottom > top ? { top: top, height: bottom - top } : null;
}

function wireDetailHover(pd) {
  if (!pd || typeof pd.on !== "function" || pd._wxDetailHoverWired) return;
  pd._wxDetailHoverWired = true;
  wireChartHover(pd);
  const host = pd.parentNode;
  if (!host) return;
  ensureGridSpikeStyles();
  if (window.getComputedStyle(host).position === "static") host.style.position = "relative";
  const line = el("div", "wx-grid-spike");
  host.appendChild(line);

  let raf = 0;
  let timer = 0;
  let pending = null;

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
  };

  const hide = () => {
    cancel();
    pending = null;
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    line.className = "wx-grid-spike";
  };

  const paint = () => {
    raf = 0;
    const job = pending;
    pending = null;
    const xa = pd._fullLayout && pd._fullLayout.xaxis;
    const span = plotYSpan(pd);
    if (!job || !xa || !span || !pd.isConnected) {
      line.className = "wx-grid-spike";
      return;
    }
    let px = NaN;
    try {
      px = xa.c2p(job);
    } catch (e) {
      void e;
    }
    if (!Number.isFinite(px)) {
      line.className = "wx-grid-spike";
      return;
    }
    line.style.left = Math.round(pd.offsetLeft + xa._offset + px) + "px";
    line.style.top = Math.round(pd.offsetTop + span.top) + "px";
    line.style.height = Math.round(span.height) + "px";
    line.className = "wx-grid-spike on";
  };

  const place = (xval) => {
    cancel();
    if (xval === null || xval === undefined || !Number.isFinite(Number(xval))) {
      hide();
      return;
    }
    pending = Number(xval);
    if (!raf) raf = requestAnimationFrame(paint);
  };

  pd._wxSpikeAt = place;
  pd._wxSpikeOff = hide;

  pd.on("plotly_hover", (ev) => {
    const pt = ev && ev.points && ev.points[0];
    const xval = pt ? axisValue(hoverAxis(pd, pt), pt.x) : null;
    place(xval);
  });
  pd.on("plotly_unhover", () => {
    cancel();
    timer = setTimeout(() => {
      timer = 0;
      hide();
    }, HOVER_HOLD_MS);
  });
  pd.on("plotly_relayout", hide);
  onPlotLeave(pd, hide);
}

function ganttPointerRow(pd, ya, e) {
  if (!pd || !ya || !e || typeof e.clientY !== "number") return null;
  if (typeof ya.p2l !== "function" || typeof ya._offset !== "number") return null;
  const box = pd.getBoundingClientRect();
  const v = ya.p2l(e.clientY - box.top - ya._offset);
  return Number.isFinite(v) ? Math.round(v) : null;
}

function ganttHoverAt(ev, pd) {
  const entries = [];
  let cursor = null;
  for (const pt of (ev && ev.points) || []) {
    const tr = pt && pt.data;
    if (!tr) continue;
    if (tr.meta === GANTT_CURSOR_META) {
      if (!cursor) cursor = pt;
      continue;
    }
    if (tr.type !== "bar" || tr.hoverinfo === "skip") continue;
    const list = decodeArray(tr.hovertext);
    const raw = pt.hovertext !== undefined
      ? pt.hovertext
      : list ? list[pt.pointNumber] : tr.hovertext;
    const lines = hoverLines(raw);
    if (!lines.length) continue;
    const marker = tr.marker || {};
    const fill = typeof marker.color === "string" ? marker.color : "";
    const edge = marker.line && typeof marker.line.color === "string" ? marker.line.color : "";
    entries.push({
      y: Number(pt.y),
      lines: lines,
      swatch: { shape: "box", fill: fill, edge: edge || fill },
    });
  }
  entries.sort((a, b) => a.y - b.y);
  const row = cursor ? ganttPointerRow(pd, cursor.yaxis, ev.event) : null;
  const shown = row === null ? entries : entries.filter((e) => Math.round(e.y) === row);
  return { at: cursor ? stampMs(cursor.x) : NaN, cursor: cursor, entries: shown };
}

function wireGanttHoverBox(g, pd) {
  ensureHoverTipStyles();
  const spike = el("div", "wx-gantt-spike");
  if (!g.style.position) g.style.position = "relative";
  g.appendChild(spike);

  const spikeAt = (pt) => {
    const xa = pt && pt.xaxis;
    const ya = pt && pt.yaxis;
    if (!xa || !ya || typeof xa.d2l !== "function" || typeof xa.l2p !== "function") {
      spike.classList.remove("on");
      return;
    }
    const x = xa.l2p(xa.d2l(pt.x));
    if (!Number.isFinite(x)) {
      spike.classList.remove("on");
      return;
    }
    const left = pd.offsetLeft + xa._offset + x;
    const top = pd.offsetTop + ya._offset;
    spike.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
    spike.style.height = Math.round(ya._length) + "px";
    spike.classList.add("on");
  };

  const spikeOff = () => spike.classList.remove("on");

  pd.on("plotly_hover", (ev) => {
    if (!pointerOf(ev && ev.event)) return;
    const pts = (ev && ev.points) || [];
    const cursor = pts.find((pt) => pt && pt.data && pt.data.meta === GANTT_CURSOR_META);
    if (cursor) spikeAt(cursor);
    else spikeOff();
  });
  let last = null;
  let lastRow = null;
  const rowOf = (ev, e) => {
    const pts = (ev && ev.points) || [];
    const cursor = pts.find((pt) => pt && pt.data && pt.data.meta === GANTT_CURSOR_META);
    return cursor ? ganttPointerRow(pd, cursor.yaxis, e) : null;
  };
  pd.on("plotly_hover", (ev) => {
    last = ev;
    lastRow = rowOf(ev, ev && ev.event);
  });
  const forget = () => {
    last = null;
    lastRow = null;
  };
  pd.on("plotly_unhover", () => {
    forget();
    spikeOff();
  });
  onPlotLeave(pd, () => {
    forget();
    spikeOff();
  });
  pd.addEventListener("mousemove", (e) => {
    if (!last || typeof pd.emit !== "function") return;
    const row = rowOf(last, e);
    if (row === lastRow) return;
    pd.emit("plotly_hover", Object.assign({}, last, { event: e }));
  });

  wireHoverTip(pd, (ev) => ganttHoverAt(ev, pd), null);
}

function ganttView(g, base, cap) {
  const view = { base: base, hidden: new Set() };
  let want = null;
  let timer = null;

  const draw = () => {
    const built = ganttUnified(ganttCompact(view.base, view.hidden));
    const next = { data: built.data, layout: built.layout };
    if (typeof cap === "function") {
      const limit = cap();
      if (limit && next.layout.height > limit) next.layout.height = limit;
    }
    want = next;
    g._wxOnDrawn(() => {
      if (want === next) renderPlot(g, next);
    });
  };

  const keys = () => {
    const out = [];
    for (const tr of view.base.data || []) {
      if (!tr || tr.type !== "bar") continue;
      const k = ganttTraceKey(tr);
      if (k && out.indexOf(k) < 0) out.push(k);
    }
    return out;
  };

  const toggle = (key) => {
    if (view.hidden.has(key)) view.hidden.delete(key);
    else view.hidden.add(key);
    draw();
  };

  const isolate = (key) => {
    const all = keys();
    const solo = all.every((k) => (k === key) !== view.hidden.has(k));
    view.hidden = new Set(solo ? [] : all.filter((k) => k !== key));
    draw();
  };

  g._wxOnDrawn(() => {
    const pd = g._wxPlotDiv;
    if (!pd || pd._wxGanttLegend || typeof pd.on !== "function") return;
    pd._wxGanttLegend = true;
    const keyOf = (ev) => {
      const list = ev && (ev.data || ev.fullData);
      return list ? ganttTraceKey(list[ev.curveNumber]) : "";
    };
    pd.on("plotly_legendclick", (ev) => {
      const key = keyOf(ev);
      if (timer) clearTimeout(timer);
      const delay = (pd._context && pd._context.doubleClickDelay) || GANTT_CLICK_DELAY;
      timer = setTimeout(() => {
        timer = null;
        if (key) toggle(key);
      }, delay);
      return false;
    });
    let resetting = false;
    pd.on("plotly_doubleclick", () => {
      resetting = true;
    });
    pd.on("plotly_relayout", () => {
      if (!resetting) return;
      resetting = false;
      draw();
    });
    pd.on("plotly_legenddoubleclick", (ev) => {
      if (timer) clearTimeout(timer);
      timer = null;
      const key = keyOf(ev);
      if (key) isolate(key);
      return false;
    });
    wireGanttHoverBox(g, pd);
  });

  view.setBase = (next) => {
    view.base = next;
    draw();
  };

  return view;
}

function ganttMessage(body, text) {
  body.innerHTML = "";
  body.appendChild(ovText("div", "wx-detail-msg", text));
}

function renderPlot(g, next) {
  const pd = g._wxPlotDiv;
  if (!pd || !pd._wxDrawn || !pd.isConnected) return;
  next.layout.autosize = true;
  delete next.layout.width;
  pd._wxRowFit = null;
  let view = next;
  if (isMobile()) {
    try {
      view = buildMobileFigure(next, { height: next.layout.height });
    } catch (e) {
      view = next;
    }
  }
  pd.style.height = view.layout.height + "px";
  try {
    Plotly.react(pd, view.data, view.layout, g._wxConfig);
  } catch (e) {
    console.warn("plot redraw failed", e);
    return;
  }
  if (typeof g._wxResize === "function") g._wxResize();
  if (typeof g._wxFit === "function") g._wxFit();
}

function mountGantt(panel, body, f, row) {
  const owner = row || null;
  const station = f.station || null;
  const fc = state.fc;
  const hours = state.hours;
  const live = () =>
    body.isConnected &&
    panel._wxRow === owner &&
    panel._wxStation === station &&
    state.fc === fc &&
    state.hours === hours;

  panel._wxCleanup = () => {
    for (const pd of panel.querySelectorAll(".wx-plot")) {
      try { Plotly.purge(pd); } catch (e) {}
    }
  };

  loadCharts(fc, hours, DATA_SUFFIX)
    .then((c) => {
      if (!live()) return;
      if (!c || !c.data_gantt) {
        ganttMessage(body, "Missing-data chart unavailable for this window.");
        return;
      }
      const fig = ganttForStation(c.data_gantt, station);
      if (!fig) {
        ganttMessage(body, `No missing-data rows for ${station} in this window.`);
        return;
      }
      const shell = panel.parentNode;
      const inShell = !!(shell && shell.classList.contains("wx-ov-shell"));
      const cap = inShell ? () => overviewPlotCap(panel) : null;
      const height = cap ? Math.min(fig.layout.height, cap()) : fig.layout.height;
      body.innerHTML = "";
      const g = graph(ganttUnified(fig), { height: height, ownHover: true });
      body.appendChild(g);
      ganttView(g, fig, cap);
      requestAnimationFrame(() => {
        if (!live()) return;
        if (row) revealRow(row);
        else showPanel(panel);
      });
    })
    .catch((e) => {
      console.warn("gantt panel failed", e);
      if (!body.isConnected) return;
      ganttMessage(body, "Could not load the missing-data chart.");
    });
}

const RGBA_RE = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i;

function solid(color) {
  const raw = String(color || "");
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw;
  const m = RGBA_RE.exec(raw);
  return m ? `rgb(${m[1]}, ${m[2]}, ${m[3]})` : null;
}

function ovMark(f) {
  const edge = solid(f.color);
  if (!edge) return null;
  const span = /^rgba\(/i.test(String(f.color || "")) || f.tab === DATA_TAB;
  const mark = el("i", "wx-ov-mark " + (span ? "bar" : "dot"));
  mark.style.borderColor = edge;
  mark.style.background = span && /^rgba\(/i.test(String(f.color)) ? f.color : edge;
  return mark;
}

function overviewRow(f, panel, columns, onPick) {
  const row = el("tr", "wx-ov-row");
  for (const name of columns) {
    const build = OVERVIEW_CELLS[name];
    if (!build) continue;
    const cell = build(f);
    if (name === "Sensor") row._wxSensor = cell;
    if (name === "Type") row._wxType = cell;
    if (!row.firstChild) {
      const mark = ovMark(f);
      if (mark) cell.insertBefore(mark, cell.firstChild);
    }
    row.appendChild(cell);
  }
  row._wxStation = f.station || null;
  row._wxFinding = f;
  row.addEventListener("click", () => {
    if (onPick) onPick(f, row);
    else toggleOverviewChart(panel, f, row);
  });
  row.addEventListener("pointerenter", () => {
    if (f.tab !== DATA_TAB) prefetchDetail(f.station, f.tab);
  });
  row.addEventListener("pointerleave", cancelPrefetch);
  return row;
}

function groupRank(entries) {
  const area = new Map();
  const section = new Map();
  for (const e of entries) {
    const sev = ovSeverity(e.f);
    const a = String(e.f.area || "");
    const k = a + "\u0000" + String(e.f.section || "");
    if (!area.has(a) || area.get(a) < sev) area.set(a, sev);
    if (!section.has(k) || section.get(k) < sev) section.set(k, sev);
  }
  return { area: area, section: section };
}

function stationGroupOrder(entries, dir) {
  const count = new Map();
  const top = new Map();
  for (const e of entries) {
    const k = String(e.f.station || "");
    count.set(k, (count.get(k) || 0) + 1);
    top.set(k, Math.max(top.has(k) ? top.get(k) : -Infinity, ovSeverity(e.f)));
  }
  return entries.slice().sort((a, b) => {
    const sa = String(a.f.station || "");
    const sb = String(b.f.station || "");
    if (sa !== sb) {
      return (
        dir * (count.get(sb) - count.get(sa) || top.get(sb) - top.get(sa)) ||
        sa.localeCompare(sb)
      );
    }
    return ovSeverity(b.f) - ovSeverity(a.f) || a.i - b.i;
  });
}

function sortRows(entries, column, dir) {
  if (dir && column === "Station") return stationGroupOrder(entries, dir);
  const flat = dir && column !== "Sensor" && column !== "Type";
  if (flat) {
    const cmp = OVERVIEW_SORTS[column];
    const blank = OVERVIEW_BLANK[column];
    if (cmp) {
      return entries.slice().sort((a, b) => {
        if (blank) {
          const ab = blank(a.f);
          const bb = blank(b.f);
          if (ab !== bb) return ab ? 1 : -1;
        }
        return dir * cmp(a.f, b.f) || a.i - b.i;
      });
    }
  }

  const rank = groupRank(entries);
  return entries.slice().sort((a, b) => {
    const aArea = String(a.f.area || "");
    const bArea = String(b.f.area || "");
    if (aArea !== bArea) {
      if (column === "Sensor") return dir * (ovAreaRank(a.f) - ovAreaRank(b.f));
      if (aArea === DATA_AREA || bArea === DATA_AREA) {
        return aArea === DATA_AREA ? -1 : 1;
      }
      return (
        rank.area.get(bArea) - rank.area.get(aArea) || aArea.localeCompare(bArea)
      );
    }
    if (aArea === DATA_AREA && column !== "Type") return dataRowOrder(a, b);
    const aSec = String(a.f.section || "");
    const bSec = String(b.f.section || "");
    if (aSec !== bSec) {
      if (!aSec || !bSec) return aSec ? -1 : 1;
      if (column === "Type") return dir * aSec.localeCompare(bSec);
      const aKey = aArea + "\u0000" + aSec;
      const bKey = bArea + "\u0000" + bSec;
      return (
        rank.section.get(bKey) - rank.section.get(aKey) || aSec.localeCompare(bSec)
      );
    }
    return ovSeverity(b.f) - ovSeverity(a.f) || a.i - b.i;
  });
}

function overviewTable(findings, panel, columns, onPick) {
  const wrap = el("div", "wx-ov-wrap");
  const table = el("table", "wx-ov-table");
  const thead = el("thead");
  const headRow = el("tr");
  const tbody = el("tbody");

  const entries = findings.map((f, i) => ({
    f: f,
    i: i,
    row: overviewRow(f, panel, columns, onPick),
  }));
  for (const e of entries) tbody.appendChild(e.row);

  let column = null;
  let dir = 0;
  const cells = new Map();

  const apply = () => {
    for (const [name, cell] of cells) {
      const mark = cell.querySelector(".a");
      if (mark) mark.remove();
      if (name !== column || !dir) continue;
      const arrow = el("span", "a");
      const down = name === "Station" ? dir > 0 : dir < 0;
      arrow.textContent = down ? "\u2193" : "\u2191";
      cell.appendChild(arrow);
    }
    const ordered = sortRows(entries, column, dir);
    let area = null;
    let section = null;
    for (const e of ordered) {
      tbody.appendChild(e.row);
      const a = String(e.f.area || "");
      const s = String(e.f.section || "");
      if (e.row._wxSensor) {
        e.row._wxSensor.textContent = a && a === area ? "" : a;
      }
      if (e.row._wxType) {
        e.row._wxType.textContent = s && s === section && a === area ? "" : s;
      }
      area = a;
      section = s;
    }
    wrap.scrollTop = 0;
  };

  for (const label of columns) {
    const cell = ovText("th", null, label);
    cells.set(label, cell);
    cell.addEventListener("click", () => {
      if (column !== label) {
        column = label;
        dir = 1;
      } else if (dir === 1) {
        dir = -1;
      } else {
        column = null;
        dir = 0;
      }
      apply();
    });
    headRow.appendChild(cell);
  }

  thead.appendChild(headRow);
  table.appendChild(thead);
  table.appendChild(tbody);
  wrap.appendChild(table);
  apply();
  return wrap;
}

function sensorRowOrder(column, dir) {
  const cmp = dir ? SENSOR_SORTS[column] : null;
  const blank = dir ? OVERVIEW_BLANK[column] : null;
  return (a, b) => {
    if (cmp) {
      if (blank) {
        const ab = blank(a.f);
        const bb = blank(b.f);
        if (ab !== bb) return ab ? 1 : -1;
      }
      return dir * cmp(a.f, b.f) || a.i - b.i;
    }
    if (a.f.area === DATA_AREA) return dataRowOrder(a, b);
    return ovSeverity(b.f) - ovSeverity(a.f) || a.i - b.i;
  };
}

function sensorSections(entries, column, dir, areas) {
  const order = sensorRowOrder(column, dir);
  const out = [];
  for (const area of areas || AREA_ORDER) {
    const groups = new Map();
    for (const e of entries) {
      if (e.f.area !== area) continue;
      const key = String(e.f.section || "");
      let g = groups.get(key);
      if (!g) {
        g = { section: key, top: -Infinity, rows: [] };
        groups.set(key, g);
      }
      g.rows.push(e);
      g.top = Math.max(g.top, ovSeverity(e.f));
    }
    const types = Array.from(groups.values()).sort((a, b) => {
      if (!a.section || !b.section) {
        if (a.section === b.section) return 0;
        return a.section ? -1 : 1;
      }
      return b.top - a.top || a.section.localeCompare(b.section);
    });
    for (const g of types) g.rows.sort(order);
    out.push({ area: area, types: types });
  }
  return out;
}

function sensorEmptyText(area, missing) {
  if (missing && missing.has(area)) return SENSOR_MISSING_TEXT;
  return SENSOR_EMPTY_TEXT;
}

const UNTITLED_SECTIONS = new Set([DATA_SECTION]);

const SECTION_LABELS = {
  [EXTREME_SECTION]: "Max/min",
};

function spanRow(className, text, span) {
  const row = el("tr", className);
  const cell = ovText("td", null, text);
  cell.colSpan = span;
  row.appendChild(cell);
  return row;
}

function sensorTable(findings, panel, missing, opts) {
  const columns = SENSOR_COLUMNS;
  const areas = (opts && opts.areas) || AREA_ORDER;
  const headers = !(opts && opts.headers === false);
  const onPick = (opts && opts.onPick) || null;
  const wrap = el("div", "wx-ov-wrap");
  const table = el("table", "wx-ov-table wx-ov-sect");
  const tbody = el("tbody");

  const entries = findings.map((f, i) => ({
    f: f,
    i: i,
    row: overviewRow(f, panel, columns, onPick),
  }));

  const nodes = [];
  const quiet = [];
  for (const group of sensorSections(entries, null, 0, areas)) {
    if (!group.types.length && headers) {
      quiet.push(group.area);
      continue;
    }
    if (headers) nodes.push(spanRow("wx-ov-group", group.area, columns.length));
    if (!group.types.length) {
      nodes.push(
        spanRow("wx-ov-none", sensorEmptyText(group.area, missing), columns.length)
      );
      continue;
    }
    for (const type of group.types) {
      if (type.section && !UNTITLED_SECTIONS.has(sectionId(type.section))) {
        nodes.push(
          spanRow("wx-ov-sub", SECTION_LABELS[sectionId(type.section)] || type.section, columns.length)
        );
      }
      const limit = type.rows.length ? type.rows[0].f.limit : null;
      const cut = Number.isFinite(limit) && type.rows.length > limit ? limit : null;
      type.rows.forEach((e, k) => {
        e.row.style.display = cut !== null && k >= cut ? "none" : "";
        e.row._wxReveal = null;
        nodes.push(e.row);
      });
      if (cut !== null) nodes.push(moreRow(type.rows.slice(cut), columns.length));
    }
  }
  for (const text of [SENSOR_EMPTY_TEXT, SENSOR_MISSING_TEXT]) {
    const names = quiet.filter((area) => sensorEmptyText(area, missing) === text);
    if (!names.length) continue;
    nodes.push(spanRow("wx-ov-none", text + ": " + names.join(", "), columns.length));
  }
  tbody.replaceChildren(...nodes);
  table.appendChild(tbody);
  wrap.appendChild(table);
  return wrap;
}

function moreRow(hidden, span) {
  const row = el("tr", "wx-ov-more");
  const cell = el("td");
  cell.colSpan = span;
  const btn = el("button", "wx-ov-more-btn");
  btn.type = "button";
  btn.innerHTML =
    '<svg viewBox="0 0 10 10" aria-hidden="true" focusable="false">' +
    '<path d="M2 3.6 5 6.6 8 3.6"/></svg>';
  const text = el("span");
  btn.appendChild(text);
  let open = false;
  const label = () => {
    text.textContent = open ? "Show fewer" : `Show ${hidden.length} more`;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
  };
  const set = (next) => {
    open = next;
    for (const e of hidden) e.row.style.display = open ? "" : "none";
    label();
  };
  for (const e of hidden) e.row._wxReveal = () => set(true);
  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    set(!open);
  });
  label();
  cell.appendChild(btn);
  row.appendChild(cell);
  return row;
}

function emptyTable(text) {
  const wrap = el("div", "wx-ov-wrap");
  const table = el("table", "wx-ov-table wx-ov-sect");
  const tbody = el("tbody");
  tbody.appendChild(spanRow("wx-ov-none", text, 1));
  table.appendChild(tbody);
  wrap.appendChild(table);
  return wrap;
}

const SPARK_W = 320;

const SPARK_MIN_W = 120;

const SPARK_DOT_MAX = 6;

const SPARK_SLOT_PAD = 24;

const SPARK_TEXT_MIN = 140;

const SPARK_H = 28;

const SPARK_LINE_W = 1.6;

const SPARK_DOT_R = 3;

const SPARK_DOT_SMALL_R = 2;

const SPARK_STRIP_H = 10;

const SPARK_BLEED = 4;

const SPARK_LINE = "#353433";

const SPARK_GAP_FACTOR = 3;

const SPARK_TRACK = "#d8d8d8";

const SPARK_DATA_KEY = "data_gantt";

const SPARK_WAIT_MS = 1500;

function areaSuffix(area) {
  const src = INSIGHT_SOURCES.find((s) => s[2] === area);
  return src ? src[0] : null;
}

function sparkGridKey(area, section) {
  if (area === DATA_AREA) return SPARK_DATA_KEY;
  const s = String(section || "").toUpperCase();
  if (area === "Wind") {
    if (/^GUST/.test(s)) return "station_grid_mx";
  }
  return "station_grid";
}

function sparkSource(c, key) {
  if (!c) return null;
  const cache = c._wxSpark || (c._wxSpark = new Map());
  if (cache.has(key)) return cache.get(key);
  const fig = c[key];
  let out = null;
  if (key === SPARK_DATA_KEY) {
    out = stripSource(c, fig);
  } else if (fig && Array.isArray(fig.data)) {
    const axes = gridAxisStations(fig);
    const raw = gridStationSeries(fig.data, fig.data, axes, gridColumnName(fig));
    const series = new Map();
    let lo = Infinity;
    let hi = -Infinity;
    for (const [name, s] of raw) {
      series.set(neighbourKey(name), s);
      if (s.t.length) {
        lo = Math.min(lo, s.t[0]);
        hi = Math.max(hi, s.t[s.t.length - 1]);
      }
    }
    const a = stampMs(c._date_min);
    const b = stampMs(c._date_max);
    out = {
      series: series,
      marks: gridAlertMarks(fig, axes),
      t0: isFinite(a) ? a : lo,
      t1: isFinite(b) && b > (isFinite(a) ? a : lo) ? b : hi,
      circular: key === "station_grid_dir",
    };
  }
  cache.set(key, out);
  return out;
}

function stripSource(c, fig) {
  const rows = fig && fig.layout ? ganttRows(fig.layout) : null;
  if (!rows || !Array.isArray(fig.data)) return null;
  const owners = ganttRowOwners(rows.labels);
  const ownerAt = new Map();
  rows.vals.forEach((v, i) => {
    if (owners[i]) ownerAt.set(Math.round(Number(v)), neighbourKey(owners[i]));
  });
  const spans = new Map();
  let lo = Infinity;
  let hi = -Infinity;
  for (const tr of fig.data) {
    if (!tr || tr.type !== "bar" || tr.orientation !== "h") continue;
    const ys = decodeArray(tr.y);
    const xs = decodeArray(tr.x);
    if (!ys || !xs) continue;
    const bases = decodeArray(tr.base);
    const flatBase = bases ? null : tr.base;
    const raw = tr.marker && tr.marker.color;
    const colors = decodeArray(raw);
    const flat = typeof raw === "string" ? raw : null;
    for (let i = 0; i < ys.length && i < xs.length; i++) {
      const key = ownerAt.get(Math.round(Number(ys[i])));
      const a = stampMs(bases ? bases[i] : flatBase);
      const d = Number(xs[i]);
      if (!key || !isFinite(a) || !isFinite(d) || d <= 0) continue;
      const color = solid((colors && colors[i]) || flat) || "#9f9d9c";
      if (!spans.has(key)) spans.set(key, []);
      spans.get(key).push({ x0: a, x1: a + d, color: color });
      lo = Math.min(lo, a);
      hi = Math.max(hi, a + d);
    }
  }
  const range = fig.layout.xaxis && fig.layout.xaxis.range;
  const a = stampMs(c._date_min) || stampMs(range && range[0]);
  const b = stampMs(c._date_max) || stampMs(range && range[1]);
  const t0 = isFinite(a) ? a : lo;
  const t1 = isFinite(b) && b > t0 ? b : hi;
  return { strip: true, spans: spans, t0: t0, t1: t1 };
}

function drawStrip(ctx, src, key, W, H) {
  const list = src.spans.get(key);
  if (!list || !list.length) return false;
  const span = src.t1 - src.t0;
  const px = (t) => ((t - src.t0) / span) * W;
  const y = Math.round((H - SPARK_STRIP_H) / 2);
  ctx.fillStyle = SPARK_TRACK;
  ctx.fillRect(0, Math.round(H / 2) - 1, W, 2);
  for (const m of list) {
    const x0 = Math.max(0, px(m.x0));
    const x1 = Math.min(W, px(m.x1));
    if (x1 <= 0 || x0 >= W) continue;
    ctx.fillStyle = m.color;
    ctx.fillRect(x0, y, Math.max(2, x1 - x0), SPARK_STRIP_H);
  }
  return true;
}

function sparkAlpha(color, a) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color || "");
  if (m) return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})`;
  const r = RGBA_RE.exec(color || "");
  return r ? `rgba(${r[1]}, ${r[2]}, ${r[3]}, ${a})` : null;
}

function sparkStep(t) {
  const d = [];
  for (let i = 1; i < t.length; i++) if (t[i] > t[i - 1]) d.push(t[i] - t[i - 1]);
  if (!d.length) return Infinity;
  d.sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)] * SPARK_GAP_FACTOR;
}

function sparkHas(src, f) {
  const key = neighbourKey(f.station);
  if (!src || !(src.t1 > src.t0)) return false;
  if (src.strip) return src.spans.has(key);
  const s = src.series.get(key);
  return !!(s && s.t.length);
}

function drawSpark(canvas, src, f) {
  if (!sparkHas(src, f)) return false;
  const key = neighbourKey(f.station);
  const s = src.strip ? null : src.series.get(key);
  const ctx = canvas.getContext ? canvas.getContext("2d", { willReadFrequently: true }) : null;
  if (!ctx) return false;
  const W = Math.round(canvas.clientWidth) || SPARK_W;
  const H = SPARK_H;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (src.strip) return drawStrip(ctx, src, key, W, H);
  const span = src.t1 - src.t0;
  const px = (t) => ((t - src.t0) / span) * W;
  const all = src.marks.get(key) || [];
  const want = sparkAlpha(solid(f.color), 1);
  const hit = want ? all.filter((m) => sparkAlpha(m.color, 1) === want) : [];
  const marks = hit.length ? hit : all;
  for (const m of marks) {
    if (m.point) continue;
    const x0 = Math.max(0, px(m.x0));
    const x1 = Math.min(W, px(m.x1));
    if (x1 < 0 || x0 > W) continue;
    const w = Math.max(2, x1 - x0);
    ctx.fillStyle = sparkAlpha(m.color, 0.18) || "rgba(0,0,0,.08)";
    ctx.fillRect(x0, 0, w, H);
  }
  let lo = Infinity;
  let hi = -Infinity;
  if (src.circular) {
    lo = 0;
    hi = 360;
  } else {
    for (const v of s.v) {
      if (!isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!isFinite(lo)) return true;
  if (hi === lo) {
    hi += 1;
    lo -= 1;
  }
  const top = SPARK_DOT_R + 0.5;
  const room = H - 2 * top;
  const py = (v) => top + room - ((v - lo) / (hi - lo)) * room;
  const gap = sparkStep(s.t);
  ctx.strokeStyle = SPARK_LINE;
  ctx.lineWidth = SPARK_LINE_W;
  ctx.lineJoin = "round";
  ctx.beginPath();
  let open = false;
  for (let i = 0; i < s.t.length; i++) {
    const v = s.v[i];
    if (!isFinite(v)) {
      open = false;
      continue;
    }
    const brk =
      open &&
      (s.t[i] - s.t[i - 1] > gap ||
        (src.circular && Math.abs(v - s.v[i - 1]) > 180));
    const x = px(s.t[i]);
    const y = py(v);
    if (!open || brk) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    open = true;
  }
  ctx.stroke();
  const points = marks.filter((m) => m.point);
  const many = points.length > SPARK_DOT_MAX;
  for (const m of points) {
    const t = (m.x0 + m.x1) / 2;
    const v = sparkValueAt(s, t);
    if (!isFinite(v)) continue;
    ctx.beginPath();
    ctx.arc(px(t), py(v), many ? SPARK_DOT_SMALL_R : SPARK_DOT_R, 0, Math.PI * 2);
    ctx.fillStyle = m.color;
    ctx.fill();
    ctx.lineWidth = many ? 0.8 : 1.2;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
  }
  return true;
}

function sparkValueAt(s, t) {
  let best = NaN;
  let gap = Infinity;
  for (let i = 0; i < s.t.length; i++) {
    const d = Math.abs(s.t[i] - t);
    if (d < gap && isFinite(s.v[i])) {
      gap = d;
      best = s.v[i];
    }
  }
  return gap <= NEIGHBOUR_MAP_MATCH_MS * 2 ? best : NaN;
}

function ensureSparkStyles() {
  if (document.getElementById("wx-ov-spark-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-ov-spark-styles";
  st.textContent = [
    ".wx-ov-alertline{display:flex;align-items:center;gap:12px;min-width:0;}",
    ".wx-ov-alerttext{flex:0 0 auto;min-width:0;}",
    ".wx-ov-sparkslot{flex:1 1 0;min-width:" + SPARK_MIN_W + "px;display:flex;",
    "justify-content:center;}",
    ".wx-ov-spark{display:block;flex:0 1 " + SPARK_W + "px;width:" + SPARK_W + "px;",
    "max-width:100%;height:" + SPARK_H + "px;margin:-" + SPARK_BLEED + "px 0;}",
    "@media (max-width:768px){.wx-ov-sparkslot{min-width:32px;}}",
  ].join("");
  document.head.appendChild(st);
}

function rowSpark(cell, src, f) {
  const line = el("div", "wx-ov-alertline");
  const text = el("span", "wx-ov-alerttext");
  while (cell.firstChild) text.appendChild(cell.firstChild);
  const canvas = el("canvas", "wx-ov-spark");
  canvas.setAttribute("aria-hidden", "true");
  line.appendChild(text);
  const slot = el("div", "wx-ov-sparkslot");
  slot.appendChild(canvas);
  line.appendChild(slot);
  cell.appendChild(line);
  let width = -1;
  const paint = () => {
    const w = Math.round(canvas.clientWidth);
    if (!w || w === width) return;
    width = w;
    drawSpark(canvas, src, f);
  };
  paint();
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(paint).observe(canvas);
  }
}

function alignSparks(table) {
  const list = Array.from(table.querySelectorAll(".wx-ov-alerttext"));
  let max = 0;
  for (const text of list) {
    text.style.width = "";
    text.style.whiteSpace = "nowrap";
  }
  for (const text of list) max = Math.max(max, text.getBoundingClientRect().width);
  for (const text of list) text.style.whiteSpace = "";
  if (!max) return;
  let room = 0;
  for (const text of list) room = Math.max(room, text.parentNode.getBoundingClientRect().width);
  const fit = room - SPARK_W - 2 * SPARK_SLOT_PAD;
  const w = Math.max(SPARK_TEXT_MIN, Math.min(Math.ceil(max) + 1, fit)) + "px";
  for (const text of list) text.style.width = w;
}

function watchSparkAlign(table) {
  if (table._wxSparkAlign) {
    table._wxSparkAlign();
    return;
  }
  let queued = false;
  const run = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (table.isConnected) alignSparks(table);
    });
  };
  table._wxSparkAlign = run;
  if (typeof ResizeObserver === "function") {
    let last = "";
    new ResizeObserver((entries) => {
      const r = entries[entries.length - 1].contentRect;
      const key = Math.round(r.width) + "x" + Math.round(r.height);
      if (key === last) return;
      last = key;
      run();
    }).observe(table);
  }
  run();
}

function overviewSparks(table, fc, hours) {
  ensureSparkStyles();
  const bySuffix = new Map();
  for (const row of table.querySelectorAll(".wx-ov-row")) {
    const f = row._wxFinding;
    const suffix = f ? areaSuffix(f.area) : null;
    if (!f || !f.station || !suffix || !row.firstChild) continue;
    if (!bySuffix.has(suffix)) bySuffix.set(suffix, []);
    bySuffix.get(suffix).push(row);
  }
  const jobs = [];
  for (const [suffix, rows] of bySuffix) {
    const job = loadCharts(fc, hours, suffix)
      .then((c) => {
        if (!c || state.fc !== fc || state.hours !== hours) return;
        for (const row of rows) {
          const f = row._wxFinding;
          const src = sparkSource(c, sparkGridKey(f.area, f.section));
          const cell = row.querySelector(".wx-ov-detail");
          if (!cell || !sparkHas(src, f)) continue;
          rowSpark(cell, src, f);
        }
        watchSparkAlign(table);
      })
      .catch((e) => console.warn("overview sparklines failed", e));
    jobs.push(job);
  }
  return Promise.all(jobs);
}

const OVERVIEW_SHELL_GAP = 8;

function overviewReserve(shell) {
  let reserve = OVERVIEW_SHELL_GAP;
  const px = (v) => parseFloat(v) || 0;

  let node = shell;
  while (node && node !== document.body && node.nodeType === 1) {
    let cs = null;
    try {
      cs = window.getComputedStyle(node);
    } catch (e) {
      cs = null;
    }
    if (cs) {
      reserve += px(cs.marginBottom);
      if (node !== shell) {
        reserve += px(cs.paddingBottom) + px(cs.borderBottomWidth);
      }
    }
    node = node.parentNode;
  }

  const footer = document.querySelector(".al-footer");
  if (footer) {
    const box = footer.getBoundingClientRect();
    if (box.height) {
      let cs = null;
      try {
        cs = window.getComputedStyle(footer);
      } catch (e) {
        cs = null;
      }
      reserve += box.height + (cs ? px(cs.marginTop) + px(cs.marginBottom) : 0);
    }
  }

  return Math.round(reserve);
}

function sizeOverviewShell() {
  const root = activePane() || $main;
  const shell = root && root.querySelector(".wx-ov-shell");
  if (!shell) return;
  const top = shell.getBoundingClientRect().top;
  const avail = window.innerHeight - top - overviewReserve(shell);
  shell.style.height = Math.max(320, Math.round(avail)) + "px";
  const picker = shell.closest(".wx-ov-stack");
  if (picker && typeof picker._wxMapClaim === "function") picker._wxMapClaim();
}

const OV_DEFAULT_TAB = "tab-temp";

const OV_FIND_MAX = 8;

const OV_MAP_FIT_PAD = { top: 44, right: 16, bottom: 30, left: 16 };

function ensureOverviewPickerStyles() {
  if (document.getElementById("wx-ovpick-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-ovpick-styles";
  st.textContent = [
    ".wx-ov-stack{margin-bottom:0;}",
    "@media (min-width:769px){.wx-ov-slot{background:" + NEIGHBOUR_MAP_PAPER + ";",
    "border-radius:var(--radius);}}",
    ".wx-ov-find{position:absolute;top:8px;right:68px;z-index:30;width:150px;}",
    ".wx-nb-map.wx-expanded .wx-ov-find{width:190px;}",
    ".wx-nb-map.wx-nb-map-fixed .wx-ov-find{right:8px;}",
    ".wx-ov-find{transition:opacity .2s ease;}",
    ".wx-nb-map.wx-nb-map-wait .wx-ov-find{opacity:0;pointer-events:none;transition:none;}",
    ".wx-ov-find svg{position:absolute;left:8px;top:7px;width:12px;height:12px;fill:none;",
    "stroke:var(--text-muted);stroke-width:1.5;stroke-linecap:round;pointer-events:none;}",
    ".wx-ov-find-input{display:block;width:100%;height:26px;box-sizing:border-box;margin:0;",
    "font-family:inherit;font-size:12px;font-weight:400;",
    "padding:0 8px 0 25px;color:var(--text);background:#fff;",
    "border:1px solid var(--line);border-radius:var(--radius);outline:none;box-shadow:none;",
    "-webkit-appearance:none;appearance:none;transition:background-color .15s ease,border-color .15s ease;}",
    ".wx-ov-find-input::placeholder{color:var(--text-muted);}",
    ".wx-ov-find-input:hover{background:#fff;}",
    ".wx-ov-find-input:focus{background:#fff;border-color:var(--disabled);}",
    ".wx-ov-find-input::-webkit-search-cancel-button{-webkit-appearance:none;display:none;}",
    ".wx-ov-find-list{display:none;position:absolute;left:0;right:0;top:30px;",
    "background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);",
    "box-shadow:var(--shadow-float);padding:3px 0;max-height:150px;overflow:auto;}",
    ".wx-ov-find-list.on{display:block;}",
    ".wx-ov-find-opt{padding:4px 9px;font-size:12px;font-weight:400;color:var(--text);",
    "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;}",
    ".wx-ov-find-opt.act{background:var(--hover);}",
    ".wx-ov-find-none{padding:4px 9px;font-size:12px;color:var(--text-muted);}",
  ].join("");
  document.head.appendChild(st);
}

function coordFc(at) {
  return (at && at.fc) || UNASSIGNED_FC;
}

function pickableCoords() {
  if (!_nbCoords) return [];
  const offered = new Set(Array.from($fcSelect.options).map((o) => o.value).filter(Boolean));
  const out = [];
  for (const at of _nbCoords.values()) {
    if (!at || !at.name || at.enabled === false) continue;
    if (!offered.has(coordFc(at))) continue;
    out.push(at);
  }
  return out;
}

function mapSearch(slot, fc, onPick) {
  ensureOverviewPickerStyles();
  const find = el("div", "wx-ov-find");
  find.innerHTML =
    '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
    '<circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4 14 14"/></svg>';
  const input = document.createElement("input");
  input.className = "wx-ov-find-input";
  input.type = "search";
  input.placeholder = "Find a station";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("aria-label", "Find a station");
  const list = el("div", "wx-ov-find-list");
  list.setAttribute("role", "listbox");
  find.appendChild(input);
  find.appendChild(list);

  let hits = [];
  let active = -1;

  const markHits = () => {
    if (!_sharedNeighbourMap) return;
    _sharedNeighbourMap.mark(slot, new Set(hits.map((at) => neighbourKey(at.name))));
  };

  const closeList = () => {
    list.className = "wx-ov-find-list";
    active = -1;
  };

  const clearFind = () => {
    input.value = "";
    hits = [];
    closeList();
    markHits();
  };

  const pick = (name) => {
    clearFind();
    input.blur();
    onPick(name);
  };

  const paintList = () => {
    list.innerHTML = "";
    if (!input.value.trim()) {
      closeList();
      return;
    }
    if (!hits.length) {
      list.appendChild(el("div", "wx-ov-find-none", "No matching stations"));
    }
    hits.forEach((at, i) => {
      const opt = el("div", "wx-ov-find-opt" + (i === active ? " act" : ""));
      opt.setAttribute("role", "option");
      opt.textContent = at.name;
      opt.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        pick(at.name);
      });
      opt.addEventListener("mouseenter", () => {
        active = i;
        for (const [j, node] of Array.from(list.children).entries()) {
          node.classList.toggle("act", j === i);
        }
      });
      list.appendChild(opt);
    });
    list.className = "wx-ov-find-list on";
  };

  const search = () => {
    const q = neighbourKey(input.value);
    hits = [];
    active = -1;
    if (q) {
      const scored = [];
      for (const at of pickableCoords()) {
        if (coordFc(at) !== fc) continue;
        const k = neighbourKey(at.name);
        const i = k.indexOf(q);
        if (i < 0) continue;
        scored.push({ at: at, lead: i === 0 ? 0 : 1 });
      }
      scored.sort((a, b) => a.lead - b.lead || a.at.name.localeCompare(b.at.name));
      hits = scored.slice(0, OV_FIND_MAX).map((x) => x.at);
      if (hits.length) active = 0;
    }
    paintList();
    markHits();
  };

  input.addEventListener("focus", () => warmNeighbours(() => {
    if (input.value.trim()) search();
  }));
  input.addEventListener("input", () => warmNeighbours(search));
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      if (!hits.length) return;
      ev.preventDefault();
      const step = ev.key === "ArrowDown" ? 1 : -1;
      active = (active + step + hits.length) % hits.length;
      paintList();
      return;
    }
    if (ev.key === "Enter") {
      ev.preventDefault();
      const at = hits[active >= 0 ? active : 0];
      if (at) pick(at.name);
      return;
    }
    if (ev.key === "Escape") {
      ev.preventDefault();
      clearFind();
      input.blur();
    }
  });
  input.addEventListener("blur", () => {
    setTimeout(closeList, 0);
  });

  find._wxRemark = markHits;
  return find;
}

const OVERVIEW_MAP_WIDTH = 720;

const OVERVIEW_MAP_WIDTH_MAX = 1100;

const OVERVIEW_MAP_WIDTH_SHARE = 0.42;

function overviewMapWidth() {
  const room = Math.round((window.innerWidth || 0) * OVERVIEW_MAP_WIDTH_SHARE);
  return Math.max(OVERVIEW_MAP_WIDTH, Math.min(OVERVIEW_MAP_WIDTH_MAX, room));
}

let _mapRailH = 0;

function mapRailSize() {
  if (isMobile()) return null;
  const fallback = Math.round((window.innerHeight || 0) - stickyOffset() - 2 * PANEL_MARGIN);
  return {
    w: overviewMapWidth(),
    h: Math.max(NEIGHBOUR_MAP_HEIGHT, _mapRailH || fallback),
  };
}

function overviewPicker(fc, shell) {
  ensureNeighbourMapStyles();
  ensureOverviewPickerStyles();
  const stack = el("div", "wx-nb-stack wx-ov-stack");
  const main = el("div", "wx-nb-main");
  main.appendChild(shell);
  const slot = el("div", "wx-nb-map-slot wx-ov-slot");
  if (isMobile()) {
    slot.style.minHeight = NEIGHBOUR_MAP_HEIGHT + 12 + "px";
  } else {
    slot.style.width = overviewMapWidth() + 2 + "px";
    stack.classList.add("has-map");
  }
  slot._wxMapZoomLabels = true;
  slot._wxMapFitPad = OV_MAP_FIT_PAD;
  slot._wxMapLocalOnly = true;
  slot._wxMapFlat = true;
  slot._wxMapSize = () => {
    if (isMobile()) {
      const room = Math.round(slot.clientWidth || 0) - 2;
      return {
        w: room > 0 ? Math.min(NEIGHBOUR_MAP_WIDTH_EXPANDED, room) : NEIGHBOUR_MAP_WIDTH,
        h: NEIGHBOUR_MAP_HEIGHT,
      };
    }
    const tall = Math.round(shell.clientHeight || 0) - 2;
    if (tall > 0) _mapRailH = tall;
    const rail = mapRailSize();
    if (rail) slot.style.width = rail.w + 2 + "px";
    return rail;
  };
  stack.appendChild(main);
  stack.appendChild(slot);

  let shownKey = null;

  const fcNames = () =>
    pickableCoords()
      .filter((at) => coordFc(at) === fc)
      .map((at) => at.name);

  const openHere = (station) => {
    openFindingInTab({ station: station, tab: lastWorkTab() });
  };

  const pick = (name) => {
    const at = stationCoord(name);
    if (!at || coordFc(at) !== fc) return;
    openHere(at.name || name);
  };

  slot._wxMapTool = mapSearch(slot, fc, pick);

  const sync = () => {
    if (state.fc !== fc || !inActivePane(slot)) return;
    const map = sharedNeighbourMap();
    const focus = null;
    const key = focus ? neighbourKey(focus) : "";
    if (key !== shownKey) {
      shownKey = key;
      map.fit();
    }
    const actions = {
      open: (name) => pick(name),
      warm: (name) => {
        const at = stationCoord(name);
        if (!at || coordFc(at) !== fc) return;
        prefetchDetail(at.name || name, lastWorkTab());
      },
    };
    if (focus) {
      const around = neighboursFor(
        focus,
        pickableCoords().map((at) => at.name)
      ).filter((n) => neighbourKey(n) !== key);
      if (around.length) {
        map.show(focus, around, null, slot, actions, false);
        slot._wxMapTool._wxRemark();
        return;
      }
    }
    const names = fcNames().filter((n) => neighbourKey(n) !== key);
    if (!names.length) {
      map.hide(slot);
      return;
    }
    map.show(focus, names, null, slot, actions, true);
    slot._wxMapTool._wxRemark();
  };

  stack._wxPeek = (name, color) => {
    if (_sharedNeighbourMap) _sharedNeighbourMap.peek(slot, name || null, color || null);
  };
  stack._wxMapClaim = () => {
    warmNeighbours(() => {
      if (state.fc !== fc) return;
      sync();
    });
  };
  return stack;
}

let _carryOverride = null;

let _dataPick = null;

function applyDataPick(pane) {
  const pick = _dataPick;
  if (!pick || !pane || pane.dataset.tab !== DATA_TAB) return;
  if (pick.fc !== state.fc || pick.hours !== state.hours) {
    _dataPick = null;
    return;
  }
  const host = pane.querySelector(".wx-data-stack");
  if (!host || typeof host._wxDataShow !== "function") return;
  _dataPick = null;
  host._wxDataShow(pick.station);
}

function openFindingInTab(f) {
  const tabId = f.tab;
  if (!tabId || tabId === OVERVIEW_TAB) return;
  aimMapAt(f.station);
  if (f.station) {
    _detailMode = true;
    _alignDetail = true;
  }
  if (!CARRY_TABS.has(tabId)) {
    _dataPick =
      tabId === DATA_TAB && f.station
        ? { station: f.station, fc: state.fc, hours: state.hours }
        : null;
    renderTab(tabId);
    return;
  }
  _carryOverride = {
    tab: tabId,
    saved: { station: f.station, tab: tabId, pick: null, view: null },
  };
  renderTab(tabId);
}

const LAST_TAB_KEY = "wx-last-tab";

let _lastWorkTab = null;

function lastWorkTab() {
  if (!_lastWorkTab) {
    try {
      const saved = localStorage.getItem(LAST_TAB_KEY);
      if (saved && CARRY_TABS.has(saved)) _lastWorkTab = saved;
    } catch (e) {
      void e;
    }
  }
  return _lastWorkTab || OV_DEFAULT_TAB;
}

function noteWorkTab(tabId) {
  if (!CARRY_TABS.has(tabId) || _lastWorkTab === tabId) return;
  _lastWorkTab = tabId;
  try {
    localStorage.setItem(LAST_TAB_KEY, tabId);
  } catch (e) {
    void e;
  }
}

async function buildOverview(fc, hours) {
  ensureOverviewStyles();
  const box = el("div");

  let findings = [];
  let missing = new Set();
  try {
    const found = await collectFindings(fc, hours);
    findings = found.findings;
    missing = found.missing;
  } catch (e) {
    console.warn("overview failed", e);
    findings = [];
    missing = new Set(AREA_ORDER);
  }

  const shell = el("div", "wx-ov-shell");
  const table = sensorTable(findings, null, missing, {
    onPick: (f) => openFindingInTab(f),
  });
  shell.appendChild(table);
  const picker = overviewPicker(fc, shell);
  box.appendChild(picker);
  const sparks = overviewSparks(table, fc, hours);
  let peeked = null;
  table.addEventListener("pointerover", (ev) => {
    const row = ev.target && ev.target.closest ? ev.target.closest(".wx-ov-row") : null;
    if (!row || row === peeked) return;
    peeked = row;
    const f = row ? row._wxFinding : null;
    picker._wxPeek(row ? row._wxStation || null : null, f ? f.color : null);
  });
  table.addEventListener("pointerleave", () => {
    peeked = null;
    picker._wxPeek(null);
  });
  requestAnimationFrame(sizeOverviewShell);

  if (!isMobile()) {
    const first = findings.find((x) => x.tab !== DATA_TAB);
    whenFree(() => {
      if (state.fc !== fc || state.hours !== hours) return;
      warmDetail(true);
      if (!first) return;
      detailModule()
        .then((m) => m.prefetch(detailOpts(first.station, first.tab)))
        .catch(() => {});
    });
  }

  await Promise.race([
    sparks,
    new Promise((resolve) => setTimeout(resolve, SPARK_WAIT_MS)),
  ]);
  return box;
}

async function buildRh(fc, hours) {
  const c = await loadCharts(fc, hours, "rh");
  if (!c) return unavailable();
  const box = el("div");
  const grid = stationGrid(c, null, { suffix: "rh" });
  const panel = tabPanel(grid);
  const banner = await insightBanner(fc, hours, "rh", panel);
  box.appendChild(insightStack(banner, panel, grid));
  box.appendChild(boxCard(c.rh_distribution));
  box.appendChild(row(
    volcanoGraph(c.rh_volcano, "RH Δ Analysis", VOLCANO_TINT_RH, c),
    ganttRowGraph(emptyChart(withTitle(c.rh100_scatter, "Constant RH Periods (>=12h, range <1%)"), c), c.rh_volcano)
  ));
  return box;
}

async function buildWind(fc, hours) {
  const c = await loadCharts(fc, hours, "wind");
  if (!c) return unavailable();
  const box = el("div");
  const grid = stationGrid(c, [
    { key: "station_grid", label: "Wspd" },
    { key: "station_grid_mx", label: "Mx Spd" },
    { key: "station_grid_dir", label: "Dir" },
  ], { suffix: "wind", barbs: true });
  const panel = tabPanel(grid);
  const banner = await insightBanner(fc, hours, "wind", panel);
  box.appendChild(insightStack(banner, panel, grid));
  box.appendChild(row(
    graph(c.wind_distribution, { height: boxHeight() }),
    graph(c.mx_distribution, { height: boxHeight() })
  ));
  box.appendChild(row(
    rowGraph(emptyChart(withTitle(c.wind_stall_heatmap, "Low Wspd - % of day <1 km/h"), c)),
    rowGraph(emptyChart(withTitle(c.dir_coverage_heatmap, "Direction Concentration - % of day in most frequent 10° window"), c))
  ));
  return box;
}

async function buildTemp(fc, hours) {
  const c = await loadCharts(fc, hours, "temp");
  if (!c) return unavailable();
  const box = el("div");
  const grid = stationGrid(c, null, { suffix: "temp" });
  const panel = tabPanel(grid);
  const banner = await insightBanner(fc, hours, "temp", panel);
  box.appendChild(insightStack(banner, panel, grid));
  box.appendChild(boxCard(c.temp_distribution));
  box.appendChild(row(
    volcanoGraph(c.temp_volcano, "Temperature Δ Analysis", VOLCANO_TINT_TEMP, c),
    ganttRowGraph(emptyChart(withTitle(c.constant_temp_gantt, "Constant Temperature Periods (≥6h, exact value)"), c), c.temp_volcano)
  ));
  return box;
}

async function buildRn1(fc, hours) {
  const c = await loadCharts(fc, hours, "rn1");
  if (!c) return unavailable();
  const box = el("div");
  const grid = stationGrid(c, null, { cumulative: true, suffix: "rn1" });
  const panel = tabPanel(grid);
  const banner = await insightBanner(fc, hours, "rn1", panel);
  box.appendChild(insightStack(banner, panel, grid));
  box.appendChild(boxCard(c.rn1_distribution));
  box.appendChild(row(
    rowGraph(tintMuted(markContext(withTitle(c.precip_diagnostic_dashboard, "Temp vs RH vs Rn_1"), PRECIP_CONTEXT_TRACE), PRECIP_TINT)),
    rowGraph(emptyChart(withTitle(c.precip_silent_sensor, "Silent Rain Gauge Cumulative Zero-Hours"), c))
  ));
  return box;
}

async function buildPower(fc, hours) {
  const c = await loadCharts(fc, hours, "power");
  if (!c) return unavailable();
  const box = el("div");
  const grid = stationGrid(c, null, { suffix: "power" });
  const panel = tabPanel(grid);
  const banner = await insightBanner(fc, hours, "power", panel);
  box.appendChild(insightStack(banner, panel, grid));
  box.appendChild(boxCard(stripTitle(c.power_distribution)));
  box.appendChild(row(
    ganttRowGraph(annotateEmptyPanels(tintMuted(emptyChart(withTitle(c.power_diagnostic_dashboard, "No Daytime Charging"), c), CHARGE_TINT),
                                      "No alerts"),
                  c.vbat_heatmap, compactCategoryRows),
    parcoordsRowGraph(c.vbat_heatmap)
  ));
  return box;
}

function ganttOutagesAt(pd, ev) {
  const out = new Map();
  const rows = pd ? ganttRows(pd.layout) : null;
  if (!rows) return out;
  const owners = ganttRowOwners(rows.labels);
  const rowAt = new Map();
  rows.vals.forEach((v, i) => rowAt.set(Math.round(Number(v)), i));
  for (const pt of (ev && ev.points) || []) {
    const tr = pt && pt.data;
    if (!tr || tr.type !== "bar" || ganttTraceKey(tr) !== GANTT_OUTAGE_NAME) continue;
    const i = rowAt.get(Math.round(Number(pt.y)));
    const name = i === undefined ? null : owners[i];
    if (!name) continue;
    const color = solid(tr.marker && tr.marker.color) || NEIGHBOUR_MAP_RING_FALLBACK;
    out.set(neighbourKey(name), color);
  }
  return out;
}

function wireGanttMapTime(g, onTime) {
  g._wxOnDrawn(() => {
    const pd = g._wxPlotDiv;
    if (!pd || pd._wxGanttTimeWired || typeof pd.on !== "function") return;
    pd._wxGanttTimeWired = true;
    pd.on("plotly_hover", (ev) => {
      const at = ev && Array.isArray(ev.xvals) ? Number(ev.xvals[0]) : NaN;
      onTime(Number.isFinite(at) ? at : 0, ganttOutagesAt(pd, ev));
    });
    pd.on("plotly_unhover", () => onTime(null, null));
  });
}

const DATA_GANTT_CAP = 560;

function dataGantt(fig, onPick, onTime, reveal) {
  ensureDetailStyles();
  const full = wholeGantt(fig);
  const cap = Math.round(DATA_GANTT_CAP * ROW_CARD_SCALE * heightScale());
  const small = isMobile() ? null : compactDataGantt(fig, cap);
  let showAll = !small;
  const whole = () => (showAll || !small ? full : small.fig);
  const g = graph(ganttUnified(whole()), { ownHover: true });
  const node = card(g, null, { expandable: false });
  const view = ganttView(g, whole(), null);
  let more = null;
  if (small) {
    more = rowsToggleBox((all) => {
      showAll = all;
      if (!picked) view.setBase(whole());
    });
    g.style.position = "relative";
    g.appendChild(more);
  }
  if (onTime) wireGanttMapTime(g, onTime);
  let picked = null;

  const head = el("div", "wx-detail-head");
  const title = el("span", "t");
  const close = el("button", null, "Close");
  close.type = "button";
  head.appendChild(title);
  head.appendChild(close);
  head.style.display = "none";
  node.insertBefore(head, g);

  const same = (station) =>
    !!picked && !!station && neighbourKey(picked) === neighbourKey(station);

  const clear = (quiet) => {
    picked = null;
    head.style.display = "none";
    title.textContent = "";
    if (more) more.style.display = "";
    view.setBase(whole());
    if (onPick) onPick(null, !!quiet);
  };

  const drop = () => {
    if (picked) clear(true);
  };

  close.addEventListener("click", () => {
    aimMapAt(null);
    clear();
    leaveDetailMode();
  });

  const show = (station, still) => {
    if (!station || same(station)) return;
    if (inActivePane(node)) aimMapAt(station);
    picked = station;
    title.textContent = station;
    head.style.display = "";
    if (more) more.style.display = "none";
    view.setBase(ganttForStation(fig, station) || ganttNothing(full, station));
    if (onPick) onPick(station);
    if (still) return;
    requestAnimationFrame(() => {
      if (picked !== station) return;
      if (reveal) reveal(node);
      else showPanel(node);
    });
  };

  const toggle = (station, still) => {
    if (same(station)) clear();
    else show(station, still);
  };

  const has = (station) => !!station && !!ganttForStation(fig, station);

  return { node: node, show: show, toggle: toggle, picked: () => picked, has: has, drop: drop };
}

let _dataMapAim = null;

function dataMap(fc, main, view) {
  ensureNeighbourMapStyles();
  ensureOverviewPickerStyles();
  const stack = el("div", "wx-nb-stack wx-data-stack");
  const slot = el("div", "wx-nb-map-slot");
  slot._wxMapSize = mapRailSize;
  slot._wxMapZoomLabels = true;
  slot._wxMapLocalOnly = true;
  slot._wxMapFitPad = OV_MAP_FIT_PAD;
  slot._wxMapHold = true;
  stack.appendChild(main);
  stack.appendChild(slot);
  if (!isMobile()) {
    const w = sharedNeighbourMap().railWidth();
    if (w) {
      slot.style.width = w + "px";
      slot._wxReserved = true;
      stack.classList.add("has-map");
      stack._wxRail = String(w - 2);
    }
  }

  const fcNames = () =>
    pickableCoords()
      .filter((at) => coordFc(at) === fc)
      .map((at) => at.name);

  const pick = (name) => {
    const at = stationCoord(name);
    if (!view || !at || coordFc(at) !== fc) return;
    view.show(at.name || name);
  };

  const actions = { open: (name) => pick(name) };

  slot._wxMapTool = mapSearch(slot, fc, pick);

  let lit = null;
  const source = (xval) => ({
    col: null,
    values: null,
    alerts: xval === null || xval === undefined ? null : lit,
  });

  const sync = () => {
    if (state.fc !== fc || !inActivePane(slot)) return;
    const map = sharedNeighbourMap();
    const aim = _dataMapAim;
    if (aim) {
      _dataMapAim = null;
      map.fit();
      if (view && typeof view.has === "function" && view.has(aim.station)) {
        view.show(aim.station, true);
      } else if (view) {
        view.drop();
      }
    }
    const chosen = view ? view.picked() : null;
    const focus = chosen && stationCoord(chosen) ? chosen : null;
    const key = focus ? neighbourKey(focus) : "";
    const names = fcNames().filter((n) => neighbourKey(n) !== key);
    if (!names.length && !focus) {
      map.hide(slot);
      return;
    }
    map.show(focus, names, source, slot, actions, true);
    slot._wxMapTool._wxRemark();
  };

  stack._wxPeek = (name, color) => {
    if (_sharedNeighbourMap) _sharedNeighbourMap.peek(slot, name || null, color || null);
  };
  stack._wxMapTime = (xval, alerts) => {
    lit = alerts && alerts.size ? alerts : null;
    if (_sharedNeighbourMap) _sharedNeighbourMap.time(xval, slot, null, null);
  };
  stack._wxMapClaim = () => {
    warmNeighbours(() => {
      if (state.fc !== fc) return;
      sync();
    });
  };
  return stack;
}

function dropCarriedDetails() {
  _dataTabCarry = null;
  if (_pendingDetail) {
    _pendingDetail.saved = null;
    _pendingDetail.grid = null;
  }
  for (const entry of tabPanes.values()) {
    const pane = entry && entry.pane;
    if (!pane || !pane.isConnected || pane.dataset.tab === DATA_TAB) continue;
    for (const panel of pane.querySelectorAll(".wx-ov-chart")) {
      if (panel.style.display === "none") continue;
      closeDetailByUser(panel);
    }
  }
}

async function buildData(fc, hours) {
  const c = await loadCharts(fc, hours, DATA_SUFFIX);
  const box = el("div");
  let banner = null;
  let stack = null;
  const mark = (station) => {
    if (!banner) return;
    const key = station ? neighbourKey(station) : null;
    for (const row of banner.querySelectorAll(".wx-ov-row")) {
      row.classList.toggle("sel", !!key && neighbourKey(row._wxStation) === key);
    }
    filterRows(banner, station);
  };
  const view = c && c.data_gantt
    ? dataGantt(
        c.data_gantt,
        (station, quiet) => {
          mark(station);
          if (!station && !quiet) dropCarriedDetails();
          if (stack) stack._wxMapClaim();
        },
        (xval, alerts) => {
          if (stack) stack._wxMapTime(xval, alerts);
        },
        (node) => showFilteredView(banner, node)
      )
    : null;
  const pick = view ? (f) => view.toggle(f.station) : () => {};
  banner = await insightBanner(fc, hours, DATA_SUFFIX, null, pick);
  const main = el("div", "wx-nb-main");
  if (isMobile()) box.appendChild(banner);
  else main.appendChild(banner);
  main.appendChild(view ? view.node : unavailable());
  stack = dataMap(fc, main, view);
  stack._wxDataShow = (station) => {
    if (view && station) view.show(station);
  };
  stack._wxDataPicked = () => (view ? view.picked() : null);
  stack._wxDataDrop = () => {
    if (view) view.drop();
  };
  box.appendChild(stack);
  let peeked = null;
  banner.addEventListener("pointerover", (ev) => {
    const row = ev.target && ev.target.closest ? ev.target.closest(".wx-ov-row") : null;
    if (!row || row === peeked) return;
    peeked = row;
    const f = row ? row._wxFinding : null;
    stack._wxPeek(row ? row._wxStation || null : null, f ? f.color : null);
  });
  banner.addEventListener("pointerleave", () => {
    peeked = null;
    stack._wxPeek(null);
  });
  return box;
}

let _detailModule = null;

let _detailRef = null;

function resetHistorical() {
  if (!_detailModule) return;
  _detailModule.then(
    (m) => {
      if (typeof m.resetHistorical === "function") m.resetHistorical();
    },
    () => {}
  );
}

function dropDataPick() {
  const entry = tabPanes.get(DATA_TAB);
  const stack = entry && entry.pane ? entry.pane.querySelector(".wx-data-stack") : null;
  if (stack && typeof stack._wxDataDrop === "function") stack._wxDataDrop();
}

function closeDetailByUser(panel) {
  resetHistorical();
  closeOverviewChart(panel);
  dropDataPick();
}

function detailModule() {
  if (!_detailModule) {
    _detailModule = import("./detail.js").then((m) => {
      _detailRef = m;
      return m;
    });
    _detailModule.catch(() => { _detailModule = null; });
  }
  return _detailModule;
}

let _warmedEngine = false;
let _warmScheduled = false;

function warmDetail(engine) {
  detailModule()
    .then((m) => {
      m.warmConfig();
      if (engine && !_warmedEngine) {
        _warmedEngine = true;
        m.warmEngine();
      }
    })
    .catch(() => {});
}

function scheduleWarm() {
  if (_warmScheduled) return;
  _warmScheduled = true;
  whenFree(() => warmDetail(!isMobile()));
}

const TAB_SUFFIX = {
  "tab-overview": "data",
  "tab-rh": "rh",
  "tab-wind": "wind",
  "tab-temp": "temp",
  "tab-rn1": "rn1",
  "tab-power": "power",
  [DATA_TAB]: DATA_SUFFIX,
};

function detailOpts(station, tabId, forHours) {
  const fc = state.fc;
  const ahead = !!forHours && forHours !== state.hours;
  const hours = ahead ? forHours : state.hours;
  const tab = tabId || state.activeTab;
  return {
    station: station,
    tab: tab,
    hours: hours,
    fc: fc,
    tabSuffix: TAB_SUFFIX[tab] || null,
    range: ahead ? null : state.range,
    getChart: (suffix) => loadCharts(fc, hours, suffix),
    peekChart: (suffix) => peekCharts(fc, hours, suffix),
  };
}

const PREFETCH_DWELL_MS = 350;

let _prefetchTimer = 0;

function prefetchDetail(station, tabId) {
  if (!station || !state.fc) return;
  warmStationTiles(station);
  if (_prefetchTimer) clearTimeout(_prefetchTimer);
  const fc = state.fc;
  const hours = state.hours;
  _prefetchTimer = setTimeout(() => {
    _prefetchTimer = 0;
    whenFree(() => {
      if (state.fc !== fc || state.hours !== hours) return;
      warmDetail(true);
      if (window.Plotly && typeof window.Plotly.wxLoad === "function") {
        window.Plotly.wxLoad().catch(() => {});
      }
      detailModule()
        .then((m) => m.prefetch(detailOpts(station, tabId)))
        .catch(() => {});
    });
  }, PREFETCH_DWELL_MS);
}

function warmReopen(saved) {
  const tabId = saved && saved.station ? saved.tab || state.activeTab : null;
  if (!tabId || tabId === DATA_TAB || tabId === OVERVIEW_TAB) return false;
  const opts = detailOpts(saved.station, tabId);
  detailModule()
    .then((m) => m.warm(opts))
    .catch(() => {});
  return true;
}

function cancelPrefetch() {
  if (!_prefetchTimer) return;
  clearTimeout(_prefetchTimer);
  _prefetchTimer = 0;
}

function ensureDetailStyles() {
  if (document.getElementById("wx-detail-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-detail-styles";
  st.textContent = [
    ".wx-detail-head{display:flex;align-items:center;gap:10px;margin-bottom:8px;}",
    ".wx-detail-head .t{flex:1 1 auto;min-width:0;font-size:14px;font-weight:700;",
    "overflow:hidden;text-overflow:ellipsis;",
    "white-space:nowrap;}",
    ".wx-detail-head button{flex:0 0 auto;font-size:12px;padding:4px 11px;}",
    ".wx-detail-body{min-height:0;}",
    ".wx-detail-controls{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:4px;}",
    ".wx-detail-controls > .t{align-self:flex-end;flex:0 1 auto;min-width:0;",
    "max-width:260px;margin-right:6px;font-size:14px;font-weight:700;",
    "line-height:28px;overflow:hidden;",
    "text-overflow:ellipsis;white-space:nowrap;}",
    ".wx-detail-spacer{visibility:hidden;flex:0 0 0;width:0;min-width:0;",
    "overflow:hidden;}",
    ".al-loading.wx-detail-hold{padding:0;box-sizing:border-box;}",
    ".wx-detail-controls > .wx-detail-close{align-self:flex-end;flex:0 0 auto;",
    "margin-left:auto;font-size:12px;padding:4px 11px;min-height:28px;}",
    ".wx-detail-control{display:flex;flex-direction:column;gap:2px;min-width:150px;}",
    ".wx-detail-control label{font-size:12px;}",
    ".wx-detail-select{font-family:inherit;font-size:12px;font-weight:400;",
    "color:var(--text);background:var(--surface);",
    "border:1px solid var(--line);border-radius:var(--radius);padding:4px 8px;",
    "min-height:28px;box-sizing:border-box;cursor:pointer;}",
    ".wx-detail-select:hover{border-color:var(--line-strong);}",
    ".wx-detail-msg{padding:40px 8px;font-size:13px;line-height:1.6;",
    "color:var(--text-muted);text-align:center;}",
    "@media (min-width:769px){.wx-detail-plot .nsewdrag{cursor:crosshair!important;}}",
    "@media (max-width:768px){.wx-detail-control{min-width:0;flex:1 1 100%;}",
    ".wx-detail-select{min-height:44px;font-size:16px;}",
    ".wx-detail-head button{min-height:40px;}}",
  ].join("");
  document.head.appendChild(st);
}

function gridPointStation(wrap, pd, ev) {
  const known = new Map();
  for (const name of wrap._wxStations || []) known.set(neighbourKey(name), name);
  if (!known.size) return null;
  const pts = ((ev && ev.points) || []).filter((p) => p && p.data);
  if (!pts.length) return null;
  const local = (name) => (name ? known.get(neighbourKey(name)) || null : null);
  if (wrap._wxOverlay) {
    const lines = pts.filter((p) => !isAlertTrace(p.data));
    const pt = nearestGridPointIn(pd, ev, lines.length ? lines : pts);
    if (!pt) return null;
    return local(typeof pt.data.name === "string" ? pt.data.name : null) ||
      local(gridTraceStation(pt.data));
  }
  const axes = wrap._wxAxisStations;
  const found = new Set();
  for (const pt of pts) {
    const name =
      local(axes && axes.get(pt.data.xaxis || "x")) || local(gridTraceStation(pt.data));
    if (name) found.add(name);
  }
  return found.size === 1 ? found.values().next().value : null;
}

function nearestGridPointIn(pd, ev, pts) {
  const e = ev && ev.event;
  if (!e || typeof e.clientY !== "number" || !pd) return pts.length === 1 ? pts[0] : null;
  const my = e.clientY - pd.getBoundingClientRect().top;
  let best = null;
  let gap = Infinity;
  for (const p of pts) {
    const ya = p.yaxis;
    const y = Number(p.y);
    if (!ya || typeof ya.l2p !== "function" || !Number.isFinite(y)) continue;
    const d = Math.abs(ya.l2p(y) + ya._offset - my);
    if (d < gap) {
      gap = d;
      best = p;
    }
  }
  return best;
}

function wireGridPointClicks(wrap) {
  const pd = wrap._wxGridPlot;
  if (!pd || typeof pd.on !== "function" || pd._wxPointPickWired) return;
  pd._wxPointPickWired = true;
  ensureStationPickStyles();
  let hot = null;
  const setHot = (name) => {
    if (name === hot) return;
    hot = name;
    pd.classList.toggle("wx-stn-hot", !!name);
    pd.style.cursor = name ? "pointer" : "";
  };
  const once = singleClick(pd);
  pd.on("plotly_click", (ev) => {
    const name = gridPointStation(wrap, pd, ev);
    const panel = wrap._wxPanel;
    if (!name || !panel) return;
    once(() => {
      cancelPrefetch();
      openStationFromChart({ panel: panel, tab: state.activeTab }, name);
    });
  });
  pd.on("plotly_hover", (ev) => {
    const name = gridPointStation(wrap, pd, ev);
    setHot(name);
    if (name) prefetchDetail(name, state.activeTab);
    else cancelPrefetch();
  });
  pd.on("plotly_unhover", () => {
    setHot(null);
    cancelPrefetch();
  });
}

const ZOOM_DRAG_MIN_PX = 3;

function ensureGridZoomStyles() {
  if (document.getElementById("wx-gridzoom-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-gridzoom-styles";
  st.textContent = [
    ".station-grid .js-plotly-plot.wx-zooming .zoombox{",
    "fill:rgba(45,45,45,.16)!important;}",
    ".station-grid .js-plotly-plot .zoombox-corners{fill:var(--surface)!important;",
    "stroke:var(--text)!important;stroke-width:1.5!important;}",
  ].join("");
  document.head.appendChild(st);
}

function wireGridZoom(wrap) {
  const pd = wrap._wxGridPlot;
  if (!pd || pd._wxZoomWired) return;
  pd._wxZoomWired = true;
  ensureGridZoomStyles();

  let active = false;
  let x0 = 0;
  let y0 = 0;

  const onMove = (ev) => {
    if (active) return;
    if (
      Math.abs(ev.clientX - x0) < ZOOM_DRAG_MIN_PX &&
      Math.abs(ev.clientY - y0) < ZOOM_DRAG_MIN_PX
    ) {
      return;
    }
    active = true;
    pd.classList.add("wx-zooming");
  };

  const stop = () => {
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("mouseup", stop, true);
    window.removeEventListener("blur", stop);
    if (!active) return;
    active = false;
    pd.classList.remove("wx-zooming");
  };

  pd.addEventListener("mousedown", (ev) => {
    if (ev.button !== 0) return;
    active = false;
    x0 = ev.clientX;
    y0 = ev.clientY;
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("mouseup", stop, true);
    window.addEventListener("blur", stop);
  }, true);
}

function ensureGridSpikeStyles() {
  if (document.getElementById("wx-gridspike-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-gridspike-styles";
  st.textContent = [
    ".wx-graph{position:relative;}",
    ".wx-grid-spike{position:absolute;left:0;top:0;width:0;height:0;",
    "border-left:1px dotted var(--line-strong);pointer-events:none;",
    "opacity:0;z-index:4;}",
    ".wx-grid-spike.on{opacity:.9;}",
  ].join("");
  document.head.appendChild(st);
}

function fullXAxis(fl, id) {
  const key = !id || id === "x" ? "xaxis" : "xaxis" + id.slice(1);
  return fl[key] || null;
}

function anchoredYAxis(fl, xa) {
  const anchor =
    typeof xa.anchor === "string" && xa.anchor.charAt(0) === "y" ? xa.anchor : "y";
  return fl[anchor === "y" ? "yaxis" : "yaxis" + anchor.slice(1)] || null;
}

function axisValue(xa, v) {
  if (!xa) return null;
  try {
    const c = typeof xa.d2c === "function" ? xa.d2c(v) : Number(v);
    return isFinite(c) ? c : null;
  } catch (e) {
    return null;
  }
}

function hoverAxis(pd, pt) {
  const fl = pd && pd._fullLayout;
  if (!fl || !pt) return null;
  if (pt.xaxis && typeof pt.xaxis._offset === "number") return pt.xaxis;
  return fullXAxis(fl, (pt.data && pt.data.xaxis) || "x");
}

function gridSpikeVertical(pd, xa) {
  const fl = pd && pd._fullLayout;
  if (!fl || !xa || typeof xa._offset !== "number") return null;

  const group = xa.matches || xa._id;
  let top = Infinity;
  let bottom = -Infinity;

  for (const key of Object.keys(fl)) {
    if (!/^xaxis\d*$/.test(key)) continue;
    const ax = fl[key];
    if (!ax || ax.visible === false) continue;
    if ((ax.matches || ax._id) !== group) continue;
    const ya = anchoredYAxis(fl, ax);
    if (!ya || typeof ya._offset !== "number" || !ya._length) continue;
    top = Math.min(top, ya._offset);
    bottom = Math.max(bottom, ya._offset + ya._length);
  }

  if (!(bottom > top)) {
    const ya = anchoredYAxis(fl, xa);
    if (!ya || typeof ya._offset !== "number" || !ya._length) return null;
    top = ya._offset;
    bottom = ya._offset + ya._length;
  }

  return { top: top, height: bottom - top };
}

const HOVER_HOLD_MS = 160;

function panelPlot(panel) {
  if (!panel || panel.style.display === "none") return null;
  const pd = panel.querySelector(".wx-detail-plot");
  return pd && pd._fullLayout && typeof pd.on === "function" ? pd : null;
}

function gridAxisForStation(wrap, station) {
  const map = wrap && wrap._wxAxisStations;
  if (!map || !station) return null;
  for (const [id, name] of map) {
    if (name === station) return id;
  }
  return null;
}

function gridTopAxis(pd) {
  const fl = pd && pd._fullLayout;
  if (!fl) return null;
  let best = null;
  let top = Infinity;
  for (const key of Object.keys(fl)) {
    if (!/^xaxis\d*$/.test(key)) continue;
    const xa = fl[key];
    if (!xa || xa.visible === false || typeof xa._offset !== "number") continue;
    const ya = anchoredYAxis(fl, xa);
    if (!ya || typeof ya._offset !== "number") continue;
    if (ya._offset < top) {
      top = ya._offset;
      best = xa;
    }
  }
  return best;
}

function gridHoverAt(wrap, station, xval) {
  const pd = wrap && wrap._wxGridPlot;
  const fl = pd && pd._fullLayout;
  if (!fl) return;
  const id = gridAxisForStation(wrap, station);
  let xa = id ? fullXAxis(fl, id) : null;
  if (!xa || xa.visible === false || typeof xa._offset !== "number") {
    xa = gridTopAxis(pd);
  }
  if (!xa) return;
  if (typeof wrap._wxSpikeAt === "function") wrap._wxSpikeAt(xa, xval);
}

function gridHoverOff(wrap) {
  const pd = wrap && wrap._wxGridPlot;
  if (pd && pd.matches && pd.matches(":hover")) return;
  if (wrap && typeof wrap._wxSpikeOff === "function") wrap._wxSpikeOff();
}

const DETAIL_ALERT_TRACE = "Alerts";

function detailAlertAt(pd, xval) {
  if (!pd || !Array.isArray(pd.data) || !Number.isFinite(xval)) return null;
  for (const tr of pd.data) {
    if (!tr || tr.name !== DETAIL_ALERT_TRACE || tr.visible === "legendonly") continue;
    const xs = decodeArray(tr.x) || [];
    const raw = tr.marker && tr.marker.color;
    const colors = Array.isArray(raw) ? raw : null;
    for (let i = 0; i < xs.length; i++) {
      const t = gridTimeMs(xs[i]);
      if (!Number.isFinite(t) || Math.abs(t - xval) > NEIGHBOUR_MAP_MATCH_MS) continue;
      return (colors ? colors[i] : raw) || NEIGHBOUR_MAP_RING_FALLBACK;
    }
  }
  for (const sh of (pd.layout && pd.layout.shapes) || []) {
    if (!sh || sh.type !== "rect" || sh.xref !== "x") continue;
    const a = gridTimeMs(sh.x0);
    const b = gridTimeMs(sh.x1);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (xval >= Math.min(a, b) && xval <= Math.max(a, b)) {
      return sh.fillcolor || NEIGHBOUR_MAP_RING_FALLBACK;
    }
  }
  return null;
}

function wirePanelHover(panel) {
  const wrap = panel && panel._wxGrid;
  const dpd = panelPlot(panel);
  if (!wrap || !dpd || dpd._wxLinkWired) return;
  dpd._wxLinkWired = true;

  let timer = 0;
  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
  };

  const mapTime = (xval) => {
    if (typeof wrap._wxMapTime !== "function") return;
    const ring = xval === null || xval === undefined ? null : detailAlertAt(dpd, xval);
    wrap._wxMapTime(xval, panel._wxStation, ring);
  };

  dpd.on("plotly_hover", (ev) => {
    cancel();
    const pt = ev && ev.points && ev.points[0];
    const xval = pt ? axisValue(hoverAxis(dpd, pt), pt.x) : null;
    if (xval !== null) mapTime(xval);
    if (!wrap._wxStacked || xval === null) return;
    gridHoverAt(wrap, panel._wxStation, xval);
  });
  const leave = () => {
    cancel();
    mapTime(null);
    if (!wrap._wxStacked) return;
    timer = setTimeout(() => {
      timer = 0;
      gridHoverOff(wrap);
    }, HOVER_HOLD_MS);
  };
  dpd.on("plotly_unhover", leave);
  onPlotLeave(dpd, leave);

  wirePanelRangeSync(panel, dpd);
}

const RANGE_ECHO_MS = 250;

const RANGE_SYNC_MS = 80;

const RANGE_KEY_RE = /^xaxis\d*\.(range|autorange)/;

let _rangeEchoTarget = null;
let _rangeEchoAt = 0;

function rangeEchoIs(gd) {
  return !!_rangeEchoTarget && _rangeEchoTarget.deref() === gd;
}

function rangeEcho(gd) {
  return rangeEchoIs(gd) && Date.now() - _rangeEchoAt < RANGE_ECHO_MS;
}

function isRangeEvent(e) {
  if (!e) return false;
  for (const key of Object.keys(e)) {
    if (RANGE_KEY_RE.test(key)) return true;
  }
  return false;
}

function anchorXAxisKey(fl) {
  if (!fl) return null;
  for (const key of Object.keys(fl)) {
    if (!/^xaxis\d*$/.test(key)) continue;
    const xa = fl[key];
    if (!xa || xa.visible === false || typeof xa._offset !== "number") continue;
    if (!xa.matches) return key;
  }
  return null;
}

function axisRange(fl, key) {
  const xa = fl && fl[key];
  const r = xa && xa.range;
  return Array.isArray(r) && r.length === 2 ? [r[0], r[1]] : null;
}

function rangeValue(xa, v) {
  try {
    const n = typeof xa.r2l === "function" ? xa.r2l(v) : Number(v);
    return isFinite(n) ? n : NaN;
  } catch (e) {
    return NaN;
  }
}

function rangeMatches(xa, a, b) {
  if (!xa || !a || !b) return false;
  const a0 = rangeValue(xa, a[0]);
  const a1 = rangeValue(xa, a[1]);
  const b0 = rangeValue(xa, b[0]);
  const b1 = rangeValue(xa, b[1]);
  if (!isFinite(a0) || !isFinite(a1) || !isFinite(b0) || !isFinite(b1)) return false;
  const span = Math.abs(a1 - a0) || 1;
  const tol = span * 1e-4;
  return Math.abs(a0 - b0) < tol && Math.abs(a1 - b1) < tol;
}

function eventRange(e, key) {
  if (!e) return null;
  const whole = e[key + ".range"];
  if (Array.isArray(whole) && whole.length === 2) return [whole[0], whole[1]];
  const lo = e[key + ".range[0]"];
  const hi = e[key + ".range[1]"];
  if (lo !== undefined && hi !== undefined) return [lo, hi];
  for (const k of Object.keys(e)) {
    const m = /^(xaxis\d*)\.range\[0\]$/.exec(k);
    if (!m) continue;
    const top = e[m[1] + ".range[1]"];
    if (top !== undefined) return [e[k], top];
  }
  for (const k of Object.keys(e)) {
    if (!/^xaxis\d*\.range$/.test(k)) continue;
    const v = e[k];
    if (Array.isArray(v) && v.length === 2) return [v[0], v[1]];
  }
  return null;
}

function pushRange(gd, key, range, done) {
  const finish = () => {
    if (typeof done === "function") done();
  };
  if (!gd || !range || !window.Plotly || typeof Plotly.relayout !== "function") {
    finish();
    return;
  }
  _rangeEchoTarget = new WeakRef(gd);
  _rangeEchoAt = Date.now();
  const patch = {};
  patch[key + ".autorange"] = false;
  patch[key + ".range"] = [range[0], range[1]];
  try {
    const p = Plotly.relayout(gd, patch);
    if (p && typeof p.then === "function") {
      p.then(
        () => {
          if (rangeEchoIs(gd)) _rangeEchoAt = Date.now();
          finish();
        },
        finish
      );
    } else {
      finish();
    }
  } catch (e) {
    void e;
    finish();
  }
}

function wireRangeSync(gd, srcKeyOf, dstOf) {
  if (!gd || typeof gd.on !== "function") return;
  let queued = null;
  let busy = false;
  let timer = 0;

  const flush = () => {
    if (busy || !queued) return;
    const range = queued;
    queued = null;
    const dst = dstOf();
    if (!dst) return;
    const cur = axisRange(dst.gd._fullLayout, dst.key);
    if (rangeMatches(dst.gd._fullLayout[dst.key], range, cur)) return;
    busy = true;
    pushRange(dst.gd, dst.key, range, () => {
      busy = false;
      flush();
    });
  };

  const queue = (range) => {
    if (!range) return;
    queued = range;
    flush();
  };

  gd.on("plotly_relayouting", (e) => {
    if (rangeEcho(gd)) return;
    const key = srcKeyOf();
    if (!key) return;
    queue(eventRange(e, key));
  });

  gd.on("plotly_relayout", (e) => {
    if (rangeEcho(gd) || !isRangeEvent(e)) return;
    const key = srcKeyOf();
    if (!key) return;
    queue(axisRange(gd._fullLayout, key) || eventRange(e, key));
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      const settled = srcKeyOf();
      if (settled) queue(axisRange(gd._fullLayout, settled));
    }, RANGE_SYNC_MS);
  });
}

function wireGridRangeSync(wrap) {
  const pd = wrap._wxGridPlot;
  if (!pd || typeof pd.on !== "function" || pd._wxRangeWired) return;
  pd._wxRangeWired = true;
  wireRangeSync(
    pd,
    () => (wrap._wxStacked ? anchorXAxisKey(pd._fullLayout) : null),
    () => {
      if (!wrap._wxStacked) return null;
      const dpd = panelPlot(wrap._wxPanel);
      return dpd ? { gd: dpd, key: "xaxis" } : null;
    }
  );
}

const Y_RANGE_KEY_RE = /^yaxis\d*\.range/;

function wireGridFit(wrap) {
  const pd = wrap._wxGridPlot;
  if (!pd || typeof pd.on !== "function" || pd._wxFitWired) return;
  pd._wxFitWired = true;
  pd.on("plotly_relayout", (e) => {
    if (!wrap._wxStacked || !isRangeEvent(e)) return;
    for (const key of Object.keys(e)) {
      if (Y_RANGE_KEY_RE.test(key)) return;
    }
    if (typeof wrap._wxRefit === "function") wrap._wxRefit();
  });
}

function wirePanelRangeSync(panel, dpd) {
  const wrap = panel && panel._wxGrid;
  if (!wrap || !dpd) return;
  wireRangeSync(
    dpd,
    () => (wrap._wxStacked ? "xaxis" : null),
    () => {
      const pd = wrap._wxStacked ? wrap._wxGridPlot : null;
      const key = pd ? anchorXAxisKey(pd._fullLayout) : null;
      return key ? { gd: pd, key: key } : null;
    }
  );
}

function wireGridMapTime(wrap) {
  const pd = wrap._wxGridPlot;
  if (!pd || typeof pd.on !== "function" || pd._wxMapTimeWired) return;
  pd._wxMapTimeWired = true;
  const send = (xval, station) => {
    if (typeof wrap._wxMapTime === "function") wrap._wxMapTime(xval, station);
  };
  const nearest = (ev, pts) => {
    const e = ev && ev.event;
    const box = pd.getBoundingClientRect();
    if (!e || typeof e.clientY !== "number") return pts.length === 1 ? pts[0] : null;
    const my = e.clientY - box.top;
    let best = null;
    let gap = Infinity;
    for (const p of pts) {
      const ya = p.yaxis;
      const y = Number(p.y);
      if (!ya || typeof ya.l2p !== "function" || !Number.isFinite(y)) continue;
      const d = Math.abs(ya.l2p(y) + ya._offset - my);
      if (d < gap) {
        gap = d;
        best = p;
      }
    }
    return best;
  };
  const stationOf = (ev) => {
    const pts = ((ev && ev.points) || []).filter((p) => p && p.data && !isAlertTrace(p.data));
    if (!pts.length) return null;
    if (wrap._wxOverlay) {
      const pt = nearest(ev, pts);
      return pt && typeof pt.data.name === "string" ? pt.data.name : null;
    }
    const pt = pts[0];
    const axes = wrap._wxAxisStations;
    return (axes && axes.get(pt.data.xaxis || "x")) || gridTraceStation(pt.data) || null;
  };
  pd.on("plotly_hover", (ev) => {
    const pt = ev && ev.points && ev.points[0];
    const xval = pt ? axisValue(hoverAxis(pd, pt), pt.x) : null;
    if (xval !== null) send(xval, stationOf(ev));
  });
  pd.on("plotly_unhover", () => send(null));
  onPlotLeave(pd, () => send(null));
}

function wireGridSpike(wrap) {
  const pd = wrap._wxGridPlot;
  const host = wrap._wxGraphWrap;
  if (!pd || !host || typeof pd.on !== "function" || pd._wxSpikeWired) return;
  pd._wxSpikeWired = true;

  ensureGridSpikeStyles();
  const line = el("div", "wx-grid-spike");
  host.appendChild(line);

  let timer = 0;
  let linkTimer = 0;
  let raf = 0;
  let pending = null;
  let offsets = null;
  const spans = new Map();

  const linkedOff = () => {
    if (!wrap._wxStacked) return;
    if (linkTimer) clearTimeout(linkTimer);
    linkTimer = setTimeout(() => {
      linkTimer = 0;
      const dpd = panelPlot(wrap._wxPanel);
      if (!dpd || (dpd.matches && dpd.matches(":hover"))) return;
      if (typeof dpd._wxSpikeOff === "function") dpd._wxSpikeOff();
    }, HOVER_HOLD_MS);
  };

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
  };

  const invalidate = () => {
    offsets = null;
    spans.clear();
  };

  const originOf = () => {
    if (offsets) return offsets;
    const base = pd.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    offsets = { x: base.left - box.left, y: base.top - box.top };
    return offsets;
  };

  const spanOf = (xa) => {
    const key = (xa && xa._id) || "x";
    if (spans.has(key)) return spans.get(key);
    const span = gridSpikeVertical(pd, xa);
    spans.set(key, span);
    return span;
  };

  const hide = () => {
    cancel();
    pending = null;
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    line.className = "wx-grid-spike";
  };

  const paint = () => {
    raf = 0;
    const job = pending;
    pending = null;
    if (!job) return;
    const span = spanOf(job.xa);
    let px = NaN;
    try {
      px = job.xa.c2p(job.xval);
    } catch (e) {
      void e;
    }
    if (!span || !isFinite(px)) {
      line.className = "wx-grid-spike";
      return;
    }
    const origin = originOf();
    line.style.left = Math.round(origin.x + job.xa._offset + px) + "px";
    line.style.top = Math.round(origin.y + span.top) + "px";
    line.style.height = Math.round(span.height) + "px";
    line.className = "wx-grid-spike on";
  };

  const place = (xa, xval) => {
    if (!xa || typeof xa._offset !== "number") {
      hide();
      return false;
    }
    pending = { xa: xa, xval: xval };
    if (!raf) raf = requestAnimationFrame(paint);
    return true;
  };

  pd._wxSpikeAt = place;
  pd._wxSpikeOff = hide;
  wrap._wxSpikeAt = place;
  wrap._wxSpikeOff = hide;

  pd.on("plotly_hover", (ev) => {
    cancel();
    const pt = ev && ev.points && ev.points[0];
    const xa = hoverAxis(pd, pt);
    const xval = pt ? axisValue(xa, pt.x) : null;
    if (!xa || xval === null) {
      hide();
      return;
    }
    place(xa, xval);
    if (!wrap._wxStacked) return;
    if (linkTimer) {
      clearTimeout(linkTimer);
      linkTimer = 0;
    }
    const dpd = panelPlot(wrap._wxPanel);
    if (dpd && typeof dpd._wxSpikeAt === "function") dpd._wxSpikeAt(xval);
  });
  pd.on("plotly_unhover", () => {
    cancel();
    timer = setTimeout(() => {
      timer = 0;
      line.className = "wx-grid-spike";
    }, HOVER_HOLD_MS);
    linkedOff();
  });
  pd.on("plotly_relayout", () => {
    invalidate();
    hide();
  });
  pd.on("plotly_afterplot", invalidate);
  onPlotLeave(pd, () => {
    hide();
    linkedOff();
  });
}

function captureStationAnnotations(fig, names) {
  const anns = (fig && fig.layout && fig.layout.annotations) || [];
  if (!anns.length || !names || !names.length) return;
  const known = new Set(names);
  for (const a of anns) {
    if (!a || typeof a.text !== "string") continue;
    if (!known.has(a.text.replace(/<[^>]*>/g, "").trim())) continue;
    a.captureevents = true;
  }
}

function annotationStation(ev, known) {
  const a = ev && ev.annotation;
  if (!a || typeof a.text !== "string") return null;
  const name = a.text.replace(/<[^>]*>/g, "").trim();
  return known.has(name) ? name : null;
}

function markStationCursors(pd, known) {
  if (!pd || !pd.querySelectorAll) return;
  for (const n of pd.querySelectorAll(".annotation text")) {
    const name = (n.textContent || "").trim();
    if (!known.has(name)) continue;
    n.style.cursor = "pointer";
    const host = (n.closest && n.closest(".annotation")) || n;
    host.style.cursor = "pointer";
  }
}

function wireGridNameClicks(wrap, pd) {
  if (pd._wxNameWired) return;
  const known = new Set(wrap._wxStations || []);
  if (!known.size) return;
  pd._wxNameWired = true;
  const once = singleClick(pd);
  pd.on("plotly_clickannotation", (ev) => {
    const name = annotationStation(ev, known);
    const panel = wrap._wxPanel;
    if (!name || !panel) return;
    once(() => {
      cancelPrefetch();
      openStationFromChart({ panel: panel, tab: state.activeTab }, name);
    });
  });
  pd.on("plotly_hoverannotation", (ev) => {
    const name = annotationStation(ev, known);
    if (name) prefetchDetail(name, state.activeTab);
  });
  pd.on("plotly_unhoverannotation", () => cancelPrefetch());
  pd.on("plotly_afterplot", () => markStationCursors(pd, known));
  markStationCursors(pd, known);
}

function wireGridStationClicks(wrap, g) {
  const run = () => {
    const pd = wrap._wxGridPlot;
    if (!pd || typeof pd.on !== "function") return;
    wireGridNameClicks(wrap, pd);
    wireGridPointClicks(wrap);
    wireGridSpike(wrap);
    wireGridMapTime(wrap);
    wireGridHoverReach(wrap);
    wireChartHover(wrap._wxGridPlot);
    wireGridRangeSync(wrap);
    wireGridFit(wrap);
    wireGridZoom(wrap);
  };

  wrap._wxRewire = run;
  if (g && typeof g._wxOnDrawn === "function") g._wxOnDrawn(run);
}

const TABS = [
  { id: OVERVIEW_TAB, label: "Overview", build: buildOverview },
  { id: "tab-rh",    label: "RH",    build: buildRh },
  { id: "tab-wind",  label: "Wind",  build: buildWind },
  { id: "tab-temp",  label: "Temp",  build: buildTemp },
  { id: "tab-rn1",   label: "Precip", build: buildRn1 },
  { id: "tab-power", label: "Power", build: buildPower },
  { id: DATA_TAB,    label: "Data",  build: buildData },
];

const state = { fc: null, hours: 72, activeTab: OVERVIEW_TAB, range: null };

const $main = document.getElementById("al-main-content");
const $footer = document.getElementById("al-timing-diag");
const $fcSelect = document.getElementById("al-fc-select");
const $rangeSelect = document.getElementById("al-range-select");
const $connError = document.getElementById("conn-error");

function showConnError(e) {
  if (!$connError) return;
  $connError.textContent =
    "Could not load the fire centre list from " + CONFIG_BASE +
    " (" + ((e && e.message) || e) + ").";
  $connError.style.display = "block";
}

function clearConnError() {
  if (!$connError) return;
  $connError.textContent = "";
  $connError.style.display = "none";
}

const _resizeHooks = new Set();

let _resizeTimer = 0;

function keepRowVisible() {
  const root = activePane();
  const panel = root && root.querySelector(".wx-ov-chart");
  if (panel && panel._wxRow && panel._wxRow.isConnected) {
    revealRow(panel._wxRow);
  }
}

let _resizeDirty = false;

function runResizeHooks() {
  const active = activePane();
  _resizeDirty = false;
  for (const hook of Array.from(_resizeHooks)) {
    if (!hook.node.isConnected) {
      _resizeHooks.delete(hook);
      continue;
    }
    const pane = hook.node.closest ? hook.node.closest(".tab-pane") : null;
    if (pane && pane !== active) {
      _resizeDirty = true;
      continue;
    }
    if (!mountNear(hook.node)) {
      _resizeDirty = true;
      continue;
    }
    try {
      hook.run();
    } catch (e) {
      void e;
    }
  }
}

function catchUpResize() {
  if (!_resizeDirty) return;
  runResizeHooks();
}

function watchResize(node, run) {
  _resizeHooks.add({ node: node, run: run });
}

window.addEventListener("resize", () => {
  if (_resizeTimer) clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(() => {
    _resizeTimer = 0;
    runResizeHooks();
    sizeOverviewShell();
    keepRowVisible();
  }, 140);
});

function resizePlots(node) {
  if (!node || !node.querySelectorAll) return;
  for (const pd of node.querySelectorAll(".wx-plot")) {
    if (!pd._wxDrawn || !pd._fullLayout) continue;
    if (pd._wxSettlePending) settlePlot(pd);
    if (!syncSize(pd)) continue;
    pd._wxWidth = pd.clientWidth;
    fitPlot(pd);
  }
}

function captureOpenDetail() {
  const root = activePane();
  const panel = root && root.querySelector(".wx-ov-chart");
  if (!panel || panel.style.display === "none" || !panel._wxStation) return null;
  return {
    station: panel._wxStation,
    tab: panel._wxTab || null,
    pick: panel._wxPick || null,
  };
}

function restoreOpenDetail(saved, pane, fresh) {
  if (!saved || !saved.station) return;
  const root = pane || activePane();
  const panel = root && root.querySelector(".wx-ov-chart");
  if (!panel) return;
  let row = null;
  for (const r of root.querySelectorAll(".wx-ov-row")) {
    if (r._wxStation !== saved.station) continue;
    if (!row) row = r;
    if (saved.tab && r._wxFinding && r._wxFinding.tab === saved.tab) {
      row = r;
      break;
    }
  }
  const f = row && row._wxFinding
    ? row._wxFinding
    : { station: saved.station, tab: saved.tab };
  openOverviewChart(panel, f, row, saved.pick || null, saved.view || null, !fresh);
}

let _pendingDetail = null;

function activeGrid(pane) {
  const root = pane || activePane();
  if (!root) return null;
  for (const g of root.querySelectorAll(".station-grid")) {
    if (typeof g._wxGridState === "function") return g;
  }
  return null;
}

function captureGridState(withNeighbours) {
  const grid = activeGrid();
  return grid ? grid._wxGridState(withNeighbours) : null;
}

function preReserveRail(grid) {
  const nb = grid && grid._wxNbMap;
  const slot = nb && nb.slot;
  const row = slot && slot.parentNode;
  if (!slot || !row || !row.classList || !row.classList.contains("wx-nb-stack")) return;
  if (isMobile() || slot.firstChild || row.classList.contains("has-map")) return;
  const w = sharedNeighbourMap().railWidth();
  if (!w) return;
  slot.style.width = w + "px";
  slot._wxReserved = true;
  row.classList.add("has-map");
  row._wxRail = String(w - 2);
}

function restoreCarried(saved, gridState, pane) {
  const opening = !!(saved && saved.station);
  const grid = activeGrid(pane);
  if (opening) preReserveRail(grid);
  const linked = !!(opening && grid && typeof grid._wxAwaitDetail === "function");
  if (linked) grid._wxAwaitDetail(true);
  if (opening) restoreOpenDetail(saved, pane);
  if (gridState) restoreGridState(gridState, pane);
  if (linked && typeof grid._wxNeighbourSync === "function") grid._wxNeighbourSync();
}

function restoreGridState(saved, pane) {
  if (!saved) return;
  const grid = activeGrid(pane);
  if (grid && typeof grid._wxGridRestore === "function") grid._wxGridRestore(saved);
}

let _revealToken = 0;

let $panes = null;

const tabPanes = new Map();

function activePane() {
  return $panes ? $panes.querySelector(".tab-pane.active") : null;
}

function releaseTree(root) {
  if (!root || !root.querySelectorAll) return;
  if (_sharedNeighbourMap && root.contains(_sharedNeighbourMap.node)) {
    _sharedNeighbourMap.park();
  }
  for (const panel of root.querySelectorAll(".wx-ov-chart")) {
    dropOverviewGhost(panel);
    releasePanelState(panel);
    const cleanup = panel._wxCleanup;
    panel._wxCleanup = null;
    if (typeof cleanup === "function") {
      try {
        cleanup();
      } catch (e) {
        void e;
      }
    }
  }
  if (!window.Plotly || typeof Plotly.purge !== "function") return;
  for (const pd of root.querySelectorAll(".js-plotly-plot")) {
    try {
      Plotly.purge(pd);
    } catch (e) {
      void e;
    }
  }
  drainGlPool();
}

function tabShell() {
  if ($panes && $panes.isConnected) return $panes;
  releaseTree($main);
  $main.innerHTML = "";
  tabPanes.clear();

  const bar = el("div", "al-tabs");
  bar.addEventListener(
    "pointermove",
    (ev) => {
      if (ev.pointerType && ev.pointerType !== "mouse") return;
      holdPrebuild(TAB_INTENT_HOLD_MS);
    },
    { passive: true }
  );
  for (const t of TABS) {
    const btn = el("div", "al-tab", t.label);
    btn.dataset.tab = t.id;
    let pressed = false;
    btn.addEventListener("pointerdown", (ev) => {
      pressed = ev.pointerType === "mouse" && ev.button === 0;
      if (!pressed) return;
      openTabByUser(t.id);
    });
    btn.addEventListener("click", () => {
      if (pressed) {
        pressed = false;
        return;
      }
      openTabByUser(t.id);
    });
    let hoverTimer = 0;
    btn.addEventListener("pointerenter", (ev) => {
      if (ev.pointerType && ev.pointerType !== "mouse") return;
      if (t.id === state.activeTab) return;
      if (hoverTimer) clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        hoverTimer = 0;
        prebuildHovered(t.id);
      }, PREBUILD_HOVER_MS);
      if (!CARRY_TABS.has(t.id)) return;
      warmCarryFiles(t.id);
      const station = carriedStation();
      if (station) prefetchDetail(station, t.id);
    });
    btn.addEventListener("pointerleave", () => {
      if (hoverTimer) {
        clearTimeout(hoverTimer);
        hoverTimer = 0;
      }
      cancelPrefetch();
    });
    bar.appendChild(btn);
  }
  $main.appendChild(bar);

  $panes = el("div", "tab-panes");
  $main.appendChild($panes);
  return $panes;
}

function resetTabs() {
  _prebuildToken++;
  _prebuildDone.clear();
  tabPanes.clear();
  _paneLeft = null;
  _staleToken++;
  _stalePane = null;
  if (_sharedNeighbourMap) _sharedNeighbourMap.park();
  if ($panes) {
    releaseTree($panes);
    $panes.innerHTML = "";
    $panes.classList.remove("wx-holding");
  }
  for (let i = _mountQueue.length - 1; i >= 0; i--) {
    if (!_mountQueue[i].node.isConnected) _mountQueue.splice(i, 1);
  }
}

const STALE_SETTLE_MS = 3000;

let _stalePane = null;

let _scrollTopOnDrop = false;

let _staleToken = 0;

function ensureStaleStyles() {
  if (document.getElementById("wx-stale-styles")) return;
  const st = document.createElement("style");
  st.id = "wx-stale-styles";
  st.textContent = [
    "@keyframes wx-ghost-dim{to{opacity:.45;}}",
    ".tab-panes > .tab-pane.wx-stale{content-visibility:visible;height:auto;",
    "overflow:visible;visibility:visible;pointer-events:none;position:relative;z-index:1;}",
    ".tab-panes.wx-holding > .tab-pane.active{visibility:hidden;}",
    ".tab-panes > .tab-pane.wx-leaving{animation:wx-ghost-dim .2s ease .15s forwards;}",
    "@keyframes wx-veil-in{to{opacity:1;}}",
    ".tab-panes > .tab-pane.wx-stale::after{content:\"\";position:absolute;left:0;top:0;",
    "right:0;bottom:0;z-index:4;pointer-events:none;opacity:0;",
    "background:rgba(250,249,248,.55);animation:wx-veil-in .2s ease .15s forwards;}",
    ".tab-panes.wx-quiet > .tab-pane.wx-stale::after{display:none;}",
    ".tab-panes > .wx-stale-spin{position:absolute;left:0;right:0;top:56px;",
    "height:auto;z-index:2;}",
    ".wx-ov-chart.wx-ghosting{position:relative;}",
    ".wx-detail-ghost{position:absolute;left:0;top:0;right:0;bottom:0;z-index:3;",
    "box-sizing:border-box;overflow:hidden;pointer-events:none;",
    "background:var(--surface);}",
    ".wx-detail-ghost > .wx-detail-ghost-in{animation:wx-ghost-dim .2s ease .15s forwards;}",
    ".wx-detail-ghost > .wx-plot-wait{position:absolute;left:0;top:0;right:0;bottom:0;",
    "height:auto;z-index:1;}",
    ".tab-panes.wx-quiet > .wx-stale-spin,",
    ".tab-panes.wx-quiet .wx-detail-ghost > .wx-plot-wait{display:none;}",
    ".tab-panes.wx-quiet .wx-detail-ghost > .wx-detail-ghost-in{animation:none;}",
    ".wx-plot-wait.wx-plot-ghost{display:block;opacity:1;animation:none;position:relative;",
    "overflow:hidden;}",
    ".wx-plot-wait.wx-plot-ghost > .wx-plot-spin{display:none;}",
    ".wx-plot-ghost-in{pointer-events:none;}",
  ].join("");
  document.head.appendChild(st);
}

function pruneMountsIn(root) {
  for (let i = _mountQueue.length - 1; i >= 0; i--) {
    const node = _mountQueue[i].node;
    if (!node.isConnected || (root && root.contains(node))) _mountQueue.splice(i, 1);
  }
}

const STALE_SPIN_TOP = 56;

const STALE_SPIN_H = 48;

let _staleSpinWired = false;

function placeStaleSpin() {
  const spin = $panes && $panes.querySelector(":scope > .wx-stale-spin");
  if (!spin) return;
  const box = $panes.getBoundingClientRect();
  const vh = window.innerHeight || 0;
  const mid = vh / 2 - box.top - STALE_SPIN_H / 2;
  const top = Math.max(STALE_SPIN_TOP, Math.min(box.height - STALE_SPIN_H, mid));
  spin.style.top = Math.round(top) + "px";
}

function wireStaleSpin() {
  if (_staleSpinWired) return;
  _staleSpinWired = true;
  window.addEventListener("scroll", placeStaleSpin, { passive: true });
  window.addEventListener("resize", placeStaleSpin, { passive: true });
}

function holdStalePane() {
  const keep = _stalePane && _stalePane.isConnected ? _stalePane : activePane();
  if (!$panes || !$panes.isConnected || !keep) {
    resetTabs();
    return;
  }
  ensureStaleStyles();
  _prebuildToken++;
  _prebuildDone.clear();
  tabPanes.clear();
  _paneLeft = null;
  _staleToken++;
  if (keep !== _stalePane) {
    keep.classList.remove("active", "wx-leaving");
    keep.classList.add("wx-stale");
    keep.setAttribute("inert", "");
    _stalePane = keep;
  }
  for (const child of Array.from($panes.children)) {
    if (child === keep || child.classList.contains("wx-stale-spin")) continue;
    if (_sharedNeighbourMap && child.contains(_sharedNeighbourMap.node)) {
      _sharedNeighbourMap.park();
    }
    releaseTree(child);
    $panes.removeChild(child);
  }
  if (!$panes.querySelector(":scope > .wx-stale-spin")) {
    const spin = el("div", "wx-plot-wait wx-stale-spin");
    spin.setAttribute("role", "status");
    spin.setAttribute("aria-label", "Loading");
    spin.appendChild(el("div", "wx-plot-spin"));
    $panes.appendChild(spin);
  }
  wireStaleSpin();
  placeStaleSpin();
  $panes.classList.add("wx-holding");
  pruneMountsIn(keep);
}

function paneSettled(pane, liteOnly) {
  const entry = pane ? tabPanes.get(pane.dataset.tab) : null;
  if (!entry || !entry.ready || entry.pane !== pane) return false;
  const vh = window.innerHeight || 0;
  const shift = staleShift();
  for (const n of pane.querySelectorAll(".al-loading, .wx-plot-wait")) {
    if (liteOnly && n.classList.contains("wx-plot-wait")) {
      const pd = n.parentNode;
      if (!pd || !pd._wxLite || pd.closest(".wx-ov-chart")) continue;
    }
    const r = n.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    if (r.bottom + shift < 0 || r.top > vh) continue;
    return false;
  }
  return true;
}

function staleReady(pane) {
  return paneSettled(pane) || (detailSettled(pane) && paneSettled(pane, true));
}

function detailSettled(pane) {
  const panel = pane ? pane.querySelector(".wx-ov-chart") : null;
  if (!panel || panel.style.display === "none" || !panel._wxStation) return false;
  if (panel._wxGhost || panel.querySelector(".wx-plot-wait, .al-loading")) return false;
  if (panel.querySelector(".wx-detail-msg")) return true;
  const pd = panelPlot(panel);
  return !!(pd && pd._fullLayout);
}

function ghostablePlots(root) {
  return Array.from(root.querySelectorAll(".wx-plot")).filter(
    (p) => !p._wxNoGhost && !p.closest(".wx-ov-chart")
  );
}

function copyCanvases(from, to) {
  const src = from.querySelectorAll("canvas");
  const dst = to.querySelectorAll("canvas");
  for (let i = 0; i < src.length && i < dst.length; i++) {
    try {
      const ctx = dst[i].getContext("2d", { willReadFrequently: true });
      if (ctx) ctx.drawImage(src[i], 0, 0);
    } catch (e) {
      void e;
    }
  }
}

function carryPlotGhosts(stale, pane) {
  if (!stale || !pane || stale.dataset.tab !== pane.dataset.tab) return;
  if (stale.dataset.fc !== pane.dataset.fc) return;
  const olds = ghostablePlots(stale);
  const news = ghostablePlots(pane);
  const n = Math.min(olds.length, news.length);
  for (let i = 0; i < n; i++) {
    const od = olds[i];
    const nw = news[i];
    const wait = nw.querySelector(":scope > .wx-plot-wait");
    const box = od._wxDrawn ? od.querySelector(":scope > .plot-container, :scope > .wx-lite-root") : null;
    if (!wait || !box) continue;
    if (Math.abs(od.clientWidth - nw.clientWidth) > 2) continue;
    const ghost = box.cloneNode(true);
    copyCanvases(box, ghost);
    ghost.classList.add("wx-plot-ghost-in");
    wait.classList.add("wx-plot-ghost");
    wait.appendChild(ghost);
  }
}

function dropStalePane() {
  const stale = _stalePane;
  _stalePane = null;
  if (_scrollTopOnDrop) {
    _scrollTopOnDrop = false;
    scrollPageTop();
  }
  if (!$panes) return;
  if (stale) {
    carryPlotGhosts(stale, activePane());
    if (_sharedNeighbourMap && stale.contains(_sharedNeighbourMap.node)) {
      _sharedNeighbourMap.park();
    }
    releaseTree(stale);
    if (stale.parentNode) stale.parentNode.removeChild(stale);
    pruneMountsIn(null);
  }
  const spin = $panes.querySelector(":scope > .wx-stale-spin");
  if (spin) spin.remove();
  $panes.classList.remove("wx-holding");
  const pane = activePane();
  if (!pane) return;
  sizeOverviewShell();
  const grid = activeGrid(pane);
  if (grid && typeof grid._wxMapClaim === "function") grid._wxMapClaim();
  const picker = pane.querySelector(MAP_STACK_SELECTOR);
  if (picker && typeof picker._wxMapClaim === "function") picker._wxMapClaim();
  kickMounts();
}

function settleStalePane() {
  if (!_stalePane) return;
  const token = _staleToken;
  const start = performance.now();
  const step = () => {
    if (token !== _staleToken || !_stalePane) return;
    const pane = activePane();
    if (staleReady(pane) || performance.now() - start > STALE_SETTLE_MS) {
      dropStalePane();
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function paneFor(tab) {
  let entry = tabPanes.get(tab.id);
  if (entry && entry.pane.isConnected) return entry;
  const host = tabShell();
  const pane = el("div", "tab-content tab-pane");
  pane.dataset.tab = tab.id;
  pane.dataset.fc = state.fc || "";
  const loading = el("div", "al-loading");
  loading.appendChild(el("div", "spinner"));
  loading.appendChild(el("span", null, "Loading\u2026"));
  pane.appendChild(loading);
  host.appendChild(pane);
  entry = { pane: pane, ready: false, job: null };
  tabPanes.set(tab.id, entry);
  return entry;
}

function fillPane(tab) {
  const entry = paneFor(tab);
  if (entry.ready) return Promise.resolve(entry);
  if (entry.job) return entry.job;

  const fc = state.fc;
  const hours = state.hours;
  for (const file of tabPayloadFiles(fc, hours, tab)) warmFile(file);
  entry.job = afterPaint()
    .then(() => {
      if (state.fc !== fc || state.hours !== hours) return null;
      return tab.build(fc, hours);
    })
    .then((content) => {
      entry.job = null;
      if (!content) return entry;
      if (!entry.pane.isConnected) return entry;
      if (state.fc !== fc || state.hours !== hours) return entry;
      entry.pane.innerHTML = "";
      entry.pane.appendChild(content);
      entry.ready = true;
      const live = entry.pane.classList.contains("active");
      const pending = _pendingDetail;
      if (
        live &&
        pending &&
        pending.fc === fc &&
        pending.hours === hours &&
        pending.tab === tab.id
      ) {
        _pendingDetail = null;
        try {
          sizeOverviewShell();
          restoreCarried(pending.saved, pending.grid, entry.pane);
        } catch (e) {
          console.warn("detail restore failed", e);
        }
      }
      if (live) requestAnimationFrame(sizeOverviewShell);
      return entry;
    })
    .catch((e) => {
      entry.job = null;
      console.warn("tab build failed", tab.id, e);
      entry.pane.innerHTML = "";
      entry.pane.appendChild(unavailable());
      entry.ready = true;
      return entry;
    });
  return entry.job;
}

function tabPayloadFiles(fc, hours, tab) {
  if (tab.id === OVERVIEW_TAB) {
    const out = [];
    for (const src of INSIGHT_SOURCES) {
      out.push(
        chartFile(fc, hours, src[0]),
        chartFile(fc, hours, `insights_${src[0]}`)
      );
    }
    return out;
  }
  const suffix = TAB_SUFFIX[tab.id];
  if (!suffix) return [];
  return [
    chartFile(fc, hours, suffix),
    chartFile(fc, hours, `insights_${suffix}`),
  ];
}

const PREBUILD_TABS = [
  "tab-rh", "tab-wind", "tab-temp", "tab-rn1", "tab-power", OVERVIEW_TAB, DATA_TAB,
];

const PREBUILD_HOVER_MS = 120;

let _prebuildToken = 0;

let _prebuildRunning = false;

let _prebuildFront = null;

const _prebuildDone = new Set();

function prebuildable(tabId) {
  return (
    !isMobile() &&
    !!state.fc &&
    PREBUILD_TABS.indexOf(tabId) >= 0 &&
    tabId !== state.activeTab &&
    !_prebuildDone.has(tabId)
  );
}

function prebuildTab(tab, eager) {
  const fc = state.fc;
  const hours = state.hours;
  const token = _prebuildToken;
  _prebuildDone.add(tab.id);
  const stale = () =>
    token !== _prebuildToken || state.fc !== fc || state.hours !== hours;
  return fillPane(tab).then((entry) => {
    if (stale() || !entry || !entry.ready || !entry.pane.isConnected) return;
    trimPanes(tab.id);
    if (!entry.pane.isConnected) return;
    const draw = () => {
      if (stale() || !entry.pane.isConnected) return;
      const grid = activeGrid(entry.pane);
      if (grid) mountWithin(grid);
    };
    if (eager) {
      draw();
      return;
    }
    return new Promise((resolve) => {
      whenFree(() => {
        draw();
        resolve();
      });
    });
  });
}

function nextPrebuild() {
  const id = _prebuildFront;
  _prebuildFront = null;
  if (id && prebuildable(id)) {
    return TABS.find((t) => t.id === id) || null;
  }
  return null;
}

function prebuildPanes() {
  if (_prebuildRunning || isMobile() || !state.fc) return;
  const token = _prebuildToken;
  _prebuildRunning = true;
  const step = () => {
    if (token !== _prebuildToken) {
      _prebuildRunning = false;
      prebuildPanes();
      return;
    }
    const tab = nextPrebuild();
    if (!tab) {
      _prebuildRunning = false;
      return;
    }
    whenFree(() => {
      if (token !== _prebuildToken || !prebuildable(tab.id)) {
        step();
        return;
      }
      prebuildTab(tab, false).then(step, step);
    });
  };
  step();
}

let _paneLeft = null;

function dropPane(id, entry) {
  if (tabPanes.get(id) === entry) tabPanes.delete(id);
  _prebuildDone.delete(id);
  const pane = entry && entry.pane;
  if (!pane) return;
  pane._wxParkToken = (pane._wxParkToken || 0) + 1;
  for (let i = _mountQueue.length - 1; i >= 0; i--) {
    if (pane.contains(_mountQueue[i].node)) _mountQueue.splice(i, 1);
  }
  releaseTree(pane);
  if (pane.parentNode) pane.parentNode.removeChild(pane);
}

function trimPanes(extra) {
  const keep = new Set([state.activeTab]);
  if (_paneLeft) keep.add(_paneLeft);
  if (extra) keep.add(extra);
  for (const [id, entry] of Array.from(tabPanes)) {
    if (keep.has(id)) continue;
    if (entry && entry.pane && entry.pane.classList.contains("active")) continue;
    dropPane(id, entry);
  }
}

function prebuildHovered(tabId) {
  if (isMobile() || !state.fc || tabId === state.activeTab) return;
  if (PREBUILD_TABS.indexOf(tabId) < 0) return;
  _prebuildFront = tabId;
  prebuildPanes();
}

function markTabButtons(tabId) {
  for (const btn of $main.querySelectorAll(".al-tab")) {
    btn.classList.toggle("active", btn.dataset.tab === tabId);
  }
}

function showPane(host, entry) {
  for (const pane of host.children) {
    if (!pane.classList.contains("tab-pane")) continue;
    if (pane.classList.contains("wx-stale")) continue;
    pane.classList.remove("wx-leaving");
    pane.classList.toggle("active", pane === entry.pane);
  }
}

function parkPlots(pane) {
  const out = [];
  for (const pd of pane.querySelectorAll(".wx-plot")) {
    if (!pd._wxDrawn) continue;
    pd.style.contentVisibility = "hidden";
    out.push(pd);
  }
  return out;
}

function viewportGap(node) {
  const r = node.getBoundingClientRect();
  const h = window.innerHeight || 0;
  if (r.bottom < 0) return -r.bottom;
  if (r.top > h) return r.top - h;
  return 0;
}

function unparkPlots(pane, plots) {
  const token = (pane._wxParkToken || 0) + 1;
  pane._wxParkToken = token;
  if (!plots.length) return;
  let queue = null;
  const step = () => {
    if (pane._wxParkToken !== token) return;
    if (!pane.isConnected || !pane.classList.contains("active")) {
      for (const pd of queue || plots) pd.style.contentVisibility = "";
      return;
    }
    if (!queue) {
      queue = plots
        .map((pd, i) => ({ pd: pd, i: i, gap: viewportGap(pd) }))
        .sort((a, b) => a.gap - b.gap || a.i - b.i)
        .map((item) => item.pd);
    }
    const pd = queue.shift();
    if (pd) pd.style.contentVisibility = "";
    if (queue.length) requestAnimationFrame(step);
  };
  if (pane.classList.contains("active")) {
    const ranked = plots
      .map((pd, i) => ({ pd: pd, i: i, gap: viewportGap(pd) }))
      .sort((a, b) => a.gap - b.gap || a.i - b.i);
    queue = [];
    for (const item of ranked) {
      if (item.gap <= 0) item.pd.style.contentVisibility = "";
      else queue.push(item.pd);
    }
    if (!queue.length) return;
  }
  requestAnimationFrame(step);
}

function revealPane(host, entry, frames, built, staged) {
  const token = ++_revealToken;
  return new Promise((resolve) => {
    const apply = () => {
      if (token !== _revealToken) {
        resolve(false);
        return;
      }
      const parked = staged ? parkPlots(entry.pane) : null;
      showPane(host, entry);
      if (parked) unparkPlots(entry.pane, parked);
      resolve(true);
    };
    if (built) {
      let shown = false;
      const once = () => {
        if (shown) return;
        shown = true;
        apply();
        if (token === _revealToken) sizeOverviewShell();
      };
      built.then(once, once);
      afterPaint().then(() => nextTask(once));
      return;
    }
    if (frames <= 0) {
      apply();
      return;
    }
    const step = (left) => {
      requestAnimationFrame(() => {
        if (token !== _revealToken) {
          resolve(false);
          return;
        }
        if (left > 1) step(left - 1);
        else apply();
      });
    };
    step(frames);
  });
}

const GRID_DETAIL_WAIT_MS = 15000;

const FOREIGN_WAIT_MS = 4000;

const GRID_VEIL_DELAY_MS = 150;

const SEL_RESIZE_SETTLE_MS = 100;

const NEIGHBOUR_RESET_LABEL = "Reset to neighbours";

const GRID_STACK_ROW_RATIO = 1 / 12;

const GRID_STACK_ROW_MAX = 150;

const GRID_STACK_VIEW_SHARE = 0.5;

const SHORT_WINDOW_SCALE = [
  [24, 0.7],
  [48, 0.8],
  [72, 0.9],
];

function shortWindowScale(hours) {
  const h = Number(hours);
  if (!(h > 0)) return 1;
  for (const [limit, f] of SHORT_WINDOW_SCALE) if (h <= limit) return f;
  return 1;
}

const CARRY_TABS = new Set([
  "tab-rh", "tab-wind", "tab-temp", "tab-rn1", "tab-power",
]);

const MAP_STACK_SELECTOR = ".wx-ov-stack, .wx-data-stack";

function captureTabCarry(pane, fromId, tabId) {
  if (!CARRY_TABS.has(fromId) || !CARRY_TABS.has(tabId)) return null;
  const panel = pane.querySelector(".wx-ov-chart");
  const open =
    panel && panel.style.display !== "none" && panel._wxStation ? panel._wxStation : null;
  const grid = activeGrid(pane);
  const gridState = grid ? grid._wxGridState(!!open) : null;
  const picked = !!(gridState && gridState.filter && gridState.filter.selected.length);
  const dpd = open ? panelPlot(panel) : null;
  const xr = dpd && dpd.layout && dpd.layout.xaxis && dpd.layout.xaxis.range;
  const view = Array.isArray(xr) && xr.length === 2 ? [xr[0], xr[1]] : null;
  return {
    saved: open ? { station: open, tab: tabId, pick: null, view: view } : null,
    grid: picked ? gridState : null,
    hasGrid: !!grid,
  };
}

let _dataTabCarry = null;

function stashDataTabCarry(pane, fromId) {
  const carry = captureTabCarry(pane, fromId, fromId);
  _dataTabCarry = carry && (carry.saved || carry.grid)
    ? { fc: state.fc, hours: state.hours, carry: carry }
    : null;
}

function keepDataPick(pane) {
  const host = pane && pane.querySelector(".wx-data-stack");
  const picked = host && typeof host._wxDataPicked === "function" ? host._wxDataPicked() : null;
  if (!picked) return;
  const stash = _dataTabCarry;
  const held = stash && stash.fc === state.fc && stash.carry && stash.carry.saved;
  if (held && neighbourKey(held.station) === neighbourKey(picked)) return;
  _dataTabCarry = {
    fc: state.fc,
    hours: state.hours,
    carry: {
      saved: { station: picked, tab: null, pick: null, view: null },
      grid: null,
      hasGrid: false,
    },
  };
}

function takeDataTabCarry(pane, tabId) {
  const stash = _dataTabCarry;
  _dataTabCarry = null;
  const host = pane && pane.querySelector(".wx-data-stack");
  const picked = host && typeof host._wxDataPicked === "function" ? host._wxDataPicked() : null;
  if (picked) {
    return { saved: { station: picked, tab: tabId, pick: null, view: null }, grid: null, hasGrid: false };
  }
  if (!stash || stash.fc !== state.fc) return null;
  const sameHours = stash.hours === state.hours;
  const c = stash.carry;
  const saved = c.saved
    ? { station: c.saved.station, tab: tabId, pick: null, view: sameHours ? c.saved.view : null }
    : null;
  const grid = sameHours ? c.grid : null;
  if (!saved && !grid) return null;
  return { saved: saved, grid: grid, hasGrid: c.hasGrid };
}

function carriedStation() {
  if (!CARRY_TABS.has(state.activeTab)) return null;
  const pane = activePane();
  const panel = pane && pane.querySelector(".wx-ov-chart");
  if (!panel || panel.style.display === "none") return null;
  return panel._wxStation || null;
}

function warmCarryFiles(tabId, forHours) {
  const suffix = TAB_SUFFIX[tabId];
  if (!suffix || !state.fc || tabId === OVERVIEW_TAB || tabId === DATA_TAB) return;
  const hours = forHours || state.hours;
  const grid = activeGrid();
  const local = new Set(((grid && grid._wxStations) || []).map(neighbourKey));
  const names = new Set();
  if (grid && typeof grid._wxFilterNames === "function") {
    for (const name of grid._wxFilterNames()) names.add(name);
  }
  const station = carriedStation();
  if (station && _nbGroups) {
    for (const name of _nbGroups.get(neighbourKey(station)) || []) names.add(name);
  }
  const own = safeFc(state.fc);
  for (const name of names) {
    if (local.has(neighbourKey(name))) continue;
    const at = stationCoord(name);
    if (!at || !at.fc || safeFc(at.fc) === own) continue;
    warmFile(chartFile(at.fc, hours, suffix));
  }
}

const WINDOW_HOVER_MS = 60;

function warmWindow(hours) {
  const fc = state.fc;
  const h = parseInt(hours, 10);
  if (!fc || !h || h === state.hours) return;
  const tabId = state.activeTab || OVERVIEW_TAB;
  warmFile(chartFile(fc, h, DATA_SUFFIX));
  const sources = tabId === OVERVIEW_TAB
    ? INSIGHT_SOURCES.map((src) => src[0])
    : [TAB_SUFFIX[tabId]].filter(Boolean);
  for (const suffix of sources) {
    warmFile(chartFile(fc, h, "insights_" + suffix));
    if (tabId === OVERVIEW_TAB) warmFile(chartFile(fc, h, suffix));
  }
  const suffix = TAB_SUFFIX[tabId];
  if (suffix && tabId !== OVERVIEW_TAB) warmFile(chartFile(fc, h, suffix));
  warmCarryFiles(tabId, h);
  const saved = captureOpenDetail();
  const detailTab = saved && saved.station ? saved.tab || tabId : null;
  if (!detailTab || detailTab === DATA_TAB || detailTab === OVERVIEW_TAB) return;
  const opts = detailOpts(saved.station, detailTab, h);
  detailModule()
    .then((m) => m.warm(opts))
    .catch(() => {});
}

function watchWindowHover(box) {
  let timer = 0;
  let target = null;
  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = 0;
    target = null;
  };
  box.addEventListener("pointerover", (ev) => {
    if (ev.pointerType && ev.pointerType !== "mouse") return;
    const btn = ev.target && ev.target.closest ? ev.target.closest(".wx-win-btn") : null;
    if (!btn || btn === target) return;
    cancel();
    target = btn;
    timer = setTimeout(() => {
      timer = 0;
      warmWindow(btn.dataset.hours);
    }, WINDOW_HOVER_MS);
  });
  box.addEventListener("pointerleave", cancel);
}

function applyTabCarry(carry, pane) {
  if (!carry) return;
  const panel = pane.querySelector(".wx-ov-chart");
  const grid = activeGrid(pane);
  const isOpen = !!(panel && panel.style.display !== "none");
  const ownGrid = !!(grid && carry.hasGrid);
  const clearGrid = () => {
    if (ownGrid && !carry.grid && typeof grid._wxClearFilter === "function") {
      grid._wxClearFilter();
    }
  };
  if (!carry.saved) {
    if (ownGrid && carry.grid) restoreGridState(carry.grid, pane);
    clearGrid();
    if (isOpen) closeOverviewChart(panel, ownGrid);
    return;
  }
  if (isOpen && panel._wxStation === carry.saved.station) {
    const dpd = panelPlot(panel);
    const want = carry.saved.view;
    if (dpd && want && typeof dpd._wxSetView === "function") dpd._wxSetView(want);
    if (ownGrid && carry.grid) restoreGridState(carry.grid, pane);
    clearGrid();
    if (grid && typeof grid._wxNeighbourSync === "function") grid._wxNeighbourSync();
    return;
  }
  clearGrid();
  restoreCarried(carry.saved, ownGrid ? carry.grid : null, pane);
}

function paneDetailOpen(pane) {
  const panel = pane && pane.querySelector(".wx-ov-chart");
  return !!(panel && panel.style.display !== "none" && panel._wxStation);
}

function aimMapForTab(current, fromId, toId) {
  if (!_sharedNeighbourMap || !fromId || fromId === toId) return;
  _dataMapAim = null;
  if (toId === DATA_TAB && CARRY_TABS.has(fromId) && paneDetailOpen(current)) {
    const panel = current.querySelector(".wx-ov-chart");
    _dataMapAim = { station: panel._wxStation };
  }
}

function renderTab(tabId) {
  const tab = TABS.find((t) => t.id === tabId) || TABS[0];
  const host = tabShell();
  const entry = paneFor(tab);
  const current = host.querySelector(".tab-pane.active");

  if (state.activeTab === tab.id && current === entry.pane && entry.ready) {
    return Promise.resolve();
  }

  const forced = _carryOverride && _carryOverride.tab === tab.id ? _carryOverride : null;
  _carryOverride = null;
  if (tab.id === OVERVIEW_TAB) aimMapAt(null);
  const fromId = current && current !== entry.pane && current.dataset.tab !== tab.id
    ? current.dataset.tab
    : null;
  const parking = (id) => id === DATA_TAB || id === OVERVIEW_TAB;
  if (fromId && CARRY_TABS.has(fromId) && parking(tab.id)) stashDataTabCarry(current, fromId);
  if (fromId === DATA_TAB && tab.id === OVERVIEW_TAB) keepDataPick(current);
  const viaData = !forced && parking(fromId);
  const carry = forced
    ? { saved: forced.saved, grid: null, hasGrid: false }
    : viaData && CARRY_TABS.has(tab.id)
      ? takeDataTabCarry(current, tab.id)
      : fromId
        ? captureTabCarry(current, fromId, tab.id)
        : null;
  aimMapForTab(current, fromId, tab.id);
  const carryNow = !!carry && entry.ready;
  const carryLater =
    carry && !entry.ready && (carry.saved || carry.grid)
      ? {
          fc: state.fc,
          hours: state.hours,
          tab: tab.id,
          saved: carry.saved,
          grid: carry.grid,
        }
      : null;
  if (carryLater) _pendingDetail = carryLater;
  let carried = false;
  const runCarry = () => {
    if (!carry || carried || !entry.ready || state.activeTab !== tab.id) return;
    let go = carryNow;
    if (carryLater && _pendingDetail === carryLater) {
      _pendingDetail = null;
      go = true;
    }
    if (!go) return;
    carried = true;
    try {
      applyTabCarry(carry, entry.pane);
    } catch (e) {
      console.warn("tab carry failed", e);
    }
    if (carry.saved && !detailSettled(entry.pane)) {
      holdMountsUntil(() => detailSettled(entry.pane), DETAIL_FIRST_MS);
    }
  };

  state.activeTab = tab.id;
  noteWorkTab(tab.id);
  writeRoute(false);
  holdPrebuild(PREBUILD_HOLD_MS);
  markTabButtons(tab.id);

  const moving = !!current && current !== entry.pane;
  if (moving && current.dataset.tab && current.dataset.tab !== tab.id) {
    _paneLeft = current.dataset.tab;
  }
  const frames = moving ? 1 : 0;
  const cold = moving && !entry.ready;
  if (cold) {
    ensureStaleStyles();
    current.classList.add("wx-leaving");
  }
  const job = entry.ready ? Promise.resolve(entry) : fillPane(tab);
  const reveal = revealPane(
    host,
    entry,
    frames,
    cold ? job : null,
    moving && entry.ready
  );

  reveal.then((ok) => {
    if (!ok) return;
    if (entry.ready) sizeOverviewShell();
    runCarry();
    if (entry.ready) applyDataPick(entry.pane);
    const shown = activeGrid(entry.pane);
    if (shown && typeof shown._wxMapClaim === "function") shown._wxMapClaim();
    const picker = entry.pane.querySelector(MAP_STACK_SELECTOR);
    if (picker && typeof picker._wxMapClaim === "function") picker._wxMapClaim();
    if (entry.ready) alignDetail(entry.pane, false);
    if (state.activeTab === tab.id) trimPanes(null);
    afterFrame(() => {
      if (state.activeTab !== tab.id) return;
      kickMounts();
      kickSeeds();
      scheduleWarm();
    });
  });

  return Promise.all([job, reveal]).then((res) => {
    if (!res[1] || state.activeTab !== tab.id) return;
    return afterPaint().then(() => {
      if (state.activeTab !== tab.id) return;
      runCarry();
      applyDataPick(entry.pane);
      resizePlots(entry.pane);
      catchUpResize();
      sizeOverviewShell();
      const picker = entry.pane.querySelector(MAP_STACK_SELECTOR);
      if (picker && typeof picker._wxMapClaim === "function") picker._wxMapClaim();
      alignDetail(entry.pane, true);
      if (!_pendingDetail && !_routeOpen) syncRouteFromPane(entry.pane);
      kickMounts();
    });
  });
}

let runToken = 0;

async function runAnalysis() {
  const fc = $fcSelect.value;
  const hours = parseInt($rangeSelect.value, 10);
  if (!fc) {
    resetTabs();
    $main.innerHTML = "";
    $panes = null;
    $footer.textContent = "";
    showLanding();
    return;
  }
  const sameFc = state.fc === fc;
  if (!sameFc && state.fc) _scrollTopOnDrop = true;
  if (!sameFc && _sharedNeighbourMap) {
    _sharedNeighbourMap.reset();
    _sharedNeighbourMap.flatten();
  }
  if (!sameFc) dropOtherFcCharts(fc);
  const changed = state.fc !== fc || state.hours !== hours;
  const carried = _pendingDetail ? _pendingDetail.saved : null;
  const carriedGrid = _pendingDetail ? _pendingDetail.grid : null;
  const keep = sameFc && changed;
  const live = keep ? captureOpenDetail() : null;
  const reopen = keep ? live || carried : null;
  const gridKeep = keep
    ? (live ? captureGridState(true) : null) || carriedGrid || captureGridState(false)
    : null;
  state.fc = fc;
  state.hours = hours;
  if (changed) state.range = null;
  if (changed) {
    if (keep) warmCarryFiles(state.activeTab);
    holdStalePane();
    cancelPrefetch();
  }

  const token = ++runToken;

  const pending = reopen || gridKeep
    ? {
        fc: fc,
        hours: hours,
        tab: state.activeTab || OVERVIEW_TAB,
        saved: reopen,
        grid: gridKeep,
      }
    : null;
  _pendingDetail = pending;
  if (changed && reopen && warmReopen(reopen)) {
    holdMountsUntil(() => detailSettled(activePane()), DETAIL_FIRST_MS);
  }

  try {
    await renderTab(state.activeTab || OVERVIEW_TAB);
  } catch (e) {
    console.warn("tab render failed", e);
  }
  if (token !== runToken) return;

  if (pending && _pendingDetail === pending) {
    _pendingDetail = null;
    restoreCarried(reopen, gridKeep, activePane());
  }
  if (_routeOpen) {
    const want = _routeOpen;
    _routeOpen = null;
    if (want.fc === fc) openRouteStation(want.station, activePane());
    else noteRouteStation(null);
  }
  settleStalePane();
  if (!_stalePane && _scrollTopOnDrop) {
    _scrollTopOnDrop = false;
    scrollPageTop();
  }

  const [dmin, dmax] = await extractDateRange(fc, hours);
  if (token !== runToken) return;
  state.range = dmin && dmax ? [dmin, dmax] : null;

  $footer.textContent = (dmin && dmax)
    ? `Data range:  ${dmin}  –  ${dmax}`
    : `FC: ${fc}  |  Window: ${hours}h`;
}

const UNASSIGNED_FC = "No Fire Centre";

async function populateDropdown() {
  try {
    const res = await fetch(CONFIG_BASE + "fire_centres.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const centres = await res.json();
    if (!Array.isArray(centres) || !centres.length) throw new Error("no fire centres");
    clearConnError();
    const named = centres.filter((c) => c !== UNASSIGNED_FC).sort((a, b) => a.localeCompare(b));
    const option = (c) => `<option value="${c.replace(/"/g, "&quot;")}">${c}</option>`;
    $fcSelect.innerHTML = '<option value="" selected disabled hidden>Select Centre…</option>' +
      named.map(option).join("") +
      (centres.includes(UNASSIGNED_FC) ? "<hr>" + option(UNASSIGNED_FC) : "");
  } catch (e) {
    showConnError(e);
    $fcSelect.innerHTML = '<option value="">- unavailable -</option>';
  }
}

function handleBreakpointChange() {
  resetTabs();
  if (state.fc) renderTab(state.activeTab || OVERVIEW_TAB);
}

if (typeof MOBILE_QUERY.addEventListener === "function") {
  MOBILE_QUERY.addEventListener("change", handleBreakpointChange);
} else if (typeof MOBILE_QUERY.addListener === "function") {
  MOBILE_QUERY.addListener(handleBreakpointChange);
}

const $brand = document.querySelector("#wx-nav .brand");
if ($brand) {
  $brand.style.cursor = "pointer";
  $brand.addEventListener("click", () => {
    if (!$fcSelect.value) return;
    _routeOpen = null;
    _routeStation = null;
    $fcSelect.value = "";
    state.fc = null;
    state.activeTab = OVERVIEW_TAB;
    const rest = new URLSearchParams();
    for (const [key, value] of new URLSearchParams(location.search)) {
      if (!ROUTE_KEYS.includes(key)) rest.append(key, value);
    }
    const query = rest.toString();
    try {
      history.pushState(null, "", location.pathname + (query ? "?" + query : ""));
    } catch (e) {
      void e;
    }
    runAnalysis();
    try {
      window.scrollTo(0, 0);
    } catch (e) {
      void e;
    }
  });
}

const ROUTE_KEYS = ["fc", "window", "tab", "hours", "station"];

let _routeStation = null;

let _routeOpen = null;

function noteRouteStation(station) {
  const next = station || null;
  if (next === _routeStation) return;
  _routeStation = next;
  writeRoute(true);
}

function paneStation(pane) {
  const panel = pane && pane.querySelector(".wx-ov-chart");
  if (!panel || panel.style.display === "none" || !panel._wxStation) return null;
  return panel._wxTab === DATA_TAB ? null : panel._wxStation;
}

function syncRouteFromPane(pane) {
  noteRouteStation(state.activeTab === DATA_TAB ? null : paneStation(pane));
}

function openRouteStation(station, pane) {
  if (!station || !pane || state.activeTab === DATA_TAB) {
    noteRouteStation(null);
    return;
  }
  if (paneStation(pane) === station) return;
  if (!pane.querySelector(".wx-ov-chart")) {
    noteRouteStation(null);
    return;
  }
  restoreOpenDetail({ station: station, tab: null }, pane, true);
}

function syncRouteDetail(station) {
  const pane = activePane();
  const panel = pane && pane.querySelector(".wx-ov-chart");
  if (!panel || state.activeTab === DATA_TAB) return;
  const open = paneStation(pane);
  if ((station || null) === open) return;
  if (station) openRouteStation(station, pane);
  else if (open) closeDetailByUser(panel);
}

const WINDOW_CODES = {
  24: "24h",
  48: "48h",
  72: "72h",
  168: "7d",
  336: "2w",
  720: "1mo",
  1440: "2mo",
  2160: "3mo",
  4380: "6mo",
};

function windowCode(hours) {
  const h = parseInt(hours, 10);
  return WINDOW_CODES[h] || h + "h";
}

const FC_CODES = {
  kamloops: "KFC",
  northwest: "NWFC",
  coastal: "CoFC",
  cariboo: "CaFC",
  southeast: "SEFC",
  princegeorge: "PGFC",
  quickdeploy: "QD",
};

function fcKey(name) {
  return name.toLowerCase().replace(/fire\s*centre/g, "").replace(/[^a-z0-9]/g, "");
}

function fcCode(name) {
  return FC_CODES[fcKey(name)] || safeFc(name);
}

function tabSlug(tab) {
  return tab.label.toLowerCase();
}

function routeFromUrl() {
  const q = new URLSearchParams(location.search);
  const name = q.get("fc");
  if (!name) return { empty: true, fc: null, hours: null, tab: OVERVIEW_TAB };
  const code = name.trim().toLowerCase();
  const key = fcKey(name);
  let fc = null;
  for (const opt of $fcSelect.options) {
    if (!opt.value) continue;
    if (fcCode(opt.value).toLowerCase() === code || fcKey(opt.value) === key) {
      fc = opt.value;
      break;
    }
  }
  const asked = (q.get("window") || "").trim().toLowerCase();
  let hours = null;
  for (const opt of $rangeSelect.options) {
    if (windowCode(opt.value) === asked) {
      hours = opt.value;
      break;
    }
  }
  const slug = (q.get("tab") || "").toLowerCase();
  const tab = TABS.find((t) => tabSlug(t) === slug);
  const station = (q.get("station") || "").trim() || null;
  return { empty: false, fc: fc, hours: hours, tab: tab ? tab.id : OVERVIEW_TAB, station: station };
}

function routeSearch() {
  const fc = $fcSelect.value;
  if (!fc) return "";
  const q = new URLSearchParams();
  q.set("fc", fcCode(fc));
  q.set("window", windowCode($rangeSelect.value));
  const tab = TABS.find((t) => t.id === state.activeTab);
  if (tab && tab.id !== OVERVIEW_TAB) q.set("tab", tabSlug(tab));
  if (_routeStation) q.set("station", _routeStation);
  for (const [key, value] of new URLSearchParams(location.search)) {
    if (!ROUTE_KEYS.includes(key)) q.append(key, value);
  }
  return "?" + q.toString();
}

function writeRoute(replace) {
  const search = routeSearch();
  if (!search || location.search === search) return;
  const url = location.pathname + search;
  try {
    if (replace) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
  } catch (e) {
    void e;
  }
}

function applyRoute() {
  const route = routeFromUrl();
  if (route.empty) {
    _routeOpen = null;
    _routeStation = null;
    if (!$fcSelect.value) return;
    $fcSelect.value = "";
    state.activeTab = OVERVIEW_TAB;
    runAnalysis();
    return;
  }
  if (!route.fc) return;
  const hours = route.hours || $rangeSelect.value;
  const same = $fcSelect.value === route.fc && $rangeSelect.value === hours;
  $fcSelect.value = route.fc;
  $rangeSelect.value = hours;
  syncRangeButtons();
  const station = route.tab === DATA_TAB ? null : route.station;
  if (same) {
    const want = station ? { fc: route.fc, station: station } : null;
    _routeOpen = want;
    _routeStation = station;
    Promise.resolve(renderTab(route.tab)).then(() => {
      if (_routeOpen === want) _routeOpen = null;
      syncRouteDetail(station);
    });
    return;
  }
  state.activeTab = route.tab;
  _routeOpen = station ? { fc: route.fc, station: station } : null;
  _routeStation = station;
  writeRoute(true);
  runAnalysis();
}

function syncRangeButtons() {
  for (const btn of $rangeButtons.children) {
    const on = btn.dataset.hours === $rangeSelect.value;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }
}

function buildRangeButtons() {
  const box = el("div", "wx-win-buttons");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Time window");
  for (const opt of $rangeSelect.options) {
    const btn = el("button", "wx-win-btn");
    btn.type = "button";
    btn.dataset.hours = opt.value;
    btn.textContent = windowCode(opt.value);
    btn.addEventListener("click", () => {
      if ($rangeSelect.value === opt.value) return;
      $rangeSelect.value = opt.value;
      $rangeSelect.dispatchEvent(new Event("change"));
    });
    box.appendChild(btn);
  }
  $rangeSelect.insertAdjacentElement("afterend", box);
  watchWindowHover(box);
  return box;
}

const $rangeButtons = buildRangeButtons();

function onSelectionChange() {
  syncRangeButtons();
  writeRoute(false);
  runAnalysis();
}

$fcSelect.addEventListener("change", () => {
  state.activeTab = OVERVIEW_TAB;
  _routeOpen = null;
  _routeStation = null;
  onSelectionChange();
});
$rangeSelect.addEventListener("change", onSelectionChange);

function watchControls() {
  const nav = document.getElementById("wx-nav");
  if (nav) {
    nav.addEventListener(
      "pointermove",
      (ev) => {
        if (ev.pointerType && ev.pointerType !== "mouse") return;
        holdPrebuild(TAB_INTENT_HOLD_MS);
      },
      { passive: true }
    );
  }
  const close = () => {
    _controlOpenUntil = 0;
    holdPrebuild(PREBUILD_HOLD_MS);
  };
  for (const sel of [$fcSelect, $rangeSelect]) {
    sel.addEventListener("pointerdown", () => {
      _controlOpenUntil = performance.now() + CONTROL_OPEN_MAX_MS;
    });
    sel.addEventListener("change", close);
    sel.addEventListener("blur", close);
    sel.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" || ev.key === "Enter" || ev.key === "Tab") close();
    });
  }
}

const DATA_WORKER_URL = "sw.js";

const DATA_REFRESH_SETTLE_MS = 300;

const DATA_REFRESH_RETRY_MS = 400;

const QUIET_POLL_MS = 200;

const QUIET_MAX_MS = 15000;

let _dataRefreshQueued = false;

function chartNameOf(url) {
  let base;
  try {
    base = new URL(BUCKET_BASE, location.href).href;
  } catch (e) {
    return null;
  }
  return url.indexOf(base) === 0 ? url.slice(base.length) : null;
}

function forgetChartFile(name) {
  _dataEpoch++;
  memCache.delete(name);
  memStamp.delete(name);
  rawForget(name);
  inflight.delete(name);
}

function chartRelevant(name) {
  if (!state.fc || !state.hours) return false;
  const w = resolveChartWindow(state.hours);
  return w !== null && name.indexOf("_" + w + "h_") > 0;
}

function detailUses(urls) {
  const pane = activePane();
  if (!pane) return false;
  for (const panel of pane.querySelectorAll(".wx-ov-chart")) {
    if (panel.style.display === "none" || !panel._wxStation) continue;
    const key = "/" + String(panel._wxStation).trim().replace(/[^A-Za-z0-9_-]/g, "_") + "/";
    if (urls.some((u) => u.indexOf(key) >= 0)) return true;
  }
  return false;
}

function onDataUpdated(urls) {
  let relevant = false;
  const parquet = [];
  for (const u of urls) {
    if (typeof u !== "string") continue;
    const name = chartNameOf(u);
    if (name !== null) {
      forgetChartFile(name);
      if (chartRelevant(name)) relevant = true;
      continue;
    }
    if (/\.parquet$/i.test(u)) parquet.push(u);
  }
  if (parquet.length) {
    if (_detailRef && typeof _detailRef.invalidate === "function") _detailRef.invalidate(parquet);
    if (detailUses(parquet)) relevant = true;
  }
  if (relevant) queueQuietRefresh();
}

function refreshBlocked() {
  if (!state.fc || !$panes || _stalePane || _pendingDetail) return true;
  if (_plotDragging || intentHeld()) return true;
  return !!document.querySelector(".js-plotly-plot:hover, .wx-stnf.open");
}

function queueQuietRefresh() {
  if (_dataRefreshQueued) return;
  _dataRefreshQueued = true;
  const attempt = () => {
    if (refreshBlocked()) {
      setTimeout(attempt, DATA_REFRESH_RETRY_MS);
      return;
    }
    whenFree(() => {
      if (refreshBlocked()) {
        setTimeout(attempt, DATA_REFRESH_RETRY_MS);
        return;
      }
      _dataRefreshQueued = false;
      quietRefresh();
    });
  };
  setTimeout(attempt, DATA_REFRESH_SETTLE_MS);
}

function quietRefresh() {
  if (!state.fc || !$panes) return;
  const panes = $panes;
  panes.classList.add("wx-quiet");
  state.hours = null;
  Promise.resolve(runAnalysis()).catch(() => {});
  const started = performance.now();
  const settle = () => {
    const pane = activePane();
    const ghost = pane && pane.querySelector(".wx-detail-ghost");
    if ((!_stalePane && !ghost) || performance.now() - started > QUIET_MAX_MS) {
      panes.classList.remove("wx-quiet");
      return;
    }
    setTimeout(settle, QUIET_POLL_MS);
  };
  setTimeout(settle, QUIET_POLL_MS);
}

function registerDataWorker() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  const sw = navigator.serviceWorker;
  sw.addEventListener("message", (ev) => {
    const d = ev.data;
    if (d && d.type === "wx-data-updated" && Array.isArray(d.urls)) onDataUpdated(d.urls);
  });
  if (typeof sw.startMessages === "function") sw.startMessages();
  const go = () => {
    sw.register(DATA_WORKER_URL, { scope: "./" }).catch(() => {});
  };
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}

watchControls();
watchNavOffset();
registerDataWorker();
window.addEventListener("popstate", applyRoute);
syncRangeButtons();
function showLanding() {
  document.documentElement.classList.remove("wx-routed");
}

populateDropdown()
  .then(applyRoute)
  .then(() => {
    if (!$fcSelect.value) showLanding();
  });

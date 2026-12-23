import {
  CIRCULAR_COLS,
  FWI_COLS,
  xLabel,
  disp,
  dispUnit,
} from "./data.js";

export const FONT_FAMILY =
  '"BC Sans", "Noto Sans", Verdana, Arial, sans-serif';

export const SERIES_COLOR = "#353433";
export const SERIES_FILL = "rgba(53, 52, 51, 0.08)";
export const SERIES_WIDTH = 1.9;
export const SERIES2_COLOR = "#255a90";
export const SERIES2_FILL = "rgba(37, 90, 144, 0.10)";
export const SERIES2_WIDTH = 1.5;
export const SERIES2_OPACITY = 0.45;
export const MATCH_COLOR = "#474543";

export const SENSOR_GROUPS = {
  SM: { label: "SM (%)", members: ["SM1", "SM2", "SM3"] },
  ST: { label: "ST (°C)", members: ["ST1", "ST2", "ST3"] },
};

export const GROUP_COLORS = ["#353433", "#44aa99", "#882255"];
const GROUP_WIDTH = 1.3;

export function groupMembers(series, key) {
  const group = SENSOR_GROUPS[key];
  const list = group ? group.members : [key];
  return list.filter((c) => c && series && series[c]);
}

function axisLabel(key) {
  return SENSOR_GROUPS[key] ? SENSOR_GROUPS[key].label : dispUnit(key);
}

export const ARROW_COL = "Wspd";
export const ARROW_DIR_COL = "Dir";

const ARROW_SYMBOL = "arrow-open";
const ARROW_STROKE = 1.3;
const ARROW_MISSING_SYMBOL = "circle";
const ARROW_SIZE = 11;
const ARROW_MISSING_SIZE = 4;
const ARROW_OPACITY = 0.9;

export const DENSITY_SCALE = [
  [0.0, "#f4f4f4"],
  [0.3, "#d8d8d8"],
  [0.6, "#9f9d9c"],
  [0.85, "#6b6966"],
  [1.0, "#2d2d2d"],
];

export const MUTED_SCALE = [
  [0.0, "#edebe9"],
  [1.0, "#d8d8d8"],
];

export const MUTED_OPACITY = 0.35;

export const PARCOORDS_MUTED = "#9f9d9c";

export const PARCOORDS_MUTED_OPACITY = 0.05;

export const WARM_SCALE = [
  [0.0, "#f4f4f4"],
  [0.25, "#f3c9a8"],
  [0.5, "#ee9a5c"],
  [0.75, "#d55e00"],
  [1.0, "#9a3f00"],
];

export const COOL_SCALE = [
  [0.0, "#f4f4f4"],
  [0.25, "#b3d4e8"],
  [0.5, "#5aa6d4"],
  [0.75, "#0072b2"],
  [1.0, "#004e7a"],
];

export const GREEN_SCALE = [
  [0.0, "#f4f4f4"],
  [0.25, "#b0decf"],
  [0.5, "#4fc3a1"],
  [0.75, "#009e73"],
  [1.0, "#006b4e"],
];

export const POWER_SCALE = [
  [0.0, "#f4f4f4"],
  [0.25, "#e3c3dd"],
  [0.5, "#cc86be"],
  [0.75, "#aa4499"],
  [1.0, "#76306a"],
];

export const PLAIN_SCALE = [
  [0.0, "#f4f4f4"],
  [0.5, "#898785"],
  [1.0, "#2d2d2d"],
];

const COL_SCALE = {
  Temp: WARM_SCALE,
  ST1: WARM_SCALE,
  ST2: WARM_SCALE,
  ST3: WARM_SCALE,
  Rh: COOL_SCALE,
  SM1: COOL_SCALE,
  SM2: COOL_SCALE,
  SM3: COOL_SCALE,
  Rn_1: COOL_SCALE,
  PrecipOP2: COOL_SCALE,
  PrecipPC2: COOL_SCALE,
  Rn_1_OP2: COOL_SCALE,
  Rn_1_PC2: COOL_SCALE,
  Wspd: GREEN_SCALE,
  Mx_Spd: GREEN_SCALE,
  Dir: GREEN_SCALE,
  Vbat: POWER_SCALE,
  Vslr: POWER_SCALE,
  Ibat: POWER_SCALE,
  PYR: POWER_SCALE,
};

for (const c of FWI_COLS) COL_SCALE[c] = WARM_SCALE;

export function scaleFor(col) {
  return COL_SCALE[col] || PLAIN_SCALE;
}

export const PARCOORDS_LINE = "rgba(37, 90, 144, 0.30)";

export const STATION_PALETTE = [
  "#332288", "#88ccee", "#44aa99", "#117733",
  "#999933", "#ddcc77", "#cc6677", "#882255",
];

export function discreteScale(n) {
  n = Math.max(1, Math.floor(n));
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = STATION_PALETTE[i % STATION_PALETTE.length];
    out.push([i / n, c]);
    out.push([(i + 1) / n, c]);
  }
  return out;
}

export function axisStyle(title) {
  return {
    title: { text: title, font: { color: "#2d2d2d", size: 12 } },
    tickfont: { color: "#6b6966" },
    showgrid: true,
    gridcolor: "#edebe9",
    gridwidth: 1,
    zeroline: false,
    showline: true,
    linecolor: "#d8d8d8",
    linewidth: 1,
  };
}

export function circularAxis(title) {
  return {
    title: { text: title, font: { color: "#2d2d2d", size: 12 } },
    range: [0, 360],
    tickmode: "array",
    tickvals: [0, 45, 90, 135, 180, 225, 270, 315, 360],
    ticktext: ["N", "NE", "E", "SE", "S", "SW", "W", "NW", "N"],
    tickfont: { color: "#6b6966" },
    showgrid: true,
    gridcolor: "#edebe9",
    gridwidth: 1,
    zeroline: false,
    showline: true,
    linecolor: "#d8d8d8",
    linewidth: 1,
  };
}

export function emptyFig(msg, height) {
  return {
    data: [],
    layout: {
      annotations: [
        {
          text: msg,
          xref: "paper",
          yref: "paper",
          x: 0.5,
          y: 0.5,
          showarrow: false,
          font: { size: 13, color: "#6b6966" },
        },
      ],
      height: height || 360,
      margin: { l: 40, r: 24, t: 24, b: 40 },
      paper_bgcolor: "white",
      plot_bgcolor: "#faf9f8",
      xaxis: { visible: false },
      yaxis: { visible: false },
    },
  };
}

export function normalizeDensitySelection(selection) {
  if (!selection) return null;
  const src = selection.range && (selection.range.x || selection.range.y)
    ? selection.range
    : selection;
  const rawX = src.x || src.xRange || src.xaxis || null;
  const rawY = src.y || src.yRange || src.yaxis || null;
  const norm = (a) => {
    if (!Array.isArray(a) || a.length !== 2) return null;
    const lo = Number(a[0]);
    const hi = Number(a[1]);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
    return [Math.min(lo, hi), Math.max(lo, hi)];
  };
  const x = norm(rawX);
  const y = norm(rawY);
  if (!x && !y) return null;
  return { x, y };
}

export function buildDensity(res, xcol, ycol, selection) {
  if (!res || !res.n.length)
    return emptyFig("No observations match the current filters.", 420);
  const nx = res.nx;
  const ny = res.ny;
  const hasMatch = !!res.sel;
  const grid = new Array(ny);
  const cnt = new Array(ny);
  const mcnt = hasMatch ? new Array(ny) : null;
  for (let r = 0; r < ny; r++) {
    grid[r] = new Array(nx).fill(null);
    cnt[r] = new Array(nx).fill(0);
    if (hasMatch) mcnt[r] = new Array(nx).fill(0);
  }
  let maxCount = 0;
  for (let i = 0; i < res.n.length; i++) {
    const yb = Math.min(Math.max(res.yb[i], 0), ny - 1);
    const xb = Math.min(Math.max(res.xb[i], 0), nx - 1);
    const c = res.n[i];
    grid[yb][xb] = Math.log10(c);
    cnt[yb][xb] = c;
    if (hasMatch) mcnt[yb][xb] = res.sel[i];
    if (c > maxCount) maxCount = c;
  }
  const xAxisVals = new Array(nx);
  for (let i = 0; i < nx; i++) xAxisVals[i] = res.x0 + (i + 0.5) * res.xs;
  const yAxisVals = new Array(ny);
  for (let i = 0; i < ny; i++) yAxisVals[i] = res.y0 + (i + 0.5) * res.ys;
  const isDateX = xcol === "DATE_TIME_PARSED";
  const isDateY = ycol === "DATE_TIME_PARSED";
  const xOut = isDateX ? xAxisVals.map((v) => v * 1000) : xAxisVals;
  const yOut = isDateY ? yAxisVals.map((v) => v * 1000) : yAxisVals;

  const xDomain = [res.x0, res.x0 + nx * res.xs];
  const yDomain = [res.y0, res.y0 + ny * res.ys];
  const xRange = isDateX ? xDomain.map((v) => v * 1000) : xDomain;
  const yRange = isDateY ? yDomain.map((v) => v * 1000) : yDomain;

  const zmin = 0;
  const zmax = Math.max(Math.log10(Math.max(maxCount, 1)), 0.3);
  const tickvals = [];
  const ticktext = [];
  for (let k = 1; k < zmax; k++) {
    tickvals.push(k);
    ticktext.push(Math.pow(10, k).toLocaleString("en-US"));
  }

  const xaxis = axisStyle(xLabel(xcol));
  if (isDateX) xaxis.type = "date";
  xaxis.range = xRange;
  xaxis.autorange = false;

  const yaxis = axisStyle(xLabel(ycol));
  if (isDateY) yaxis.type = "date";
  yaxis.range = yRange;
  yaxis.autorange = false;

  const hoverlabel = {
    bgcolor: "white",
    bordercolor: "#d8d8d8",
    font: { color: "#2d2d2d", size: 12 },
  };

  const colorbar = {
    title: {
      text: "hours",
      side: "right",
      font: { size: 11, color: "#474543" },
    },
    thickness: 12,
    len: 0.85,
    outlinewidth: 0,
    tickfont: { size: 11, color: "#6b6966" },
    tickvals,
    ticktext,
  };

  const hovertemplate =
    `${xLabel(xcol)}: %{x}<br>${xLabel(ycol)}: %{y}<br>` +
    "hours: %{customdata:,.0f}<extra></extra>";

  const sel = normalizeDensitySelection(selection);
  const data = [];

  if (!sel && !hasMatch) {
    data.push({
      type: "heatmap",
      x: xOut,
      y: yOut,
      z: grid,
      customdata: cnt,
      colorscale: DENSITY_SCALE,
      zmin,
      zmax,
      zauto: false,
      hoverongaps: false,
      xgap: 1,
      ygap: 1,
      hoverlabel,
      colorbar,
      hovertemplate,
    });
  } else {
    const inSel = (xv, yv) => {
      if (!sel) return true;
      if (sel.x && (xv < sel.x[0] || xv > sel.x[1])) return false;
      if (sel.y && (yv < sel.y[0] || yv > sel.y[1])) return false;
      return true;
    };
    const selGrid = new Array(ny);
    const selCnt = new Array(ny);
    for (let r = 0; r < ny; r++) {
      selGrid[r] = new Array(nx).fill(null);
      selCnt[r] = new Array(nx).fill(0);
      for (let c = 0; c < nx; c++) {
        if (grid[r][c] === null) continue;
        if (!inSel(xOut[c], yOut[r])) continue;
        const hits = hasMatch ? mcnt[r][c] : cnt[r][c];
        if (!hits) continue;
        selGrid[r][c] = Math.log10(hits);
        selCnt[r][c] = hits;
      }
    }

    data.push({
      type: "heatmap",
      x: xOut,
      y: yOut,
      z: grid,
      customdata: cnt,
      colorscale: MUTED_SCALE,
      zmin,
      zmax,
      zauto: false,
      opacity: MUTED_OPACITY,
      hoverongaps: false,
      xgap: 1,
      ygap: 1,
      showscale: false,
      hoverinfo: "skip",
    });

    data.push({
      type: "heatmap",
      x: xOut,
      y: yOut,
      z: selGrid,
      customdata: selCnt,
      colorscale: DENSITY_SCALE,
      zmin,
      zmax,
      zauto: false,
      hoverongaps: false,
      xgap: 1,
      ygap: 1,
      hoverlabel,
      colorbar,
      hovertemplate,
    });
  }

  return {
    data,
    layout: {
      height: 420,
      margin: { l: 64, r: 24, t: 16, b: 48 },
      plot_bgcolor: "#ffffff",
      paper_bgcolor: "white",
      font: { size: 11, color: "#474543", family: FONT_FAMILY },
      xaxis,
      yaxis,
      dragmode: "select",
      selectdirection: "any",
      showlegend: false,
      hoverlabel,
    },
  };
}

function intersectRanges(a, b) {
  if (a.length !== 1 || b.length !== 1) return a;
  const lo = Math.max(a[0][0], b[0][0]);
  const hi = Math.min(a[0][1], b[0][1]);
  return [[lo, Math.max(lo, hi)]];
}

function muteColorscale(base, cmin, cmax) {
  const span = cmax - cmin || 1;
  const pad = span * 0.08;
  const lo = cmin - pad;
  const f = pad / (span + pad);
  const scale = [
    [0, PARCOORDS_MUTED],
    [f, PARCOORDS_MUTED],
  ];
  for (const [p, c] of base) scale.push([f + p * (1 - f), c]);
  return { scale, cmin: lo, cmax, sentinel: cmin - pad / 2 };
}

function applyMute(line, match, n) {
  let any = false;
  for (let i = 0; i < n; i++)
    if (!match[i]) {
      any = true;
      break;
    }
  if (!any) return line;

  let base;
  let cmin;
  let cmax;
  let values;
  if (Array.isArray(line.color) || ArrayBuffer.isView(line.color)) {
    base = line.colorscale;
    values = line.color;
    if (Number.isFinite(line.cmin) && Number.isFinite(line.cmax)) {
      cmin = line.cmin;
      cmax = line.cmax;
    } else {
      cmin = Infinity;
      cmax = -Infinity;
      for (let i = 0; i < n; i++) {
        const v = values[i];
        if (!Number.isFinite(v)) continue;
        if (v < cmin) cmin = v;
        if (v > cmax) cmax = v;
      }
      if (!Number.isFinite(cmin) || !Number.isFinite(cmax)) {
        cmin = 0;
        cmax = 1;
      }
    }
  } else {
    base = [
      [0, line.color],
      [1, line.color],
    ];
    cmin = 0;
    cmax = 1;
    values = null;
  }

  const m = muteColorscale(base, cmin, cmax);
  const out = new Array(n);
  for (let i = 0; i < n; i++)
    out[i] = match[i] ? (values ? values[i] : cmax) : m.sentinel;
  line.color = out;
  line.colorscale = m.scale;
  line.cmin = m.cmin;
  line.cmax = m.cmax;
  return line;
}

export function buildParcoords(
  sample,
  dims,
  colourCol,
  constraints,
  stations,
  match
) {
  if (!sample || !sample.n || !dims || !dims.length)
    return emptyFig("Choose one or more attributes for the axes.");
  const df = sample.data;
  const extents = sample.extents || {};
  const usable = dims.filter((d) => df[d]);
  if (!usable.length) return emptyFig("Choose one or more attributes for the axes.");

  const cons = {};
  for (const c of constraints || []) {
    const col = c.col;
    if (!col) continue;
    if (col === "STATION_NAME") {
      const idx = (c.names || [])
        .map((nm) => stations.indexOf(nm))
        .filter((i) => i >= 0)
        .sort((a, b) => a - b);
      const runs = [];
      for (const i of idx) {
        if (runs.length && i === runs[runs.length - 1][1] + 1)
          runs[runs.length - 1][1] = i;
        else runs.push([i, i]);
      }
      if (runs.length) cons[col] = runs.map(([a, b]) => [a - 0.45, b + 0.45]);
      continue;
    }
    if (c.ranges && c.ranges.length)
      cons[col] = cons[col] ? intersectRanges(cons[col], c.ranges) : c.ranges;
  }

  const dimensions = [];
  for (const d of usable) {
    const spec = { label: xLabel(d) };
    if (d === "STATION_NAME") {
      spec.values = Array.from(df[d], (v) => (Number.isFinite(v) ? v : null));
      spec.tickvals = stations.map((_, i) => i);
      spec.ticktext = stations.slice();
      spec.range = [0, Math.max(0, stations.length - 1)];
    } else {
      const vals = df[d];
      let lo = extents[d] ? extents[d][0] : NaN;
      let hi = extents[d] ? extents[d][1] : NaN;
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) {
        lo = Infinity;
        hi = -Infinity;
        for (let i = 0; i < vals.length; i++) {
          const v = vals[i];
          if (Number.isFinite(v)) {
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
        }
      }
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) {
        hi = (Number.isFinite(lo) ? lo : 0) + 1;
        lo = hi - 1;
      }
      spec.values = vals;
      spec.range = CIRCULAR_COLS.has(d) ? [0, 360] : [lo, hi];
      if (CIRCULAR_COLS.has(d)) {
        spec.tickvals = [0, 90, 180, 270, 360];
        spec.ticktext = ["N", "E", "S", "W", "N"];
      }
    }
    if (cons[d])
      spec.constraintrange = cons[d].length === 1 ? cons[d][0] : cons[d];
    spec.multiselect = !!(cons[d] && cons[d].length > 1);
    dimensions.push(spec);
  }

  let line;
  if (colourCol && df[colourCol] && colourCol !== "STATION_NAME") {
    line = {
      color: df[colourCol],
      colorscale: scaleFor(colourCol),
      showscale: true,
      colorbar: {
        title: {
          text: xLabel(colourCol),
          side: "right",
          font: { size: 11, color: "#474543" },
        },
        thickness: 12,
        len: 0.85,
        outlinewidth: 0,
        tickfont: { size: 11, color: "#6b6966" },
      },
    };
  } else if (colourCol === "STATION_NAME" && df.STATION_NAME) {
    const n = Math.max(1, stations.length);
    line = {
      color: Array.from(df.STATION_NAME, (v) => (Number.isFinite(v) ? v : 0)),
      colorscale: discreteScale(n),
      cmin: -0.5,
      cmax: n - 0.5,
      showscale: false,
    };
  } else {
    line = { color: PARCOORDS_LINE };
  }

  if (match && match.length === sample.n) line = applyMute(line, match, sample.n);

  return {
    data: [
      {
        type: "parcoords",
        dimensions,
        line,
        unselected: {
          line: { color: PARCOORDS_MUTED, opacity: PARCOORDS_MUTED_OPACITY },
        },
        labelfont: { size: 12, color: "#2d2d2d" },
        tickfont: { size: 11, color: "#474543" },
        rangefont: { size: 11, color: "#6b6966" },
        labelangle: 0,
        labelside: "top",
      },
    ],
    layout: {
      height: 380,
      margin: { l: 64, r: 64, t: 56, b: 28 },
      paper_bgcolor: "white",
      plot_bgcolor: "white",
      font: { size: 11, color: "#474543", family: FONT_FAMILY },
    },
  };
}

const DETAIL_TIME_FORMAT = "%m-%d %H:%M";

const DETAIL_GAP_FACTOR = 3.0;

const DETAIL_GAP_MIN_MS = 2 * 3600 * 1000;

const DETAIL_MAX_SEGMENTS = 24;

const HOVER_TEXT_COLOR = "#2d2d2d";

export function isoStamp(ms) {
  const d = new Date(ms);
  const p = (v) => String(v).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
    `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`
  );
}

function stampLabel(t) {
  const d = new Date(t);
  const p = (v) => String(v).padStart(2, "0");
  return (
    `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ` +
    `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
  );
}

function labelledBands(alerts) {
  return ((alerts && alerts.bands) || []).filter(
    (b) => b.label && Number.isFinite(b.x0) && Number.isFinite(b.x1)
  );
}

const BAND_RGBA_RE = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i;

const BAND_SOLID_FALLBACK = "rgb(137, 135, 133)";

const BAND_FILL_FALLBACK = "rgba(137, 135, 133, 0.22)";

const BAND_TRACE_NAME = "Alert band";

function bandSolid(color) {
  const raw = String(color || "");
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw;
  const m = BAND_RGBA_RE.exec(raw);
  return m ? `rgb(${m[1]}, ${m[2]}, ${m[3]})` : BAND_SOLID_FALLBACK;
}

function bandHoverTraces(bands, times, vals, yaxis) {
  const out = [];
  for (const b of bands) {
    const x = [];
    const y = [];
    for (let k = 0; k < times.length; k++) {
      if (times[k] < b.x0 || times[k] > b.x1) continue;
      x.push(isoStamp(times[k]));
      y.push(vals[k]);
    }
    if (!x.length) continue;
    const color = bandSolid(b.fillcolor);
    out.push({
      type: "scatter",
      x,
      y,
      mode: "markers",
      name: BAND_TRACE_NAME,
      xaxis: "x",
      yaxis,
      marker: { color, size: 3, opacity: 0 },
      hovertemplate: `${b.label}<extra></extra>`,
      meta: { band_hover: true, band_color: color, band_fill: b.fillcolor || BAND_FILL_FALLBACK },
      showlegend: false,
    });
  }
  return out;
}

function alertPoints(alerts) {
  const out = [];
  for (const p of (alerts && alerts.points) || []) {
    if (!Number.isFinite(p.t) || !Number.isFinite(p.y)) continue;
    out.push(p);
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

function stepMs(series) {
  const t = series && series.t;
  const n = (series && series.n) || 0;
  if (!t || n < 2) return 3600000;
  let best = Infinity;
  for (let i = 1; i < n; i++) {
    const d = t[i] - t[i - 1];
    if (d > 0 && d < best) best = d;
  }
  return Number.isFinite(best) && best > 0 ? best : 3600000;
}

function nearestSlot(times, t) {
  if (!times.length) return -1;
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(times[lo - 1] - t) <= Math.abs(times[lo] - t)) return lo - 1;
  return lo;
}

function gapCuts(times) {
  if (times.length < 3) return [];
  const steps = [];
  for (let i = 1; i < times.length; i++) {
    const d = times[i] - times[i - 1];
    if (d > 0) steps.push(d);
  }
  if (!steps.length) return [];
  steps.sort((a, b) => a - b);
  const mid = steps.length >> 1;
  const median =
    steps.length % 2 ? steps[mid] : (steps[mid - 1] + steps[mid]) / 2;
  const limit = Math.max(DETAIL_GAP_FACTOR * median, DETAIL_GAP_MIN_MS);
  const cuts = [];
  for (let i = 1; i < times.length; i++) {
    if (times[i] - times[i - 1] > limit) cuts.push(i);
  }
  return cuts;
}

function seriesTrace(series, col, alerts, opts) {
  const v = series && series[col];
  if (!v) return null;
  const circular = CIRCULAR_COLS.has(col);
  const dir = opts.arrows ? series[ARROW_DIR_COL] : null;
  const arrows = !!dir;
  const dirLabel = dispUnit(ARROW_DIR_COL);
  const bands = opts.withAlerts ? labelledBands(alerts) : [];
  const times = [];
  const vals = [];
  const angles = [];

  for (let i = 0; i < series.n; i++) {
    if (!Number.isFinite(v[i])) continue;
    times.push(series.t[i]);
    vals.push(v[i]);
    if (arrows) angles.push(Number.isFinite(dir[i]) ? Math.round(dir[i]) % 360 : null);
  }
  if (!times.length) return null;

  const cuts = gapCuts(times);
  const split = cuts.length > 0 && cuts.length + 1 <= DETAIL_MAX_SEGMENTS;
  const edges = split ? [0].concat(cuts, [times.length]) : [0, times.length];
  const breaks = split ? new Set() : new Set(cuts);

  const segments = [];
  const segOf = new Array(times.length);
  const slotOf = new Array(times.length);

  for (let s = 0; s < edges.length - 1; s++) {
    const seg = { x: [], y: [], text: [], angle: [], symbol: [], size: [], alerts: [] };
    for (let k = edges[s]; k < edges[s + 1]; k++) {
      const t = times[k];
      if (breaks.has(k)) {
        seg.x.push(isoStamp(times[k - 1] + 1000));
        seg.y.push(null);
        seg.text.push("");
        seg.alerts.push(null);
        if (arrows) {
          seg.angle.push(0);
          seg.symbol.push(ARROW_MISSING_SYMBOL);
          seg.size.push(0);
        }
      }
      segOf[k] = s;
      slotOf[k] = seg.x.length;
      seg.x.push(isoStamp(t));
      seg.y.push(vals[k]);
      seg.alerts.push(null);
      if (arrows) {
        const a = angles[k];
        const known = a !== null;
        seg.angle.push(known ? (a + 180) % 360 : 0);
        seg.symbol.push(known ? ARROW_SYMBOL : ARROW_MISSING_SYMBOL);
        seg.size.push(known ? ARROW_SIZE : ARROW_MISSING_SIZE);
        seg.text.push(`<br>${dirLabel}: ${known ? a : "n/a"}`);
      } else {
        seg.text.push("");
      }
    }
    if (seg.x.length) segments.push(seg);
  }

  const folded = new Set();
  if (opts.withAlerts) {
    for (let k = 0; k < opts.alertPts.length; k++) {
      const p = opts.alertPts[k];
      const near = nearestSlot(times, p.t);
      if (near < 0 || Math.abs(times[near] - p.t) > opts.tolerance) continue;
      const seg = segments[segOf[near]];
      const slot = slotOf[near];
      if (!seg.alerts[slot]) seg.alerts[slot] = [];
      seg.alerts[slot].push({
        text: p.text || `Alert \u00b7 ${stampLabel(p.t)}`,
        color: p.color || MATCH_COLOR,
      });
      folded.add(k);
    }
  }

  const value = circular ? "%{y:.0f}" : "%{y:.1f}";
  const traces = segments.map((seg, si) => {
    if (arrows) {
      return {
        type: "scattergl",
        x: seg.x,
        y: seg.y,
        mode: "markers",
        name: disp(col),
        xaxis: "x",
        yaxis: opts.yaxis,
        marker: {
          color: opts.color,
          size: seg.size,
          symbol: seg.symbol,
          angle: seg.angle,
          opacity: ARROW_OPACITY,
          line: { width: ARROW_STROKE, color: opts.color },
        },
        text: seg.text,
        hovertemplate: `${dispUnit(col)}: ${value}%{text}<extra></extra>`,
        wxAlerts: seg.alerts,
        showlegend: false,
      };
    }
    const lone = seg.x.length === 1;
    const trace = {
      type: circular ? "scattergl" : "scatter",
      x: seg.x,
      y: seg.y,
      mode: circular ? "markers" : lone ? "lines+markers" : "lines",
      name: disp(col),
      xaxis: "x",
      yaxis: opts.yaxis,
      marker: {
        color: opts.color,
        size: 3,
        opacity: circular ? 0.35 : lone ? 1 : 0.35,
        line: { width: 0 },
      },
      line: { color: opts.color, width: opts.width || SERIES_WIDTH, shape: "linear" },
      connectgaps: false,
      text: seg.text,
      hovertemplate: `${dispUnit(col)}: ${value}%{text}<extra></extra>`,
      wxAlerts: seg.alerts,
      showlegend: !!opts.legend && si === 0,
    };
    if (opts.legend) trace.legendgroup = col;
    if (!circular && !opts.noFill) {
      trace.fill = "tozeroy";
      trace.fillcolor = opts.fillcolor;
    }
    return trace;
  });
  return {
    traces: traces.concat(bandHoverTraces(bands, times, vals, opts.yaxis)),
    folded,
  };
}

function markerTrace(points, yaxis, hoverable, showlegend, visible) {
  if (!points.length) return null;
  const x = [];
  const y = [];
  const colors = [];
  const text = [];
  for (const p of points) {
    x.push(isoStamp(p.t));
    y.push(p.y);
    colors.push(p.color || MATCH_COLOR);
    text.push(p.text ? p.text : `Alert \u00b7 ${stampLabel(p.t)}`);
  }
  const trace = {
    type: "scatter",
    x,
    y,
    mode: "markers",
    name: "Alerts",
    xaxis: "x",
    yaxis,
    marker: {
      color: colors,
      size: 9,
      symbol: "circle",
      line: { width: 1, color: "white" },
      opacity: 1,
    },
    cliponaxis: false,
    showlegend: !!showlegend,
    visible: visible ? true : "legendonly",
  };
  if (hoverable) {
    trace.text = text;
    trace.hoverinfo = "text";
  } else {
    trace.hoverinfo = "skip";
  }
  return trace;
}

function alertTraces(points, folded, yaxis, showlegend, visible) {
  if (!points.length) return [];
  const out = [];
  const drawn = markerTrace(points, yaxis, false, showlegend, visible);
  if (drawn) out.push(drawn);
  const loose = points.filter((_p, k) => !folded.has(k));
  if (loose.length) {
    const extra = markerTrace(loose, yaxis, true, false, visible);
    if (extra) out.push(extra);
  }
  return out;
}

function alertBands(alerts, yaxis) {
  const out = [];
  for (const b of (alerts && alerts.bands) || []) {
    if (!Number.isFinite(b.x0) || !Number.isFinite(b.x1)) continue;
    out.push({
      type: "rect",
      xref: "x",
      yref: yaxis + " domain",
      x0: isoStamp(b.x0),
      x1: isoStamp(b.x1),
      y0: 0,
      y1: 1,
      fillcolor: b.fillcolor || "rgba(137, 135, 133, 0.22)",
      line: { width: 0 },
      layer: "below",
    });
  }
  return out;
}

function groupTraces(series, key, yaxis, tolerance) {
  const members = SENSOR_GROUPS[key].members;
  const out = [];
  for (const col of groupMembers(series, key)) {
    const built = seriesTrace(series, col, null, {
      yaxis,
      color: GROUP_COLORS[members.indexOf(col) % GROUP_COLORS.length],
      width: GROUP_WIDTH,
      withAlerts: false,
      alertPts: [],
      tolerance,
      arrows: false,
      noFill: true,
      legend: true,
    });
    if (built) out.push(...built.traces);
  }
  return out;
}

export function buildStationDetail(
  series,
  plotCol,
  plotCol2,
  alerts,
  alerts2,
  showAlerts,
  arrows
) {
  if (!series || !series.n || !groupMembers(series, plotCol).length)
    return emptyFig("No data for this station.", 440);

  const show = showAlerts !== false;
  const grouped1 = !!SENSOR_GROUPS[plotCol];
  const circular = !grouped1 && CIRCULAR_COLS.has(plotCol);
  const tolerance = Math.max(1, Math.floor(stepMs(series) / 2));
  const arrowsOk = !!arrows && !!series[ARROW_DIR_COL];

  const data = [];
  let built = null;
  if (grouped1) {
    data.push(...groupTraces(series, plotCol, "y", tolerance));
  } else {
    const pts = show ? alertPoints(alerts) : [];
    built = seriesTrace(series, plotCol, alerts, {
      yaxis: "y",
      color: SERIES_COLOR,
      fillcolor: SERIES_FILL,
      width: SERIES_WIDTH,
      withAlerts: show,
      alertPts: pts,
      tolerance,
      arrows: arrowsOk && plotCol === ARROW_COL,
    });
    if (built) data.push(...built.traces);
  }

  let hasSecond = !!(
    plotCol2 &&
    plotCol2 !== plotCol &&
    groupMembers(series, plotCol2).length
  );
  const grouped2 = hasSecond && !!SENSOR_GROUPS[plotCol2];
  let built2 = null;
  if (hasSecond && grouped2) {
    const traces = groupTraces(series, plotCol2, "y2", tolerance);
    if (traces.length) data.push(...traces);
    else hasSecond = false;
  } else if (hasSecond) {
    const pts2 = show ? alertPoints(alerts2) : [];
    built2 = seriesTrace(series, plotCol2, alerts2, {
      yaxis: "y2",
      color: SERIES2_COLOR,
      fillcolor: SERIES2_FILL,
      width: SERIES2_WIDTH,
      withAlerts: show,
      alertPts: pts2,
      tolerance,
      arrows: arrowsOk && plotCol2 === ARROW_COL,
    });
    if (built2) data.push(...built2.traces);
    else hasSecond = false;
  }
  const ownAlerts = grouped1 ? null : alerts;
  const ownAlerts2 = grouped2 ? null : alerts2;

  const primaryAlerts = alertTraces(
    alertPoints(ownAlerts),
    (built && built.folded) || new Set(),
    "y",
    true,
    show
  );
  for (const tr of primaryAlerts) data.push(tr);

  const secondAlerts = hasSecond
    ? alertTraces(
        alertPoints(ownAlerts2),
        (built2 && built2.folded) || new Set(),
        "y2",
        !primaryAlerts.length,
        show
      )
    : [];
  for (const tr of secondAlerts) data.push(tr);

  const hasAlerts = !!(primaryAlerts.length || secondAlerts.length);
  const hasGroups = grouped1 || (hasSecond && grouped2);

  const panels = hasSecond ? 2 : 1;
  const panelGap = 0.08;
  const panelH = (1 - (panels - 1) * panelGap) / panels;
  const domains = [];
  let topEdge = 1;
  for (let i = 0; i < panels; i++) {
    domains.push([
      Math.max(0, +(topEdge - panelH).toFixed(4)),
      +topEdge.toFixed(4),
    ]);
    topEdge = topEdge - panelH - panelGap;
  }

  const layout = {
    height: 440,
    margin: { l: 60, r: 24, t: 20, b: 40 },
    plot_bgcolor: "#ffffff",
    paper_bgcolor: "white",
    font: { size: 11, color: "#474543", family: FONT_FAMILY },
    showlegend: hasAlerts || hasGroups,
    legend: {
      orientation: "h",
      yanchor: "bottom",
      y: 1.02,
      xanchor: "right",
      x: 1,
      bgcolor: "rgba(255,255,255,0)",
      font: { size: 11 },
    },
    hovermode: "x unified",
    hoverlabel: {
      bgcolor: "white",
      bordercolor: "#d8d8d8",
      font: { color: HOVER_TEXT_COLOR },
      align: "left",
    },
    xaxis: {
      type: "date",
      anchor: hasSecond ? "y2" : "y",
      showgrid: true,
      gridcolor: "#edebe9",
      gridwidth: 1,
      showline: true,
      linecolor: "#d8d8d8",
      linewidth: 1,
      ticks: "outside",
      tickcolor: "#d8d8d8",
      ticklen: 4,
      hoverformat: DETAIL_TIME_FORMAT,
      rangeslider: { visible: true, thickness: 0.08, bgcolor: "#faf9f8" },
    },
    yaxis: circular
      ? circularAxis(dispUnit(plotCol))
      : axisStyle(axisLabel(plotCol)),
  };
  layout.yaxis.domain = domains[0];
  layout.yaxis.anchor = "x";
  if (hasSecond) {
    const y2 = !grouped2 && CIRCULAR_COLS.has(plotCol2)
      ? circularAxis(dispUnit(plotCol2))
      : axisStyle(axisLabel(plotCol2));
    if (!grouped2) {
      y2.title.font = { color: SERIES2_COLOR, size: 12 };
      y2.tickfont = { color: SERIES2_COLOR };
    }
    y2.domain = domains[1];
    y2.anchor = "x";
    layout.yaxis2 = y2;
  }

  if (show) {
    const shapes = alertBands(ownAlerts, "y");
    if (hasSecond) shapes.push(...alertBands(ownAlerts2, "y2"));
    if (shapes.length) layout.shapes = shapes;
  }

  return { data, layout };
}

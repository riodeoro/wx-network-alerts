import * as esbuild from "esbuild";
import { createHash } from "node:crypto";
import { readFile, writeFile, rm, mkdir, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "dist");
const TARGET = ["es2020"];
const HASH_LEN = 10;
const COPY = ["sw.js", "station.jpg"];

const PLOTLY_CDN = "https://cdn.plot.ly/plotly-2.35.2.min.js";
const DETAIL_IMPORT = 'import("./detail.js")';

function hashOf(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, HASH_LEN);
}

async function emit(base, ext, text) {
  const name = `${base}.${hashOf(text)}.${ext}`;
  await writeFile(path.join(OUT, name), text);
  return name;
}

function swap(text, from, to, file) {
  const parts = text.split(from);
  if (parts.length !== 2) {
    throw new Error(`${file}: expected exactly one ${JSON.stringify(from)}, found ${parts.length - 1}`);
  }
  return parts.join(to);
}

async function bundle(options) {
  const res = await esbuild.build({
    bundle: true,
    minify: true,
    write: false,
    target: TARGET,
    legalComments: "none",
    logLevel: "warning",
    ...options,
  });
  return res.outputFiles[0].text;
}

async function script(file, edit) {
  let text = await readFile(path.join(ROOT, file), "utf8");
  if (edit) text = edit(text);
  const res = await esbuild.transform(text, {
    loader: "js",
    minify: true,
    target: TARGET,
    legalComments: "none",
  });
  return res.code;
}

async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  const plotly = await emit(
    "plotly-wx",
    "js",
    await bundle({
      entryPoints: [path.join(ROOT, "build", "plotly-wx.js")],
      format: "iife",
      define: { global: "window" },
      loader: { ".css": "empty" },
    })
  );

  const detail = await emit(
    "detail",
    "js",
    await bundle({
      entryPoints: [path.join(ROOT, "detail.js")],
      format: "esm",
      external: ["https://*"],
    })
  );

  const lite = await emit(
    "liteplot",
    "js",
    await script("liteplot.js", (t) =>
      swap(t, JSON.stringify(PLOTLY_CDN), JSON.stringify("./" + plotly), "liteplot.js")
    )
  );

  const app = await emit(
    "app",
    "js",
    await script("app.js", (t) => swap(t, DETAIL_IMPORT, `import("./${detail}")`, "app.js"))
  );

  const css = await esbuild.transform(await readFile(path.join(ROOT, "style.css"), "utf8"), {
    loader: "css",
    minify: true,
  });
  const style = await emit("style", "css", css.code);

  let html = await readFile(path.join(ROOT, "index.html"), "utf8");
  html = swap(html, 'href="style.css"', `href="${style}"`, "index.html");
  html = swap(html, 'src="liteplot.js"', `src="${lite}"`, "index.html");
  html = swap(html, 'src="app.js"', `src="${app}"`, "index.html");
  html = swap(html, '<link rel="preconnect" href="https://cdn.plot.ly">\n', "", "index.html");
  await writeFile(path.join(OUT, "index.html"), html);

  for (const file of COPY) await copyFile(path.join(ROOT, file), path.join(OUT, file));

  console.log([plotly, detail, lite, app, style].join("\n"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

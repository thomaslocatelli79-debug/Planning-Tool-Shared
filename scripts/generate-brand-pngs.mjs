/**
 * Optional PNG export for Planning Tool brand SVGs.
 *
 * PNGs are NOT required for the app — `public/favicon.svg` and the
 * `public/brand/*.svg` set are the source of truth.
 *
 * Usage:
 *   node scripts/generate-brand-pngs.mjs
 *
 * Requires one of:
 *   - sharp  (preferred): npm i -D sharp
 *   - @resvg/resvg-js     : npm i -D @resvg/resvg-js
 *
 * If neither is installed, this script exits 0 after printing instructions
 * (so it never breaks CI).
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const brandDir = path.join(root, "public", "brand");
const outDir = path.join(brandDir, "png");

const TARGETS = [
  { file: "logo-mark.svg", width: 512, out: "logo-mark-512.png" },
  { file: "logo-mark.svg", width: 192, out: "logo-mark-192.png" },
  { file: "logo-horizontal.svg", width: 720, out: "logo-horizontal-720.png" },
  { file: "logo-horizontal-dark.svg", width: 720, out: "logo-horizontal-dark-720.png" },
  { file: "logo-horizontal-light.svg", width: 720, out: "logo-horizontal-light-720.png" },
  { file: "logo-monochrome.svg", width: 720, out: "logo-monochrome-720.png" },
  { file: "../favicon.svg", width: 32, out: "favicon-32.png" },
  { file: "../favicon.svg", width: 180, out: "apple-touch-icon-180.png" },
];

async function loadRenderer() {
  try {
    const sharp = (await import("sharp")).default;
    return {
      name: "sharp",
      async render(svgBuffer, width) {
        return sharp(svgBuffer).resize({ width }).png().toBuffer();
      },
    };
  } catch {
    // optional dependency
  }

  try {
    const { Resvg } = await import("@resvg/resvg-js");
    return {
      name: "@resvg/resvg-js",
      async render(svgBuffer, width) {
        const resvg = new Resvg(svgBuffer, {
          fitTo: { mode: "width", value: width },
        });
        return resvg.render().asPng();
      },
    };
  } catch {
    // optional dependency
  }

  return null;
}

async function main() {
  const renderer = await loadRenderer();

  if (!renderer) {
    console.log(`
Planning Tool — brand PNG generation (optional)
------------------------------------------------------
SVGs in public/brand/ and public/favicon.svg are sufficient for the app.

To generate PNG exports, install ONE renderer and re-run:

  npm i -D sharp
  # or
  npm i -D @resvg/resvg-js

  node scripts/generate-brand-pngs.mjs

Outputs would be written to: public/brand/png/
`);
    process.exit(0);
  }

  await mkdir(outDir, { recursive: true });
  console.log(`Using renderer: ${renderer.name}`);

  for (const target of TARGETS) {
    const svgPath = path.resolve(brandDir, target.file);
    const svgBuffer = await readFile(svgPath);
    const png = await renderer.render(svgBuffer, target.width);
    const outPath = path.join(outDir, target.out);
    await writeFile(outPath, png);
    console.log(`Wrote ${path.relative(root, outPath)} (${target.width}px)`);
  }

  console.log("Done. PNG exports are optional; prefer SVG in the product UI.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

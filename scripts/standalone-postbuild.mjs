import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(root, ".next", "standalone");
if (!existsSync(path.join(standalone, "server.js"))) {
  console.info("[standalone] output standalone assente, skip postbuild");
  process.exit(0);
}
const staticSrc = path.join(root, ".next", "static");
const staticDest = path.join(standalone, ".next", "static");
if (existsSync(staticSrc)) {
  mkdirSync(path.dirname(staticDest), { recursive: true });
  cpSync(staticSrc, staticDest, { recursive: true, force: true });
}
const publicSrc = path.join(root, "public");
if (existsSync(publicSrc)) {
  cpSync(publicSrc, path.join(standalone, "public"), { recursive: true, force: true });
}

// Next standalone tracing can omit pdfkit AFM/font files required at runtime.
for (const pkg of ["pdfkit", "fontkit", "linebreak", "jpeg-exif", "png-js"]) {
  const src = path.join(root, "node_modules", pkg);
  if (existsSync(src)) {
    cpSync(src, path.join(standalone, "node_modules", pkg), {
      recursive: true,
      force: true,
    });
  }
}
console.info("[standalone] static/public e runtime PDF copiati in .next/standalone");

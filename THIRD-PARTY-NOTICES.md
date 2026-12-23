# Third-party notices

This file records third-party components used by Planning Tool.
It is not a licence for the Planning Tool application source.
No project-wide open-source licence is granted by this notice.

This inventory was prepared from the lockfiles distributed with this repository
and from the corresponding installed package metadata. It is a technical notice,
not a legal certification.

## 1. Application source

The Planning Tool application source is distributed without an accompanying
MIT, GPL, Apache or other project licence. Third-party components remain under
their own licences.

## 2. Direct npm dependencies

| Package | Declared range | Role |
|---|---|---|
| next | 16.5.3 | Application framework |
| react / react-dom | 19.2.8 | User interface |
| @prisma/client / prisma | 6.19.3 | Database access and migrations |
| exceljs | ^4.4.0 | Spreadsheet import and export |
| nodemailer | ^10.6.11 | Optional SMTP delivery |
| pdfkit | ^0.19.1 | PDF generation |
| zod | ^4.6.7 | Request validation |
| date-fns | ^4.4.0 | Date handling |
| lucide-react | ^0.552.0 | Interface icons |
| clsx / tailwind-merge | declared in package.json | CSS class helpers |

Exact installed versions are recorded in `package-lock.json`.

## 3. Dual-licensed and conditional components

### JSZip

`jszip` is dual-licensed MIT OR GPL-3.0-or-later. Planning Tool uses the MIT
option. The GPL option is not elected.

### Sharp and libvips

`sharp` is Apache-2.0. The Windows binary package `@img/sharp-win32-x64`
declares `Apache-2.0 AND LGPL-3.0-or-later` and bundles libvips and other
native libraries.

Source-only distribution of this repository does not itself ship the compiled
native libraries. A later production install or standalone build may download
or copy those binaries. Redistribution of compiled Sharp/libvips binaries can
impose LGPL notice, source-availability and replaceability duties for those
libraries. Those duties do not automatically require publication of the
Planning Tool application source.

### Mozilla Public License components

Development CSS tooling includes `lightningcss` packages under MPL-2.0.
The desktop Rust stack includes these MPL-2.0 crates:

- cssparser
- cssparser-macros
- dtoa-short
- option-ext
- selectors

MPL-2.0 is file-level copyleft. If those files or crates are redistributed,
the MPL-covered source and notices must remain available under MPL-2.0.
This does not by itself place the Planning Tool application source under MPL.

### buffers 0.1.1

The installed `buffers@0.1.1` package and the npm registry record declare no
licence and contain no licence file. The Debian copyright record for
`node-buffers 0.1.1-2` classifies the upstream package as MIT and cites
upstream commit `1b745ee35d33eb166e15ef1866073a07c6d7de87`.

The Debian upstream tarball for version 0.1.1 matches the installed npm
package files. That tarball also contains no licence field or licence file.
The cited upstream commit could not be retrieved. `buffers@0.1.1` therefore
remains unverified. The working dependency was not replaced.

## 4. Assets and runtimes

- Interface SVGs and the favicon are Planning Tool identity assets. Wordmarks
  were updated to Planning Tool. Independent ownership certification is not
  claimed.
- Desktop icons are generic calendar-and-check marks without organisation
  names. Independent ownership certification is not claimed.
- No Microsoft font files are bundled. The stylesheet uses local system fonts.
- The optional Cloudflared executable is not distributed.
- Node.js is required to run the source installation. A later desktop package
  that copies `node.exe` must retain the Node.js licence and bundled notices.
- A later desktop package may use Microsoft WebView2 under Microsoft
  redistribution terms.
- SQLite is in the public domain.

## 5. npm package inventory

| Package | Version | Licence | Scope |
|---|---|---|---|
| @alloc/quick-lru | 5.2.0 | MIT | development |
| @babel/code-frame | 7.29.7 | MIT | development |
| @babel/compat-data | 7.29.7 | MIT | development |
| @babel/core | 7.29.7 | MIT | development |
| @babel/generator | 7.29.8 | MIT | development |
| @babel/helper-compilation-targets | 7.29.7 | MIT | development |
| @babel/helper-globals | 7.29.7 | MIT | development |
| @babel/helper-module-imports | 7.29.7 | MIT | development |
| @babel/helper-module-transforms | 7.29.7 | MIT | development |
| @babel/helper-plugin-utils | 7.29.7 | MIT | development |
| @babel/helper-string-parser | 7.29.7 | MIT | development |
| @babel/helper-validator-identifier | 7.29.7 | MIT | development |
| @babel/helper-validator-option | 7.29.7 | MIT | development |
| @babel/helpers | 7.29.7 | MIT | development |
| @babel/parser | 7.29.8 | MIT | development |
| @babel/plugin-transform-react-jsx-self | 7.29.7 | MIT | development |
| @babel/plugin-transform-react-jsx-source | 7.29.7 | MIT | development |
| @babel/template | 7.29.7 | MIT | development |
| @babel/traverse | 7.29.8 | MIT | development |
| @babel/types | 7.29.8 | MIT | development |
| @emnapi/runtime | 1.11.3 | MIT | optional |
| @esbuild/aix-ppc64 | 0.28.1 | MIT | development |
| @esbuild/android-arm | 0.28.1 | MIT | development |
| @esbuild/android-arm64 | 0.28.1 | MIT | development |
| @esbuild/android-x64 | 0.28.1 | MIT | development |
| @esbuild/darwin-arm64 | 0.28.1 | MIT | development |
| @esbuild/darwin-x64 | 0.28.1 | MIT | development |
| @esbuild/freebsd-arm64 | 0.28.1 | MIT | development |
| @esbuild/freebsd-x64 | 0.28.1 | MIT | development |
| @esbuild/linux-arm | 0.28.1 | MIT | development |
| @esbuild/linux-arm64 | 0.28.1 | MIT | development |
| @esbuild/linux-ia32 | 0.28.1 | MIT | development |
| @esbuild/linux-loong64 | 0.28.1 | MIT | development |
| @esbuild/linux-mips64el | 0.28.1 | MIT | development |
| @esbuild/linux-ppc64 | 0.28.1 | MIT | development |
| @esbuild/linux-riscv64 | 0.28.1 | MIT | development |
| @esbuild/linux-s390x | 0.28.1 | MIT | development |
| @esbuild/linux-x64 | 0.28.1 | MIT | development |
| @esbuild/netbsd-arm64 | 0.28.1 | MIT | development |
| @esbuild/netbsd-x64 | 0.28.1 | MIT | development |
| @esbuild/openbsd-arm64 | 0.28.1 | MIT | development |
| @esbuild/openbsd-x64 | 0.28.1 | MIT | development |
| @esbuild/openharmony-arm64 | 0.28.1 | MIT | development |
| @esbuild/sunos-x64 | 0.28.1 | MIT | development |
| @esbuild/win32-arm64 | 0.28.1 | MIT | development |
| @esbuild/win32-ia32 | 0.28.1 | MIT | development |
| @esbuild/win32-x64 | 0.28.1 | MIT | development |
| @eslint-community/eslint-utils | 4.10.1 | MIT | development |
| @eslint-community/eslint-utils/node_modules/eslint-visitor-keys | 3.4.3 | Apache-2.0 | development |
| @eslint-community/regexpp | 4.12.2 | MIT | development |
| @eslint/config-array | 0.21.2 | Apache-2.0 | development |
| @eslint/config-helpers | 0.4.2 | Apache-2.0 | development |
| @eslint/core | 0.17.0 | Apache-2.0 | development |
| @eslint/eslintrc | 3.3.6 | MIT | development |
| @eslint/js | 9.39.5 | MIT | development |
| @eslint/object-schema | 2.1.7 | Apache-2.0 | development |
| @eslint/plugin-kit | 0.4.1 | Apache-2.0 | development |
| @fast-csv/format | 4.3.5 | MIT | production |
| @fast-csv/format/node_modules/@types/node | 14.18.63 | MIT | production |
| @fast-csv/parse | 4.3.6 | MIT | production |
| @fast-csv/parse/node_modules/@types/node | 14.18.63 | MIT | production |
| @humanfs/core | 0.19.2 | Apache-2.0 | development |
| @humanfs/node | 0.16.8 | Apache-2.0 | development |
| @humanfs/types | 0.15.0 | Apache-2.0 | development |
| @humanwhocodes/module-importer | 1.0.1 | Apache-2.0 | development |
| @humanwhocodes/retry | 0.4.3 | Apache-2.0 | development |
| @img/colour | 1.1.0 | MIT | optional |
| @img/sharp-darwin-arm64 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-darwin-x64 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-freebsd-wasm32 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-libvips-darwin-arm64 | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-libvips-darwin-x64 | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-libvips-linux-arm | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-libvips-linux-arm64 | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-libvips-linux-ppc64 | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-libvips-linux-riscv64 | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-libvips-linux-s390x | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-libvips-linux-x64 | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-libvips-linuxmusl-arm64 | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-libvips-linuxmusl-x64 | 1.3.5 | LGPL-3.0-or-later | optional |
| @img/sharp-linux-arm | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-linux-arm64 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-linux-ppc64 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-linux-riscv64 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-linux-s390x | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-linux-x64 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-linuxmusl-arm64 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-linuxmusl-x64 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-wasm32 | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later AND MIT | optional |
| @img/sharp-webcontainers-wasm32 | 0.35.6 | Apache-2.0 | optional |
| @img/sharp-win32-arm64 | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later | optional |
| @img/sharp-win32-ia32 | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later | optional |
| @img/sharp-win32-x64 | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later | optional |
| @isaacs/nonrecursive-glob-match | 1.1.9 | BlueOak-1.0.0 | development |
| @jridgewell/gen-mapping | 0.3.13 | MIT | development |
| @jridgewell/remapping | 2.3.5 | MIT | development |
| @jridgewell/resolve-uri | 3.1.2 | MIT | development |
| @jridgewell/sourcemap-codec | 1.5.5 | MIT | development |
| @jridgewell/trace-mapping | 0.3.31 | MIT | development |
| @next/env | 16.5.3 | MIT | production |
| @next/safe-image-optimization | 0.0.5 | MIT | production |
| @next/safe-image-optimization-darwin-arm64 | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-darwin-x64 | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-freebsd-wasm | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-linux-arm64-gnu | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-linux-arm64-musl | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-linux-riscv64-gnu | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-linux-x64-gnu | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-linux-x64-musl | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-webcontainers-wasm | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-win32-arm64-msvc | 0.0.5 | MIT | optional |
| @next/safe-image-optimization-win32-x64-msvc | 0.0.5 | MIT | optional |
| @next/swc-darwin-arm64 | 16.5.3 | MIT | optional |
| @next/swc-darwin-x64 | 16.5.3 | MIT | optional |
| @next/swc-linux-arm64-gnu | 16.5.3 | MIT | optional |
| @next/swc-linux-arm64-musl | 16.5.3 | MIT | optional |
| @next/swc-linux-x64-gnu | 16.5.3 | MIT | optional |
| @next/swc-linux-x64-musl | 16.5.3 | MIT | optional |
| @next/swc-win32-arm64-msvc | 16.5.3 | MIT | optional |
| @next/swc-win32-x64-msvc | 16.5.3 | MIT | optional |
| @noble/ciphers | 1.3.0 | MIT | production |
| @noble/hashes | 1.8.0 | MIT | production |
| @oxc-project/types | 0.163.0 | MIT | development |
| @playwright/test | 1.62.1 | Apache-2.0 | production |
| @prisma/client | 6.19.3 | Apache-2.0 | production |
| @prisma/config | 6.19.3 | Apache-2.0 | production |
| @prisma/debug | 6.19.3 | Apache-2.0 | production |
| @prisma/engines | 6.19.3 | Apache-2.0 | production |
| @prisma/engines-version | 7.1.1-3.c2990dca591cba766e3b7ef5d9e8a84796e47ab7 | Apache-2.0 | production |
| @prisma/fetch-engine | 6.19.3 | Apache-2.0 | production |
| @prisma/get-platform | 6.19.3 | Apache-2.0 | production |
| @rolldown/binding-android-arm-eabi | 1.5.1 | MIT | development |
| @rolldown/binding-android-arm64 | 1.5.1 | MIT | development |
| @rolldown/binding-darwin-arm64 | 1.5.1 | MIT | development |
| @rolldown/binding-darwin-x64 | 1.5.1 | MIT | development |
| @rolldown/binding-freebsd-x64 | 1.5.1 | MIT | development |
| @rolldown/binding-linux-arm-gnueabihf | 1.5.1 | MIT | development |
| @rolldown/binding-linux-arm64-gnu | 1.5.1 | MIT | development |
| @rolldown/binding-linux-arm64-musl | 1.5.1 | MIT | development |
| @rolldown/binding-linux-ppc64-gnu | 1.5.1 | MIT | development |
| @rolldown/binding-linux-s390x-gnu | 1.5.1 | MIT | development |
| @rolldown/binding-linux-x64-gnu | 1.5.1 | MIT | development |
| @rolldown/binding-linux-x64-musl | 1.5.1 | MIT | development |
| @rolldown/binding-openharmony-arm64 | 1.5.1 | MIT | development |
| @rolldown/binding-wasm32-wasi | 1.5.1 | MIT | development |
| @rolldown/binding-win32-arm64-msvc | 1.5.1 | MIT | development |
| @rolldown/binding-win32-x64-msvc | 1.5.1 | MIT | development |
| @rolldown/pluginutils | 1.0.0-rc.3 | MIT | development |
| @standard-schema/spec | 1.1.0 | MIT | production |
| @swc/helpers | 0.5.24 | Apache-2.0 | production |
| @tailwindcss/node | 4.3.3 | MIT | development |
| @tailwindcss/oxide | 4.3.3 | MIT | development |
| @tailwindcss/oxide-android-arm64 | 4.3.3 | MIT | development |
| @tailwindcss/oxide-darwin-arm64 | 4.3.3 | MIT | development |
| @tailwindcss/oxide-darwin-x64 | 4.3.3 | MIT | development |
| @tailwindcss/oxide-freebsd-x64 | 4.3.3 | MIT | development |
| @tailwindcss/oxide-linux-arm-gnueabihf | 4.3.3 | MIT | development |
| @tailwindcss/oxide-linux-arm64-gnu | 4.3.3 | MIT | development |
| @tailwindcss/oxide-linux-arm64-musl | 4.3.3 | MIT | development |
| @tailwindcss/oxide-linux-x64-gnu | 4.3.3 | MIT | development |
| @tailwindcss/oxide-linux-x64-musl | 4.3.3 | MIT | development |
| @tailwindcss/oxide-wasm32-wasi | 4.3.3 | MIT | development |
| @tailwindcss/oxide-win32-arm64-msvc | 4.3.3 | MIT | development |
| @tailwindcss/oxide-win32-x64-msvc | 4.3.3 | MIT | development |
| @tailwindcss/postcss | 4.3.3 | MIT | development |
| @tauri-apps/cli | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-darwin-arm64 | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-darwin-x64 | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-linux-arm-gnueabihf | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-linux-arm64-gnu | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-linux-arm64-musl | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-linux-riscv64-gnu | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-linux-x64-gnu | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-linux-x64-musl | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-win32-arm64-msvc | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-win32-ia32-msvc | 2.11.4 | Apache-2.0 OR MIT | development |
| @tauri-apps/cli-win32-x64-msvc | 2.11.4 | Apache-2.0 OR MIT | development |
| @types/babel__core | 7.20.5 | MIT | development |
| @types/babel__generator | 7.27.0 | MIT | development |
| @types/babel__template | 7.4.4 | MIT | development |
| @types/babel__traverse | 7.28.0 | MIT | development |
| @types/chai | 5.2.3 | MIT | development |
| @types/deep-eql | 4.0.2 | MIT | development |
| @types/estree | 1.0.9 | MIT | development |
| @types/json-schema | 7.0.15 | MIT | development |
| @types/node | 22.20.1 | MIT | development |
| @types/pdfkit | 0.17.6 | MIT | development |
| @types/react | 19.2.18 | MIT | development |
| @types/react-dom | 19.2.4 | MIT | development |
| @typescript-eslint/eslint-plugin | 8.77.0 | MIT | development |
| @typescript-eslint/eslint-plugin/node_modules/ignore | 7.0.18 | MIT | development |
| @typescript-eslint/parser | 8.77.0 | MIT | development |
| @typescript-eslint/project-service | 8.77.0 | MIT | development |
| @typescript-eslint/scope-manager | 8.77.0 | MIT | development |
| @typescript-eslint/tsconfig-utils | 8.77.0 | MIT | development |
| @typescript-eslint/type-utils | 8.77.0 | MIT | development |
| @typescript-eslint/types | 8.77.0 | MIT | development |
| @typescript-eslint/typescript-estree | 8.77.0 | MIT | development |
| @typescript-eslint/typescript-estree/node_modules/balanced-match | 4.0.4 | MIT | development |
| @typescript-eslint/typescript-estree/node_modules/brace-expansion | 5.1.6 | MIT | development |
| @typescript-eslint/typescript-estree/node_modules/minimatch | 11.0.21 | BlueOak-1.0.0 | development |
| @typescript-eslint/typescript-estree/node_modules/semver | 7.8.6 | ISC | development |
| @typescript-eslint/utils | 8.77.0 | MIT | development |
| @typescript-eslint/visitor-keys | 8.77.0 | MIT | development |
| @typescript-eslint/visitor-keys/node_modules/eslint-visitor-keys | 5.0.1 | Apache-2.0 | development |
| @vitejs/plugin-react | 5.2.0 | MIT | development |
| @vitest/expect | 4.1.12 | MIT | development |
| @vitest/mocker | 4.1.12 | MIT | development |
| @vitest/pretty-format | 4.1.12 | MIT | development |
| @vitest/runner | 4.1.12 | MIT | development |
| @vitest/snapshot | 4.1.12 | MIT | development |
| @vitest/spy | 4.1.12 | MIT | development |
| @vitest/utils | 4.1.12 | MIT | development |
| acorn | 8.18.0 | MIT | development |
| acorn-jsx | 5.3.2 | MIT | development |
| ajv | 6.15.0 | MIT | development |
| ansi-styles | 4.3.0 | MIT | development |
| archiver | 5.3.2 | MIT | production |
| archiver-utils | 2.1.0 | MIT | production |
| archiver-utils/node_modules/readable-stream | 2.3.8 | MIT | production |
| archiver-utils/node_modules/safe-buffer | 5.1.2 | MIT | production |
| archiver-utils/node_modules/string_decoder | 1.1.1 | MIT | production |
| argparse | 2.0.1 | Python-2.0 | development |
| assertion-error | 2.0.1 | MIT | development |
| async | 3.2.6 | MIT | production |
| balanced-match | 1.0.2 | MIT | production |
| base64-js | 1.5.1 | MIT | production |
| baseline-browser-mapping | 2.11.12 | Apache-2.0 | production |
| bl | 4.1.0 | MIT | production |
| bluebird | 3.7.2 | MIT | production |
| brace-expansion | 1.1.22 | MIT | production |
| brotli | 1.3.3 | MIT | production |
| browserify-zlib | 0.2.0 | MIT | production |
| browserslist | 4.28.7 | MIT | development |
| buffer | 5.7.1 | MIT | production |
| buffer-crc32 | 0.2.13 | MIT | production |
| c12 | 3.1.0 | MIT | production |
| callsites | 3.1.0 | MIT | development |
| caniuse-lite | 1.0.30001806 | CC-BY-4.0 | production |
| chai | 6.3.0 | MIT | development |
| chalk | 4.1.2 | MIT | development |
| chokidar | 4.0.3 | MIT | production |
| citty | 0.1.6 | MIT | production |
| client-only | 0.0.1 | MIT | production |
| clone | 2.1.2 | MIT | production |
| clsx | 2.1.1 | MIT | production |
| color-convert | 2.0.1 | MIT | development |
| color-name | 1.1.4 | MIT | development |
| compress-commons | 4.1.2 | MIT | production |
| concat-map | 0.0.1 | MIT | production |
| confbox | 0.2.4 | MIT | production |
| consola | 3.4.2 | MIT | production |
| convert-source-map | 2.0.0 | MIT | development |
| core-util-is | 1.0.3 | MIT | production |
| crc-32 | 1.2.2 | Apache-2.0 | production |
| crc32-stream | 4.0.3 | MIT | production |
| cross-spawn | 7.1.2 | MIT | development |
| csstype | 3.2.3 | MIT | development |
| date-fns | 4.4.0 | MIT | production |
| dayjs | 1.11.21 | MIT | production |
| debug | 4.4.3 | MIT | development |
| deep-is | 0.1.4 | MIT | development |
| deepmerge-ts | 7.1.5 | BSD-3-Clause | production |
| defu | 6.1.7 | MIT | production |
| destr | 2.0.5 | MIT | production |
| detect-libc | 2.1.2 | Apache-2.0 | production |
| dfa | 1.2.0 | MIT | production |
| dotenv | 16.6.1 | BSD-2-Clause | production |
| duplexer2 | 0.1.4 | BSD-3-Clause | production |
| duplexer2/node_modules/readable-stream | 2.3.8 | MIT | production |
| duplexer2/node_modules/safe-buffer | 5.1.2 | MIT | production |
| duplexer2/node_modules/string_decoder | 1.1.1 | MIT | production |
| effect | 3.21.0 | MIT | production |
| electron-to-chromium | 1.5.400 | ISC | development |
| empathic | 2.0.0 | MIT | production |
| end-of-stream | 1.4.5 | MIT | production |
| enhanced-resolve | 5.24.5 | MIT | development |
| es-module-lexer | 2.3.1 | MIT | development |
| esbuild | 0.28.1 | MIT | development |
| escalade | 3.2.0 | MIT | development |
| escape-string-regexp | 4.0.0 | MIT | development |
| eslint | 9.39.5 | MIT | development |
| eslint-scope | 8.4.0 | BSD-2-Clause | development |
| eslint-visitor-keys | 4.2.1 | Apache-2.0 | development |
| espree | 10.4.0 | BSD-2-Clause | development |
| esquery | 1.7.0 | BSD-3-Clause | development |
| esrecurse | 4.3.0 | BSD-2-Clause | development |
| estraverse | 5.3.0 | BSD-2-Clause | development |
| estree-walker | 3.0.3 | MIT | development |
| esutils | 2.0.3 | BSD-2-Clause | development |
| exceljs | 4.4.0 | MIT | production |
| expect-type | 1.4.0 | Apache-2.0 | development |
| exsolve | 1.1.1 | MIT | production |
| fast-check | 3.23.2 | MIT | production |
| fast-csv | 4.3.6 | MIT | production |
| fast-deep-equal | 3.1.3 | MIT | production |
| fast-json-stable-stringify | 2.1.0 | MIT | development |
| fast-levenshtein | 2.0.6 | MIT | development |
| fdir | 6.5.0 | MIT | development |
| file-entry-cache | 8.0.0 | MIT | development |
| find-up | 5.0.0 | MIT | development |
| flat-cache | 4.0.1 | MIT | development |
| flatted | 3.4.4 | ISC | development |
| fontkit | 2.0.4 | MIT | production |
| fs-constants | 1.0.0 | MIT | production |
| fs-extra | 11.3.1 | MIT | production |
| fs.realpath | 1.0.0 | ISC | production |
| fsevents | 2.3.2 | MIT | optional |
| gensync | 1.0.0-beta.2 | MIT | development |
| giget | 2.0.0 | MIT | production |
| glob | 7.2.3 | ISC | production |
| glob-parent | 6.0.2 | ISC | development |
| globals | 14.0.0 | MIT | development |
| graceful-fs | 4.2.11 | ISC | production |
| has-flag | 4.0.0 | MIT | development |
| ieee754 | 1.2.1 | BSD-3-Clause | production |
| ignore | 5.3.2 | MIT | development |
| immediate | 3.0.6 | MIT | production |
| import-fresh | 3.3.1 | MIT | development |
| imurmurhash | 0.1.4 | MIT | development |
| inflight | 1.0.6 | ISC | production |
| inherits | 2.0.4 | ISC | production |
| is-extglob | 2.1.1 | MIT | development |
| is-glob | 4.0.3 | MIT | development |
| isarray | 1.0.0 | MIT | production |
| isexe | 2.0.0 | ISC | development |
| jiti | 2.7.0 | MIT | production |
| js-md5 | 0.8.3 | MIT | production |
| js-tokens | 4.0.0 | MIT | development |
| js-yaml | 4.3.3 | MIT | development |
| jsesc | 3.1.0 | MIT | development |
| json-buffer | 3.0.1 | MIT | development |
| json-schema-traverse | 0.4.1 | MIT | development |
| json-stable-stringify-without-jsonify | 1.0.1 | MIT | development |
| json5 | 2.2.3 | MIT | development |
| jsonfile | 6.2.1 | MIT | production |
| jszip | 3.10.1 | (MIT OR GPL-3.0-or-later) | production |
| jszip/node_modules/readable-stream | 2.3.8 | MIT | production |
| jszip/node_modules/safe-buffer | 5.1.2 | MIT | production |
| jszip/node_modules/string_decoder | 1.1.1 | MIT | production |
| keyv | 4.5.4 | MIT | development |
| lazystream | 1.0.1 | MIT | production |
| lazystream/node_modules/readable-stream | 2.3.8 | MIT | production |
| lazystream/node_modules/safe-buffer | 5.1.2 | MIT | production |
| lazystream/node_modules/string_decoder | 1.1.1 | MIT | production |
| levn | 0.4.1 | MIT | development |
| lie | 3.3.0 | MIT | production |
| lightningcss | 1.32.0 | MPL-2.0 | development |
| lightningcss-android-arm64 | 1.32.0 | MPL-2.0 | development |
| lightningcss-darwin-arm64 | 1.32.0 | MPL-2.0 | development |
| lightningcss-darwin-x64 | 1.32.0 | MPL-2.0 | development |
| lightningcss-freebsd-x64 | 1.32.0 | MPL-2.0 | development |
| lightningcss-linux-arm-gnueabihf | 1.32.0 | MPL-2.0 | development |
| lightningcss-linux-arm64-gnu | 1.32.0 | MPL-2.0 | development |
| lightningcss-linux-arm64-musl | 1.32.0 | MPL-2.0 | development |
| lightningcss-linux-x64-gnu | 1.32.0 | MPL-2.0 | development |
| lightningcss-linux-x64-musl | 1.32.0 | MPL-2.0 | development |
| lightningcss-win32-arm64-msvc | 1.32.0 | MPL-2.0 | development |
| lightningcss-win32-x64-msvc | 1.32.0 | MPL-2.0 | development |
| linebreak | 1.1.0 | MIT | production |
| linebreak/node_modules/base64-js | 0.0.8 | MIT | production |
| locate-path | 6.0.0 | MIT | development |
| lodash.defaults | 4.2.0 | MIT | production |
| lodash.difference | 4.5.0 | MIT | production |
| lodash.escaperegexp | 4.1.2 | MIT | production |
| lodash.flatten | 4.4.0 | MIT | production |
| lodash.groupby | 4.6.0 | MIT | production |
| lodash.isboolean | 3.0.3 | MIT | production |
| lodash.isequal | 4.5.0 | MIT | production |
| lodash.isfunction | 3.0.9 | MIT | production |
| lodash.isnil | 4.0.0 | MIT | production |
| lodash.isplainobject | 4.0.6 | MIT | production |
| lodash.isundefined | 3.0.1 | MIT | production |
| lodash.merge | 4.6.2 | MIT | development |
| lodash.union | 4.6.0 | MIT | production |
| lodash.uniq | 4.5.0 | MIT | production |
| lru-cache | 5.1.1 | ISC | development |
| lucide-react | 0.552.0 | ISC | production |
| magic-string | 0.30.21 | MIT | development |
| minimatch | 3.1.5 | ISC | production |
| ms | 2.1.3 | MIT | development |
| nanoid | 3.3.18 | MIT | production |
| napi-windows-process-start-time | 0.1.0 | MIT | development |
| natural-compare | 1.4.0 | MIT | development |
| next | 16.5.3 | MIT | production |
| next/node_modules/postcss | 8.5.23 | MIT | production |
| node-fetch-native | 1.6.7 | MIT | production |
| node-int64 | 0.4.0 | MIT | production |
| node-releases | 2.0.52 | MIT | development |
| nodemailer | 10.6.11 | MIT-0 | production |
| normalize-path | 3.0.0 | MIT | production |
| nypm | 0.6.9 | MIT | production |
| nypm/node_modules/citty | 0.2.2 | MIT | production |
| obug | 2.1.4 | MIT | development |
| ohash | 2.0.11 | MIT | production |
| once | 1.4.0 | ISC | production |
| optionator | 0.9.4 | MIT | development |
| p-limit | 3.1.0 | MIT | development |
| p-locate | 5.0.0 | MIT | development |
| pako | 1.0.11 | (MIT AND Zlib) | production |
| parent-module | 1.0.1 | MIT | development |
| path-exists | 4.0.0 | MIT | development |
| path-is-absolute | 1.0.1 | MIT | production |
| path-key | 3.1.1 | MIT | development |
| pathe | 2.0.3 | MIT | production |
| pdfkit | 0.19.1 | MIT | production |
| perfect-debounce | 1.0.0 | MIT | production |
| picocolors | 1.1.1 | ISC | production |
| picomatch | 4.0.7 | MIT | development |
| pkg-types | 2.3.1 | MIT | production |
| playwright | 1.62.1 | Apache-2.0 | production |
| playwright-core | 1.62.1 | Apache-2.0 | production |
| png-js | 1.1.0 | MIT (installed LICENSE file; package.json has no licence field) | production |
| postcss | 8.5.35 | MIT | development |
| prelude-ls | 1.2.1 | MIT | development |
| prisma | 6.19.3 | Apache-2.0 | production |
| process-nextick-args | 2.0.1 | MIT | production |
| punycode | 2.3.1 | MIT | development |
| pure-rand | 6.1.0 | MIT | production |
| rc9 | 2.1.2 | MIT | production |
| react | 19.2.8 | MIT | production |
| react-dom | 19.2.8 | MIT | production |
| react-refresh | 0.18.0 | MIT | development |
| readable-stream | 3.6.2 | MIT | production |
| readdir-glob | 1.1.3 | Apache-2.0 | production |
| readdir-glob/node_modules/brace-expansion | 2.1.8 | MIT | production |
| readdir-glob/node_modules/minimatch | 5.1.9 | ISC | production |
| readdirp | 4.1.2 | MIT | production |
| resolve-from | 4.0.0 | MIT | development |
| restructure | 3.0.2 | MIT | production |
| rolldown | 1.5.1 | MIT | development |
| rolldown/node_modules/@rolldown/pluginutils | 1.1.2 | MIT | development |
| safe-buffer | 5.2.1 | MIT | production |
| saxes | 5.0.1 | ISC | production |
| scheduler | 0.27.0 | MIT | production |
| semver | 6.3.2 | ISC | development |
| setimmediate | 1.0.5 | MIT | production |
| sharp | 0.35.6 | Apache-2.0 | optional |
| sharp/node_modules/semver | 7.8.6 | ISC | optional |
| shebang-command | 2.0.0 | MIT | development |
| shebang-regex | 3.0.0 | MIT | development |
| siginfo | 2.0.0 | ISC | development |
| source-map-js | 1.3.0 | BSD-3-Clause | production |
| stackback | 0.0.2 | MIT | development |
| std-env | 4.2.0 | MIT | development |
| string_decoder | 1.3.0 | MIT | production |
| strip-json-comments | 3.1.1 | MIT | development |
| styled-jsx | 5.1.6 | MIT | production |
| supports-color | 7.2.0 | MIT | development |
| tailwind-merge | 3.6.0 | MIT | production |
| tailwindcss | 4.3.3 | MIT | development |
| tapable | 2.3.3 | MIT | development |
| tar-stream | 2.2.0 | MIT | production |
| tiny-inflate | 1.0.3 | MIT | production |
| tinybench | 2.9.0 | MIT | development |
| tinyexec | 1.3.0 | MIT | production |
| tinyglobby | 0.2.17 | MIT | development |
| tinyrainbow | 3.2.1 | MIT | development |
| tmp | 0.2.7 | MIT | production |
| ts-api-utils | 2.5.0 | MIT | development |
| tslib | 2.8.1 | 0BSD | optional |
| tsx | 4.23.5 | MIT | development |
| tsx/node_modules/fsevents | 2.3.3 | MIT | development |
| type-check | 0.4.0 | MIT | development |
| typescript | 5.9.3 | Apache-2.0 | production |
| typescript-eslint | 8.77.0 | MIT | development |
| undici-types | 6.21.0 | MIT | development |
| unicode-properties | 1.4.1 | MIT | production |
| unicode-trie | 2.0.0 | MIT | production |
| unicode-trie/node_modules/pako | 0.2.9 | MIT | production |
| universalify | 2.0.1 | MIT | production |
| unzipper | 0.12.5 | MIT | production |
| update-browserslist-db | 1.2.3 | MIT | development |
| uri-js | 4.4.1 | BSD-2-Clause | development |
| util-deprecate | 1.0.2 | MIT | production |
| uuid | 8.3.2 | MIT | production |
| vite | 8.4.5 | MIT | development |
| vite/node_modules/fsevents | 2.3.3 | MIT | development |
| vite/node_modules/lightningcss | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-android-arm64 | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-darwin-arm64 | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-darwin-x64 | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-freebsd-x64 | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-linux-arm-gnueabihf | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-linux-arm64-gnu | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-linux-arm64-musl | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-linux-x64-gnu | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-linux-x64-musl | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-win32-arm64-msvc | 1.33.0 | MPL-2.0 | development |
| vite/node_modules/lightningcss-win32-x64-msvc | 1.33.0 | MPL-2.0 | development |
| vitest | 4.1.12 | MIT | development |
| which | 2.0.2 | ISC | development |
| why-is-node-running | 2.3.0 | MIT | development |
| word-wrap | 1.2.5 | MIT | development |
| wrappy | 1.0.2 | ISC | production |
| xmlchars | 2.2.0 | MIT | production |
| yallist | 3.1.1 | ISC | development |
| yocto-queue | 0.1.0 | MIT | development |
| zip-stream | 4.1.1 | MIT | production |
| zip-stream/node_modules/archiver-utils | 3.0.4 | MIT | production |
| zod | 4.6.7 | MIT | production |

## 6. Copyright notices extracted from installed licence files

- @alloc/quick-lru@5.2.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- @babel/code-frame@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/compat-data@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/core@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/generator@7.29.8: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/helper-compilation-targets@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/helper-globals@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/helper-module-imports@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/helper-module-transforms@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/helper-plugin-utils@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/helper-string-parser@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/helper-validator-identifier@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/helper-validator-option@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/helpers@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors | Copyright (c) 2014-present, Facebook, Inc. (ONLY ./src/helpers/regenerator* files)
- @babel/parser@7.29.8: Copyright (C) 2012-2014 by various contributors (see AUTHORS)
- @babel/plugin-transform-react-jsx-self@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/plugin-transform-react-jsx-source@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/template@7.29.7: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/traverse@7.29.8: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @babel/types@7.29.8: Copyright (c) 2014-present Sebastian McKenzie and other contributors
- @eslint-community/eslint-utils@4.10.1: Copyright (c) 2018 Toru Nagashima
- @eslint-community/eslint-utils/node_modules/eslint-visitor-keys@3.4.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright contributors
- @eslint-community/regexpp@4.12.2: Copyright (c) 2018 Toru Nagashima
- @eslint/config-array@0.21.2: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @eslint/config-helpers@0.4.2: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @eslint/core@0.17.0: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @eslint/eslintrc@3.3.6: Copyright OpenJS Foundation and other contributors, <www.openjsf.org>
- @eslint/js@9.39.5: Copyright OpenJS Foundation and other contributors, <www.openjsf.org>
- @eslint/object-schema@2.1.7: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @eslint/plugin-kit@0.4.1: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @fast-csv/format@4.3.5: Copyright (c) 2011-2019 C2FO
- @fast-csv/format/node_modules/@types/node@14.18.63: Copyright (c) Microsoft Corporation.
- @fast-csv/parse@4.3.6: Copyright (c) 2011-2019 C2FO
- @fast-csv/parse/node_modules/@types/node@14.18.63: Copyright (c) Microsoft Corporation.
- @humanfs/core@0.19.2: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @humanfs/node@0.16.8: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @humanwhocodes/module-importer@1.0.1: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @humanwhocodes/retry@0.4.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @img/colour@1.1.0: Copyright (c) 2012 Heather Arthur | Copyright (c) 2011-2016 Heather Arthur <fayearthur@gmail.com>. | Copyright (c) 2016-2021 Josh Junon <josh@junon.me>. | Copyright (c) 2011 Heather Arthur <fayearthur@gmail.com> | Copyright (c) 2015 Dmitry Ivanov
- @img/sharp-win32-x64@0.35.6: Copyright [yyyy] [name of copyright owner]
- @isaacs/nonrecursive-glob-match@1.1.9: copyright in it.
- @jridgewell/gen-mapping@0.3.13: Copyright 2024 Justin Ridgewell <justin@ridgewell.name>
- @jridgewell/remapping@2.3.5: Copyright 2024 Justin Ridgewell <justin@ridgewell.name>
- @jridgewell/resolve-uri@3.1.2: Copyright 2019 Justin Ridgewell <jridgewell@google.com>
- @jridgewell/sourcemap-codec@1.5.5: Copyright 2024 Justin Ridgewell <justin@ridgewell.name>
- @jridgewell/trace-mapping@0.3.31: Copyright 2024 Justin Ridgewell <justin@ridgewell.name>
- @next/env@16.5.3: Copyright (c) 2025 Vercel, Inc.
- @next/safe-image-optimization@0.0.5: Copyright (c) 2026 Vercel, Inc.
- @next/safe-image-optimization-win32-x64-msvc@0.0.5: Copyright (c) 2026 Vercel, Inc.
- @next/swc-win32-x64-msvc@16.5.3: Copyright (c) 2025 Vercel, Inc.
- @noble/ciphers@1.3.0: Copyright (c) 2022 Paul Miller (https://paulmillr.com) | Copyright (c) 2016 Thomas Pornin <pornin@bolet.org>
- @noble/hashes@1.8.0: Copyright (c) 2022 Paul Miller (https://paulmillr.com)
- @oxc-project/types@0.163.0: Copyright (c) 2024-present VoidZero Inc. & Contributors | Copyright (c) 2023 Boshen
- @playwright/test@1.62.1: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of,
- @prisma/client@6.19.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @prisma/config@6.19.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @prisma/debug@6.19.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @prisma/engines@6.19.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @prisma/engines-version@7.1.1-3.c2990dca591cba766e3b7ef5d9e8a84796e47ab7: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @prisma/fetch-engine@6.19.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @prisma/get-platform@6.19.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- @rolldown/pluginutils@1.0.0-rc.3: Copyright (c) 2024-present VoidZero Inc. & Contributors
- @standard-schema/spec@1.1.0: Copyright (c) 2024 Colin McDonnell
- @swc/helpers@0.5.24: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright 2024 SWC contributors.
- @tailwindcss/node@4.3.3: Copyright (c) Tailwind Labs, Inc.
- @tailwindcss/oxide@4.3.3: Copyright (c) Tailwind Labs, Inc.
- @tailwindcss/oxide-win32-x64-msvc@4.3.3: Copyright (c) Tailwind Labs, Inc.
- @tailwindcss/postcss@4.3.3: Copyright (c) Tailwind Labs, Inc.
- @types/babel__core@7.20.5: Copyright (c) Microsoft Corporation.
- @types/babel__generator@7.27.0: Copyright (c) Microsoft Corporation.
- @types/babel__template@7.4.4: Copyright (c) Microsoft Corporation.
- @types/babel__traverse@7.28.0: Copyright (c) Microsoft Corporation.
- @types/chai@5.2.3: Copyright (c) Microsoft Corporation.
- @types/deep-eql@4.0.2: Copyright (c) Microsoft Corporation.
- @types/estree@1.0.9: Copyright (c) Microsoft Corporation.
- @types/json-schema@7.0.15: Copyright (c) Microsoft Corporation.
- @types/node@22.20.1: Copyright (c) Microsoft Corporation.
- @types/pdfkit@0.17.6: Copyright (c) Microsoft Corporation.
- @types/react@19.2.18: Copyright (c) Microsoft Corporation.
- @types/react-dom@19.2.4: Copyright (c) Microsoft Corporation.
- @typescript-eslint/eslint-plugin@8.77.0: Copyright (c) 2019 typescript-eslint and other contributors
- @typescript-eslint/parser@8.77.0: Copyright (c) 2019 typescript-eslint and other contributors
- @typescript-eslint/project-service@8.77.0: Copyright (c) 2025 typescript-eslint and other contributors
- @typescript-eslint/scope-manager@8.77.0: Copyright (c) 2019 typescript-eslint and other contributors
- @typescript-eslint/tsconfig-utils@8.77.0: Copyright (c) 2025 typescript-eslint and other contributors
- @typescript-eslint/type-utils@8.77.0: Copyright (c) 2021 typescript-eslint and other contributors
- @typescript-eslint/types@8.77.0: Copyright (c) 2019 typescript-eslint and other contributors
- @typescript-eslint/typescript-estree@8.77.0: Copyright (c) 2019 typescript-eslint and other contributors
- @typescript-eslint/typescript-estree/node_modules/brace-expansion@5.1.6: Copyright Julian Gruber <julian@juliangruber.com>
- @typescript-eslint/typescript-estree/node_modules/minimatch@11.0.21: copyright in it.
- @typescript-eslint/typescript-estree/node_modules/semver@7.8.6: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- @typescript-eslint/utils@8.77.0: Copyright (c) 2019 typescript-eslint and other contributors
- @typescript-eslint/visitor-keys@8.77.0: Copyright (c) 2019 typescript-eslint and other contributors
- @typescript-eslint/visitor-keys/node_modules/eslint-visitor-keys@5.0.1: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright contributors
- @vitejs/plugin-react@5.2.0: Copyright (c) 2019-present, Yuxi (Evan) You and Vite contributors
- @vitest/expect@4.1.12: Copyright (c) 2021-Present VoidZero Inc. and Vitest contributors
- @vitest/mocker@4.1.12: Copyright (c) 2021-Present VoidZero Inc. and Vitest contributors
- @vitest/pretty-format@4.1.12: Copyright (c) 2021-Present VoidZero Inc. and Vitest contributors
- @vitest/runner@4.1.12: Copyright (c) 2021-Present VoidZero Inc. and Vitest contributors
- @vitest/snapshot@4.1.12: Copyright (c) 2021-Present VoidZero Inc. and Vitest contributors
- @vitest/spy@4.1.12: Copyright (c) 2021-Present VoidZero Inc. and Vitest contributors
- @vitest/utils@4.1.12: Copyright (c) 2021-Present VoidZero Inc. and Vitest contributors
- acorn@8.18.0: Copyright (C) 2012-2022 by various contributors (see AUTHORS)
- acorn-jsx@5.3.2: Copyright (C) 2012-2017 by Ingvar Stepanyan
- ajv@6.15.0: Copyright (c) 2015-2017 Evgeny Poberezkin
- ansi-styles@4.3.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- archiver@5.3.2: Copyright (c) 2012-2014 Chris Talkington, contributors.
- archiver-utils@2.1.0: Copyright (c) 2015 Chris Talkington.
- archiver-utils/node_modules/readable-stream@2.3.8: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- archiver-utils/node_modules/safe-buffer@5.1.2: Copyright (c) Feross Aboukhadijeh
- archiver-utils/node_modules/string_decoder@1.1.1: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- argparse@2.0.1: Copyright (c) 1991 - 1995, Stichting Mathematisch Centrum Amsterdam,
- assertion-error@2.0.1: Copyright (c) 2013 Jake Luer jake@qualiancy.com (http://qualiancy.com)
- async@3.2.6: Copyright (c) 2010-2018 Caolan McMahon
- balanced-match@1.0.2: Copyright (c) 2013 Julian Gruber &lt;julian@juliangruber.com&gt;
- base64-js@1.5.1: Copyright (c) 2014 Jameson Little
- baseline-browser-mapping@2.11.12: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- bl@4.1.0: Copyright (c) 2013-2019 bl contributors
- bluebird@3.7.2: Copyright (c) 2013-2018 Petka Antonov
- brace-expansion@1.1.22: Copyright (c) 2013 Julian Gruber <julian@juliangruber.com>
- browserify-zlib@0.2.0: Copyright (c) 2014-2015 Devon Govett <devongovett@gmail.com> | Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- browserslist@4.28.7: Copyright 2014 Andrey Sitnik <andrey@sitnik.es> and other contributors | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- buffer@5.7.1: Copyright (c) Feross Aboukhadijeh, and other contributors.
- buffer-crc32@0.2.13: Copyright (c) 2013 Brian J. Brennan
- c12@3.1.0: Copyright (c) Pooya Parsa <pooya@pi0.io>
- callsites@3.1.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- caniuse-lite@1.0.30001806: copyright and certain other rights. Our licenses are | copyright--then that use is not regulated by the license. Our
- chai@6.3.0: Copyright (c) 2017 Chai.js Assertion Library
- chalk@4.1.2: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- chokidar@4.0.3: Copyright (c) 2012 Paul Miller (https://paulmillr.com), Elan Shanker
- citty@0.1.6: Copyright (c) Pooya Parsa <pooya@pi0.io> | Copyright (c) Luke Edwards luke.edwards05@gmail.com (lukeed.com)
- clone@2.1.2: Copyright © 2011-2015 Paul Vorbach <paul@vorba.ch> | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- clsx@2.1.1: Copyright (c) Luke Edwards <luke.edwards05@gmail.com> (lukeed.com)
- color-convert@2.0.1: Copyright (c) 2011-2016 Heather Arthur <fayearthur@gmail.com>
- color-name@1.1.4: Copyright (c) 2015 Dmitry Ivanov
- compress-commons@4.1.2: Copyright (c) 2014 Chris Talkington, contributors.
- concat-map@0.0.1: COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- confbox@0.2.4: Copyright (c) Pooya Parsa <pooya@pi0.io> | copyright notices for these dependencies are available in
- consola@3.4.2: Copyright (c) Pooya Parsa <pooya@pi0.io> | Copyright (c) Nate Moore | Copyright © Jorge Bucaran <https://jorgebucaran.com>
- convert-source-map@2.0.0: Copyright 2013 Thorsten Lorenz.
- core-util-is@1.0.3: Copyright Node.js contributors. All rights reserved.
- crc-32@1.2.2: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright (C) 2014-present   SheetJS LLC
- crc32-stream@4.0.3: Copyright (c) 2014 Chris Talkington, contributors.
- cross-spawn@7.1.2: Copyright (c) 2018 Made With MOXY Lda <hello@moxy.studio>
- csstype@3.2.3: Copyright (c) 2017-2018 Fredrik Nicol
- date-fns@4.4.0: Copyright (c) 2021 Sasha Koss and Lesha Koss https://kossnocorp.mit-license.org
- dayjs@1.11.21: Copyright (c) 2018-present, iamkun
- debug@4.4.3: Copyright (c) 2014-2017 TJ Holowaychuk <tj@vision-media.ca> | Copyright (c) 2018-2021 Josh Junon
- deep-is@0.1.4: Copyright (c) 2012, 2013 Thorsten Lorenz <thlorenz@gmx.de> | Copyright (c) 2012 James Halliday <mail@substack.net> | Copyright (c) 2009 Thomas Robinson <280north.com> | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- deepmerge-ts@7.1.5: Copyright (c) 2021, Rebecca Stevens
- defu@6.1.7: Copyright (c) Pooya Parsa <pooya@pi0.io>
- destr@2.0.5: Copyright (c) Pooya Parsa <pooya@pi0.io>
- detect-libc@2.1.2: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright {yyyy} {name of copyright owner}
- dotenv@16.6.1: Copyright (c) 2015, Scott Motte
- duplexer2@0.1.4: Copyright (c) 2013, Deoxxa Development
- duplexer2/node_modules/readable-stream@2.3.8: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- duplexer2/node_modules/safe-buffer@5.1.2: Copyright (c) Feross Aboukhadijeh
- duplexer2/node_modules/string_decoder@1.1.1: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- effect@3.21.0: Copyright (c) 2023 Effectful Technologies Inc
- electron-to-chromium@1.5.400: Copyright 2018 Kilian Valkhof
- empathic@2.0.0: Copyright (c) Luke Edwards <luke.edwards05@gmail.com> (lukeed.com)
- end-of-stream@1.4.5: Copyright (c) 2014 Mathias Buus
- enhanced-resolve@5.24.5: Copyright JS Foundation and other contributors
- es-module-lexer@2.3.1: Copyright (C) 2018-2022 Guy Bedford
- esbuild@0.28.1: Copyright (c) 2020 Evan Wallace
- escalade@3.2.0: Copyright (c) Luke Edwards <luke.edwards05@gmail.com> (lukeed.com)
- escape-string-regexp@4.0.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- eslint@9.39.5: Copyright OpenJS Foundation and other contributors, <www.openjsf.org>
- eslint-scope@8.4.0: Copyright JS Foundation and other contributors, https://js.foundation | Copyright (C) 2012-2013 Yusuke Suzuki (twitter: @Constellation) and other contributors.
- eslint-visitor-keys@4.2.1: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright contributors
- espree@10.4.0: Copyright (c) Open JS Foundation
- esquery@1.7.0: Copyright (c) 2013, Joel Feenstra
- estree-walker@3.0.3: Copyright (c) 2015-20 [these people](https://github.com/Rich-Harris/estree-walker/graphs/contributors)
- exceljs@4.4.0: Copyright (c) 2014-2019 Guyon Roche
- expect-type@1.4.0: Copyright 2024 Misha Kaletsky | copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of,
- exsolve@1.1.1: Copyright (c) Pooya Parsa <pooya@pi0.io> | Copyright (c) 2021 Titus Wormer <mailto:tituswormer@gmail.com> | Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- fast-check@3.23.2: Copyright (c) 2017 Nicolas DUBIEN
- fast-csv@4.3.6: Copyright (c) 2011-2019 C2FO
- fast-deep-equal@3.1.3: Copyright (c) 2017 Evgeny Poberezkin
- fast-json-stable-stringify@2.1.0: Copyright (c) 2017 Evgeny Poberezkin | Copyright (c) 2013 James Halliday | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- fast-levenshtein@2.0.6: Copyright (c) 2013 [Ramesh Nair](http://www.hiddentao.com/)
- fdir@6.5.0: Copyright 2023 Abdullah Atta
- file-entry-cache@8.0.0: Copyright (c) Roy Riojas & Jared Wray
- find-up@5.0.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- flat-cache@4.0.1: Copyright (c) Roy Riojas and Jared Wray
- flatted@3.4.4: Copyright (c) 2018-2020, Andrea Giammarchi, @WebReflection | copyright notice and this permission notice appear in all copies.
- fs-constants@1.0.0: Copyright (c) 2018 Mathias Buus
- fs-extra@11.3.1: Copyright (c) 2011-2024 JP Richardson
- fs.realpath@1.0.0: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies. | Copyright Joyent, Inc. and other Node contributors.
- gensync@1.0.0-beta.2: Copyright 2018 Logan Smyth <loganfsmyth@gmail.com>
- giget@2.0.0: Copyright (c) Pooya Parsa <pooya@pi0.io> | Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies. | Copyright (c) 2017-2023 npm, Inc., Isaac Z. Schlueter, and Contributors | copyright notice and this permission notice appear in all copies. | Copyright (c) 2017-2023 Isaac Z. Schlueter and Contributors | Copyright (c) 2017-2023 Node.js contributors. All rights reserved. | Copyright (c) 2017-2023 Joyent, Inc. and other Node contributors. All rights reserved.
- glob@7.2.3: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- glob-parent@6.0.2: Copyright (c) 2015, 2019 Elan Shanker, 2021 Blaine Bublitz <blaine.bublitz@gmail.com>, Eric Schoffstall <yo@contra.io> and other contributors | copyright notice and this permission notice appear in all copies.
- globals@14.0.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- graceful-fs@4.2.11: Copyright (c) 2011-2022 Isaac Z. Schlueter, Ben Noordhuis, and Contributors | copyright notice and this permission notice appear in all copies.
- has-flag@4.0.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- ieee754@1.2.1: Copyright 2008 Fair Oaks Labs, Inc.
- immediate@3.0.6: Copyright (c) 2012 Barnesandnoble.com, llc, Donavon West, Domenic Denicola, Brian Cavalier
- import-fresh@3.3.1: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- inflight@1.0.6: Copyright (c) Isaac Z. Schlueter | copyright notice and this permission notice appear in all copies.
- inherits@2.0.4: Copyright (c) Isaac Z. Schlueter | copyright notice and this permission notice appear in all copies.
- is-extglob@2.1.1: Copyright (c) 2014-2016, Jon Schlinkert
- is-glob@4.0.3: Copyright (c) 2014-2017, Jon Schlinkert.
- isexe@2.0.0: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- jiti@2.7.0: Copyright (c) Pooya Parsa <pooya@pi0.io>
- js-md5@0.8.3: Copyright 2014-2023 Chen, Yi-Cyuan
- js-tokens@4.0.0: Copyright (c) 2014, 2015, 2016, 2017, 2018 Simon Lydell
- js-yaml@4.3.3: Copyright (C) 2011-2015 by Vitaly Puzrin
- json-buffer@3.0.1: Copyright (c) 2013 Dominic Tarr
- json-schema-traverse@0.4.1: Copyright (c) 2017 Evgeny Poberezkin
- json-stable-stringify-without-jsonify@1.0.1: COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- json5@2.2.3: Copyright (c) 2012-2018 Aseem Kishore, and [others].
- jsonfile@6.2.1: Copyright (c) 2012-2015, JP Richardson <jprichardson@gmail.com>
- jszip@3.10.1: Copyright (c) 2009-2016 Stuart Knightley, David Duponchel, Franz Buchinger, António Afonso | Copyright (C) 2007 Free Software Foundation, Inc. <http://fsf.org/> | copyright on the Program, and are irrevocable provided the stated | copyright holder, and you cure the violation prior to 30 days after
- jszip/node_modules/readable-stream@2.3.8: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- jszip/node_modules/safe-buffer@5.1.2: Copyright (c) Feross Aboukhadijeh
- jszip/node_modules/string_decoder@1.1.1: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- lazystream@1.0.1: Copyright (c) 2013 J. Pommerening, contributors.
- lazystream/node_modules/readable-stream@2.3.8: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- lazystream/node_modules/safe-buffer@5.1.2: Copyright (c) Feross Aboukhadijeh
- lazystream/node_modules/string_decoder@1.1.1: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- levn@0.4.1: Copyright (c) George Zahariev
- linebreak@1.1.0: Copyright (c) 2014-present Devon Govett
- linebreak/node_modules/base64-js@0.0.8: Copyright (c) 2014
- locate-path@6.0.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- lodash.defaults@4.2.0: Copyright jQuery Foundation and other contributors <https://jquery.org/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.difference@4.5.0: Copyright jQuery Foundation and other contributors <https://jquery.org/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.escaperegexp@4.1.2: Copyright jQuery Foundation and other contributors <https://jquery.org/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.flatten@4.4.0: Copyright jQuery Foundation and other contributors <https://jquery.org/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.groupby@4.6.0: Copyright jQuery Foundation and other contributors <https://jquery.org/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.isboolean@3.0.3: Copyright 2012-2016 The Dojo Foundation <http://dojofoundation.org/>
- lodash.isequal@4.5.0: Copyright JS Foundation and other contributors <https://js.foundation/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.isfunction@3.0.9: Copyright JS Foundation and other contributors <https://js.foundation/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.isnil@4.0.0: Copyright 2012-2016 The Dojo Foundation <http://dojofoundation.org/>
- lodash.isplainobject@4.0.6: Copyright jQuery Foundation and other contributors <https://jquery.org/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.isundefined@3.0.1: Copyright 2012-2015 The Dojo Foundation <http://dojofoundation.org/>
- lodash.merge@4.6.2: Copyright OpenJS Foundation and other contributors <https://openjsf.org/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.union@4.6.0: Copyright jQuery Foundation and other contributors <https://jquery.org/> | Copyright and related rights for sample code are waived via CC0. Sample
- lodash.uniq@4.5.0: Copyright jQuery Foundation and other contributors <https://jquery.org/> | Copyright and related rights for sample code are waived via CC0. Sample
- lru-cache@5.1.1: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- lucide-react@0.552.0: Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2023 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2025. | copyright notice and this permission notice appear in all copies. | Copyright (c) 2013-2023 Cole Bemis
- magic-string@0.30.21: Copyright 2018 Rich Harris
- minimatch@3.1.5: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- ms@2.1.3: Copyright (c) 2020 Vercel, Inc.
- nanoid@3.3.18: Copyright 2017 Andrey Sitnik <andrey@sitnik.ru> | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- napi-windows-process-start-time@0.1.0: Copyright (c) 2026 napi-windows-process-start-time contributors
- next@16.5.3: Copyright (c) 2025 Vercel, Inc.
- next/node_modules/postcss@8.5.23: Copyright 2013 Andrey Sitnik <andrey@sitnik.es> | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- node-fetch-native@1.6.7: Copyright (c) Pooya Parsa <pooya@pi0.io> | Copyright (c) 2016 - 2020 Node Fetch Team | Copyright (c) 2017 Toru Nagashima | Copyright (c) 2013 Nathan Rajlich <nathan@tootallnate.net> | Copyright (c) Matteo Collina and Undici contributors
- node-int64@0.4.0: Copyright (c) 2014 Robert Kieffer
- node-releases@2.0.52: Copyright (c) 2017 Sergey Rubanov (https://github.com/chicoxyzzy)
- nodemailer@10.6.11: Copyright (c) 2011-2023 Andris Reinman
- normalize-path@3.0.0: Copyright (c) 2014-2018, Jon Schlinkert.
- nypm@0.6.9: Copyright (c) Pooya Parsa <pooya@pi0.io>
- nypm/node_modules/citty@0.2.2: Copyright (c) Pooya Parsa <pooya@pi0.io>
- obug@2.1.4: Copyright © 2025-PRESENT Kevin Deng (https://github.com/sxzz) | Copyright (c) 2014-2017 TJ Holowaychuk <tj@vision-media.ca> | Copyright (c) 2018-2021 Josh Junon
- ohash@2.0.11: Copyright (c) Pooya Parsa <pooya@pi0.io>
- once@1.4.0: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- optionator@0.9.4: Copyright (c) George Zahariev
- p-limit@3.1.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- p-locate@5.0.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- pako@1.0.11: Copyright (C) 2014-2017 by Vitaly Puzrin and Andrei Tuputcyn
- parent-module@1.0.1: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- path-exists@4.0.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- path-is-absolute@1.0.1: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- path-key@3.1.1: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- pathe@2.0.3: Copyright (c) Pooya Parsa <pooya@pi0.io> - Daniel Roe <daniel@roe.dev> | Copyright Joyent, Inc. and other Node contributors. | Copyright (c) 2023-present Fabio Spampinato
- pdfkit@0.19.1: Copyright (c) 2014 Devon Govett
- perfect-debounce@1.0.0: Copyright (c) Pooya Parsa <pooya@pi0.io>
- picocolors@1.1.1: Copyright (c) 2021-2024 Oleksii Raspopov, Kostiantyn Denysov, Anton Verinov | copyright notice and this permission notice appear in all copies.
- picomatch@4.0.7: Copyright (c) 2017-present, Jon Schlinkert.
- pkg-types@2.3.1: Copyright (c) Pooya Parsa <pooya@pi0.io> - Daniel Roe <daniel@roe.dev> | Copyright Joyent, Inc. and other Node contributors.
- playwright@1.62.1: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of,
- playwright-core@1.62.1: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of,
- png-js@1.1.0: Copyright (c) 2017 Devon Govett
- postcss@8.5.35: Copyright 2013 Andrey Sitnik <andrey@sitnik.es> | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- prelude-ls@1.2.1: Copyright (c) George Zahariev
- prisma@6.19.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright [yyyy] [name of copyright owner]
- pure-rand@6.1.0: Copyright (c) 2018 Nicolas DUBIEN
- rc9@2.1.2: Copyright (c) Pooya Parsa <pooya@pi0.io> | Copyright (c) 2014, Hugh Kennedy
- react@19.2.8: Copyright (c) Meta Platforms, Inc. and affiliates.
- react-dom@19.2.8: Copyright (c) Meta Platforms, Inc. and affiliates.
- react-refresh@0.18.0: Copyright (c) Meta Platforms, Inc. and affiliates.
- readable-stream@3.6.2: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- readdir-glob@1.1.3: copyright notice that is included in or attached to the work | copyright license to reproduce, prepare Derivative Works of, | Copyright 2020 Yann Armelin
- readdir-glob/node_modules/brace-expansion@2.1.8: Copyright (c) 2013 Julian Gruber <julian@juliangruber.com>
- readdir-glob/node_modules/minimatch@5.1.9: Copyright (c) 2011-2023 Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- readdirp@4.1.2: Copyright (c) 2012-2019 Thorsten Lorenz, Paul Miller (https://paulmillr.com)
- resolve-from@4.0.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- restructure@3.0.2: Copyright (c) 2015-present Devon Govett
- rolldown@1.5.1: Copyright (c) 2024-present VoidZero Inc. & Contributors
- rolldown/node_modules/@rolldown/pluginutils@1.1.2: Copyright (c) 2026-present, rolldown/plugins repository contributors
- safe-buffer@5.2.1: Copyright (c) Feross Aboukhadijeh
- scheduler@0.27.0: Copyright (c) Meta Platforms, Inc. and affiliates.
- semver@6.3.2: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- setimmediate@1.0.5: Copyright (c) 2012 Barnesandnoble.com, llc, Donavon West, and Domenic Denicola
- sharp@0.35.6: Copyright [yyyy] [name of copyright owner]
- sharp/node_modules/semver@7.8.6: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- shebang-command@2.0.0: Copyright (c) Kevin Mårtensson <kevinmartensson@gmail.com> (github.com/kevva)
- shebang-regex@3.0.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- siginfo@2.0.0: Copyright (c) 2017, Emil Bay <github@tixz.dk> | copyright notice and this permission notice appear in all copies.
- source-map-js@1.3.0: Copyright (c) 2009-2011, Mozilla Foundation and contributors
- std-env@4.2.0: Copyright (c) Pooya Parsa <pooya@pi0.io>
- string_decoder@1.3.0: Copyright Node.js contributors. All rights reserved. | Copyright Joyent, Inc. and other Node contributors. All rights reserved.
- strip-json-comments@3.1.1: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- styled-jsx@5.1.6: Copyright (c) 2016-present Vercel, Inc.
- supports-color@7.2.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (sindresorhus.com)
- tailwind-merge@3.6.0: Copyright (c) 2021 Dany Castillo
- tailwindcss@4.3.3: Copyright (c) Tailwind Labs, Inc.
- tapable@2.3.3: Copyright JS Foundation and other contributors
- tar-stream@2.2.0: Copyright (c) 2014 Mathias Buus
- tiny-inflate@1.0.3: Copyright (c) 2015-present Devon Govett
- tinybench@2.9.0: Copyright (c) 2022 Tinylibs
- tinyexec@1.3.0: Copyright (c) 2024 Tinylibs
- tinyglobby@0.2.17: Copyright (c) 2024 Madeline Gurriarán
- tinyrainbow@3.2.1: Copyright (c) 2022 Tinylibs
- tmp@0.2.7: Copyright (c) 2014 KARASZI István
- tsx@4.23.5: Copyright (c) Hiroki Osame <hiroki.osame@gmail.com>
- type-check@0.4.0: Copyright (c) George Zahariev
- typescript-eslint@8.77.0: Copyright (c) 2019 typescript-eslint and other contributors
- undici-types@6.21.0: Copyright (c) Matteo Collina and Undici contributors
- unicode-properties@1.4.1: Copyright 2018
- unicode-trie@2.0.0: Copyright 2018
- unicode-trie/node_modules/pako@0.2.9: Copyright (C) 2014-2016 by Vitaly Puzrin
- universalify@2.0.1: Copyright (c) 2017, Ryan Zimmerman <opensrc@ryanzim.com> | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- unzipper@0.12.5: Copyright (c) 2012 - 2013 Near Infinity Corporation
- update-browserslist-db@1.2.3: Copyright 2022 Andrey Sitnik <andrey@sitnik.ru> and other contributors | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- uri-js@4.4.1: Copyright 2011 Gary Court. All rights reserved.
- util-deprecate@1.0.2: Copyright (c) 2014 Nathan Rajlich <nathan@tootallnate.net>
- uuid@8.3.2: Copyright (c) 2010-2020 Robert Kieffer and other contributors
- vite@8.4.5: Copyright (c) 2019-present, VoidZero Inc. and Vite contributors
- vitest@4.1.12: Copyright (c) 2021-Present VoidZero Inc. and Vitest contributors
- which@2.0.2: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- why-is-node-running@2.3.0: Copyright (c) 2016 Mathias Buus
- word-wrap@1.2.5: Copyright (c) 2014-2016, Jon Schlinkert
- wrappy@1.0.2: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- xmlchars@2.2.0: Copyright Louis-Dominique Dubeau and contributors to xmlchars | COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
- yallist@3.1.1: Copyright (c) Isaac Z. Schlueter and Contributors | copyright notice and this permission notice appear in all copies.
- yocto-queue@0.1.0: Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)
- zip-stream@4.1.1: Copyright (c) 2014 Chris Talkington, contributors.
- zip-stream/node_modules/archiver-utils@3.0.4: Copyright (c) 2015 Chris Talkington.
- zod@4.6.7: Copyright (c) 2025 Colin McDonnell

## 7. Rust crate inventory

`Cargo.lock` records 479 crate entries, including the application crate.

| Crate | Version |
|---|---|
| adler2 | 2.0.1 |
| aho-corasick | 1.1.5 |
| alloc-no-stdlib | 2.0.4 |
| alloc-stdlib | 0.2.4 |
| android_system_properties | 0.1.6 |
| anyhow | 1.0.104 |
| async-broadcast | 0.7.2 |
| async-channel | 2.5.0 |
| async-executor | 1.14.0 |
| async-io | 2.6.0 |
| async-lock | 3.4.2 |
| async-process | 2.5.0 |
| async-recursion | 1.1.1 |
| async-signal | 0.2.14 |
| async-task | 4.7.1 |
| async-trait | 0.1.92 |
| atk | 0.18.2 |
| atk-sys | 0.18.2 |
| atomic-waker | 1.1.2 |
| autocfg | 1.5.1 |
| base64 | 0.21.7 |
| base64 | 0.22.1 |
| bit-set | 0.8.0 |
| bit-vec | 0.8.0 |
| bitflags | 1.3.2 |
| bitflags | 2.13.1 |
| block-buffer | 0.10.4 |
| block2 | 0.6.2 |
| blocking | 1.7.0 |
| brotli | 8.0.4 |
| brotli-decompressor | 5.0.3 |
| bs58 | 0.5.1 |
| bumpalo | 3.20.3 |
| bytemuck | 1.25.2 |
| byteorder | 1.5.0 |
| bytes | 1.12.1 |
| cairo-rs | 0.18.5 |
| cairo-sys-rs | 0.18.2 |
| camino | 1.2.5 |
| cargo-platform | 0.1.9 |
| cargo_metadata | 0.19.2 |
| cargo_toml | 0.22.3 |
| cc | 1.4.4 |
| cesu8 | 1.1.0 |
| cfb | 0.7.3 |
| cfg-expr | 0.15.8 |
| cfg-if | 1.0.4 |
| chrono | 0.4.45 |
| combine | 4.6.8 |
| concurrent-queue | 2.5.0 |
| cookie | 0.18.2 |
| core-foundation | 0.10.1 |
| core-foundation-sys | 0.8.7 |
| core-graphics | 0.25.0 |
| core-graphics-types | 0.2.0 |
| cpufeatures | 0.2.17 |
| crc32fast | 1.5.1 |
| crossbeam-channel | 0.5.16 |
| crossbeam-utils | 0.8.22 |
| crypto-common | 0.1.7 |
| cssparser | 0.36.0 |
| cssparser-macros | 0.6.1 |
| ctor | 0.8.0 |
| ctor-proc-macro | 0.0.7 |
| darling | 0.23.0 |
| darling_core | 0.23.0 |
| darling_macro | 0.23.0 |
| dbus | 0.9.12 |
| defmt | 1.1.1 |
| defmt-macros | 1.1.1 |
| defmt-parser | 1.0.0 |
| deranged | 0.5.8 |
| derive_more | 2.1.1 |
| derive_more-impl | 2.1.1 |
| digest | 0.10.7 |
| dirs | 6.0.0 |
| dirs-sys | 0.5.0 |
| dispatch2 | 0.3.1 |
| displaydoc | 0.2.7 |
| dlopen2 | 0.8.2 |
| dlopen2_derive | 0.4.3 |
| dom_query | 0.27.0 |
| dpi | 0.1.2 |
| dtoa | 1.0.11 |
| dtoa-short | 0.3.5 |
| dtor | 0.3.0 |
| dtor-proc-macro | 0.0.6 |
| dunce | 1.0.5 |
| dyn-clone | 1.0.20 |
| embed-resource | 3.0.11 |
| embed_plist | 1.2.2 |
| endi | 1.1.1 |
| enumflags2 | 0.7.12 |
| enumflags2_derive | 0.7.12 |
| equivalent | 1.0.2 |
| erased-serde | 0.4.10 |
| errno | 0.3.14 |
| event-listener | 5.4.2 |
| event-listener-strategy | 0.5.4 |
| fastrand | 2.5.0 |
| fdeflate | 0.3.7 |
| field-offset | 0.3.6 |
| find-msvc-tools | 0.1.11 |
| flate2 | 1.1.10 |
| fnv | 1.0.7 |
| foldhash | 0.2.0 |
| foreign-types | 0.5.0 |
| foreign-types-macros | 0.2.4 |
| foreign-types-shared | 0.3.1 |
| form_urlencoded | 1.2.2 |
| futures-channel | 0.3.34 |
| futures-core | 0.3.34 |
| futures-executor | 0.3.34 |
| futures-io | 0.3.34 |
| futures-lite | 2.6.1 |
| futures-macro | 0.3.34 |
| futures-sink | 0.3.34 |
| futures-task | 0.3.34 |
| futures-util | 0.3.34 |
| gdk | 0.18.2 |
| gdk-pixbuf | 0.18.5 |
| gdk-pixbuf-sys | 0.18.0 |
| gdk-sys | 0.18.2 |
| gdkwayland-sys | 0.18.2 |
| gdkx11 | 0.18.2 |
| gdkx11-sys | 0.18.2 |
| generic-array | 0.14.7 |
| getrandom | 0.2.17 |
| getrandom | 0.3.4 |
| getrandom | 0.4.3 |
| gio | 0.18.4 |
| gio-sys | 0.18.1 |
| glib | 0.18.5 |
| glib-macros | 0.18.5 |
| glib-sys | 0.18.1 |
| glob | 0.3.4 |
| gobject-sys | 0.18.0 |
| gtk | 0.18.2 |
| gtk-sys | 0.18.2 |
| gtk3-macros | 0.18.2 |
| hashbrown | 0.12.3 |
| hashbrown | 0.17.1 |
| heck | 0.4.1 |
| heck | 0.5.0 |
| hermit-abi | 0.5.3 |
| hex | 0.4.3 |
| html5ever | 0.38.0 |
| http | 1.5.0 |
| http-body | 1.1.0 |
| http-body-util | 0.1.5 |
| httparse | 1.10.1 |
| hyper | 1.11.1 |
| hyper-util | 0.1.20 |
| iana-time-zone | 0.1.65 |
| iana-time-zone-haiku | 0.1.2 |
| ico | 0.5.0 |
| icu_collections | 2.3.0 |
| icu_locale_core | 2.3.0 |
| icu_normalizer | 2.3.0 |
| icu_normalizer_data | 2.3.0 |
| icu_properties | 2.3.0 |
| icu_properties_data | 2.3.0 |
| icu_provider | 2.3.1 |
| ident_case | 1.0.1 |
| idna | 1.1.0 |
| idna_adapter | 1.2.2 |
| indexmap | 1.9.3 |
| indexmap | 2.14.1 |
| infer | 0.19.0 |
| ipnet | 2.12.1 |
| itoa | 1.0.18 |
| javascriptcore-rs | 1.1.2 |
| javascriptcore-rs-sys | 1.1.1 |
| jiff | 0.2.35 |
| jiff-core | 0.1.0 |
| jiff-static | 0.2.35 |
| jiff-tzdb | 0.1.8 |
| jiff-tzdb-platform | 0.1.3 |
| jni | 0.21.1 |
| jni-sys | 0.3.1 |
| jni-sys | 0.4.1 |
| jni-sys-macros | 0.4.1 |
| js-sys | 0.3.104 |
| json-patch | 3.0.1 |
| jsonptr | 0.6.3 |
| keyboard-types | 0.7.0 |
| libappindicator | 0.9.0 |
| libappindicator-sys | 0.9.0 |
| libc | 0.2.189 |
| libdbus-sys | 0.2.7 |
| libloading | 0.7.4 |
| libredox | 0.1.21 |
| linux-raw-sys | 0.12.1 |
| litemap | 0.8.3 |
| lock_api | 0.4.14 |
| log | 0.4.34 |
| markup5ever | 0.38.0 |
| memchr | 2.8.3 |
| memoffset | 0.9.1 |
| mime | 0.3.17 |
| miniz_oxide | 0.8.9 |
| miniz_oxide | 0.9.1 |
| mio | 1.2.2 |
| muda | 0.19.3 |
| ndk | 0.9.0 |
| ndk-sys | 0.6.0+11769913 |
| new_debug_unreachable | 1.0.6 |
| num-conv | 0.2.2 |
| num-traits | 0.2.19 |
| num_enum | 0.7.6 |
| num_enum_derive | 0.7.6 |
| objc2 | 0.6.4 |
| objc2-app-kit | 0.3.2 |
| objc2-cloud-kit | 0.3.2 |
| objc2-core-data | 0.3.2 |
| objc2-core-foundation | 0.3.2 |
| objc2-core-graphics | 0.3.2 |
| objc2-core-image | 0.3.2 |
| objc2-core-location | 0.3.2 |
| objc2-core-text | 0.3.2 |
| objc2-encode | 4.1.0 |
| objc2-exception-helper | 0.1.1 |
| objc2-foundation | 0.3.2 |
| objc2-io-surface | 0.3.2 |
| objc2-quartz-core | 0.3.2 |
| objc2-ui-kit | 0.3.2 |
| objc2-user-notifications | 0.3.2 |
| objc2-web-kit | 0.3.2 |
| once_cell | 1.21.4 |
| option-ext | 0.2.0 |
| ordered-stream | 0.2.0 |
| pango | 0.18.3 |
| pango-sys | 0.18.0 |
| parking | 2.2.1 |
| parking_lot | 0.12.5 |
| parking_lot_core | 0.9.12 |
| percent-encoding | 2.3.2 |
| phf | 0.13.1 |
| phf_codegen | 0.13.1 |
| phf_generator | 0.13.1 |
| phf_macros | 0.13.1 |
| phf_shared | 0.13.1 |
| pin-project-lite | 0.2.17 |
| piper | 0.2.5 |
| pkg-config | 0.3.34 |
| planning-tool | 1.0.0 |
| plist | 1.10.0 |
| png | 0.17.16 |
| png | 0.18.1 |
| polling | 3.11.0 |
| portable-atomic | 1.15.0 |
| portable-atomic-util | 0.2.7 |
| potential_utf | 0.1.6 |
| powerfmt | 0.2.0 |
| precomputed-hash | 0.1.1 |
| proc-macro-crate | 1.3.1 |
| proc-macro-crate | 2.0.2 |
| proc-macro-crate | 3.5.0 |
| proc-macro-error | 1.0.4 |
| proc-macro-error-attr | 1.0.4 |
| proc-macro2 | 1.0.107 |
| quick-xml | 0.41.0 |
| quote | 1.0.47 |
| r-efi | 5.3.0 |
| r-efi | 6.0.0 |
| raw-window-handle | 0.6.2 |
| redox_syscall | 0.5.18 |
| redox_users | 0.5.2 |
| ref-cast | 1.0.27 |
| ref-cast-impl | 1.0.27 |
| regex | 1.13.1 |
| regex-automata | 0.4.18 |
| regex-syntax | 0.8.11 |
| reqwest | 0.13.4 |
| rustc-hash | 2.1.3 |
| rustc_version | 0.4.1 |
| rustix | 1.1.4 |
| rustversion | 1.0.23 |
| same-file | 1.0.6 |
| schemars | 0.8.22 |
| schemars | 0.9.0 |
| schemars | 1.2.2 |
| schemars_derive | 0.8.22 |
| scopeguard | 1.2.0 |
| selectors | 0.36.1 |
| semver | 1.0.28 |
| serde | 1.0.229 |
| serde-untagged | 0.1.9 |
| serde_core | 1.0.229 |
| serde_derive | 1.0.229 |
| serde_derive_internals | 0.29.1 |
| serde_json | 1.0.151 |
| serde_repr | 0.1.21 |
| serde_spanned | 0.6.9 |
| serde_spanned | 1.1.1 |
| serde_with | 3.22.0 |
| serde_with_macros | 3.22.0 |
| serialize-to-javascript | 0.1.2 |
| serialize-to-javascript-impl | 0.1.2 |
| servo_arc | 0.4.3 |
| sha2 | 0.10.9 |
| shlex | 2.0.1 |
| signal-hook-registry | 1.4.8 |
| simd-adler32 | 0.3.10 |
| siphasher | 1.0.3 |
| slab | 0.4.12 |
| smallvec | 1.15.2 |
| socket2 | 0.6.5 |
| softbuffer | 0.4.8 |
| soup3 | 0.5.0 |
| soup3-sys | 0.5.0 |
| stable_deref_trait | 1.2.1 |
| string_cache | 0.9.0 |
| string_cache_codegen | 0.6.1 |
| strsim | 0.11.1 |
| swift-rs | 1.0.8 |
| syn | 1.0.109 |
| syn | 2.0.119 |
| syn | 3.0.4 |
| sync_wrapper | 1.0.2 |
| synstructure | 0.13.2 |
| system-deps | 6.2.2 |
| tao | 0.35.3 |
| tao-macros | 0.1.4 |
| target-lexicon | 0.12.16 |
| tauri | 2.11.5 |
| tauri-build | 2.6.3 |
| tauri-codegen | 2.6.3 |
| tauri-macros | 2.6.3 |
| tauri-plugin-single-instance | 2.4.4 |
| tauri-runtime | 2.11.3 |
| tauri-runtime-wry | 2.11.4 |
| tauri-utils | 2.9.3 |
| tauri-winres | 0.3.6 |
| tempfile | 3.27.0 |
| tendril | 0.5.1 |
| thiserror | 1.0.69 |
| thiserror | 2.0.20 |
| thiserror-impl | 1.0.69 |
| thiserror-impl | 2.0.20 |
| time | 0.3.55 |
| time-core | 0.1.9 |
| time-macros | 0.2.32 |
| tinystr | 0.8.4 |
| tinyvec | 1.12.0 |
| tinyvec_macros | 0.1.1 |
| tokio | 1.53.1 |
| tokio-util | 0.7.19 |
| toml | 0.8.2 |
| toml | 0.9.12+spec-1.1.0 |
| toml | 1.1.4+spec-1.1.0 |
| toml_datetime | 0.6.3 |
| toml_datetime | 0.7.5+spec-1.1.0 |
| toml_datetime | 1.1.1+spec-1.1.0 |
| toml_edit | 0.19.15 |
| toml_edit | 0.20.2 |
| toml_edit | 0.25.13+spec-1.1.0 |
| toml_parser | 1.1.3+spec-1.1.0 |
| toml_writer | 1.1.2+spec-1.1.0 |
| tower | 0.5.3 |
| tower-http | 0.6.11 |
| tower-layer | 0.3.3 |
| tower-service | 0.3.3 |
| tracing | 0.1.44 |
| tracing-attributes | 0.1.31 |
| tracing-core | 0.1.36 |
| tray-icon | 0.24.2 |
| try-lock | 0.2.5 |
| typeid | 1.0.3 |
| typenum | 1.20.1 |
| uds_windows | 1.2.1 |
| unic-char-property | 0.9.0 |
| unic-char-range | 0.9.0 |
| unic-common | 0.9.0 |
| unic-ucd-ident | 0.9.0 |
| unic-ucd-version | 0.9.0 |
| unicode-ident | 1.0.24 |
| unicode-segmentation | 1.13.3 |
| url | 2.5.8 |
| urlpattern | 0.3.0 |
| utf8_iter | 1.0.4 |
| uuid | 1.26.0 |
| version-compare | 0.2.1 |
| version_check | 0.9.5 |
| vswhom | 0.1.0 |
| vswhom-sys | 0.1.3 |
| walkdir | 2.5.0 |
| want | 0.3.1 |
| wasi | 0.11.1+wasi-snapshot-preview1 |
| wasip2 | 1.0.4+wasi-0.2.12 |
| wasm-bindgen | 0.2.127 |
| wasm-bindgen-futures | 0.4.77 |
| wasm-bindgen-macro | 0.2.127 |
| wasm-bindgen-macro-support | 0.2.127 |
| wasm-bindgen-shared | 0.2.127 |
| wasm-streams | 0.5.0 |
| web-sys | 0.3.104 |
| web_atoms | 0.2.6 |
| webkit2gtk | 2.0.2 |
| webkit2gtk-sys | 2.0.2 |
| webview2-com | 0.38.2 |
| webview2-com-macros | 0.8.1 |
| webview2-com-sys | 0.38.2 |
| winapi | 0.3.9 |
| winapi-i686-pc-windows-gnu | 0.4.0 |
| winapi-util | 0.1.11 |
| winapi-x86_64-pc-windows-gnu | 0.4.0 |
| window-vibrancy | 0.6.0 |
| windows | 0.61.3 |
| windows-collections | 0.2.0 |
| windows-core | 0.61.2 |
| windows-core | 0.62.2 |
| windows-future | 0.2.1 |
| windows-implement | 0.60.2 |
| windows-interface | 0.59.3 |
| windows-link | 0.1.3 |
| windows-link | 0.2.1 |
| windows-numerics | 0.2.0 |
| windows-result | 0.3.4 |
| windows-result | 0.4.1 |
| windows-strings | 0.4.2 |
| windows-strings | 0.5.1 |
| windows-sys | 0.45.0 |
| windows-sys | 0.59.0 |
| windows-sys | 0.60.2 |
| windows-sys | 0.61.2 |
| windows-targets | 0.42.2 |
| windows-targets | 0.52.6 |
| windows-targets | 0.53.5 |
| windows-threading | 0.1.0 |
| windows-version | 0.1.7 |
| windows_aarch64_gnullvm | 0.42.2 |
| windows_aarch64_gnullvm | 0.52.6 |
| windows_aarch64_gnullvm | 0.53.1 |
| windows_aarch64_msvc | 0.42.2 |
| windows_aarch64_msvc | 0.52.6 |
| windows_aarch64_msvc | 0.53.1 |
| windows_i686_gnu | 0.42.2 |
| windows_i686_gnu | 0.52.6 |
| windows_i686_gnu | 0.53.1 |
| windows_i686_gnullvm | 0.52.6 |
| windows_i686_gnullvm | 0.53.1 |
| windows_i686_msvc | 0.42.2 |
| windows_i686_msvc | 0.52.6 |
| windows_i686_msvc | 0.53.1 |
| windows_x86_64_gnu | 0.42.2 |
| windows_x86_64_gnu | 0.52.6 |
| windows_x86_64_gnu | 0.53.1 |
| windows_x86_64_gnullvm | 0.42.2 |
| windows_x86_64_gnullvm | 0.52.6 |
| windows_x86_64_gnullvm | 0.53.1 |
| windows_x86_64_msvc | 0.42.2 |
| windows_x86_64_msvc | 0.52.6 |
| windows_x86_64_msvc | 0.53.1 |
| winnow | 0.5.40 |
| winnow | 0.7.15 |
| winnow | 1.0.4 |
| winreg | 0.55.0 |
| wit-bindgen | 0.57.1 |
| writeable | 0.6.4 |
| wry | 0.55.1 |
| x11 | 2.21.0 |
| x11-dl | 2.21.0 |
| yoke | 0.8.3 |
| yoke-derive | 0.8.2 |
| zbus | 5.19.0 |
| zbus_macros | 5.19.0 |
| zbus_names | 4.3.4 |
| zcheapstr | 1.1.0 |
| zerofrom | 0.1.8 |
| zerofrom-derive | 0.1.7 |
| zerotrie | 0.2.5 |
| zerovec | 0.11.8 |
| zerovec-derive | 0.11.6 |
| zlib-rs | 0.6.7 |
| zmij | 1.0.23 |
| zvariant | 5.15.0 |
| zvariant_derive | 5.15.0 |
| zvariant_utils | 4.2.0 |

Most crates declare MIT, Apache-2.0, or a permissive dual licence. Where a
crate offers `MIT OR Apache-2.0`, either permissive option may be used.
Where a crate offers LGPL as one option, a permissive option is preferred.

## 8. Required licence texts

### MIT

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

### ISC

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

### Apache-2.0

The Apache License 2.0 text is published at
https://www.apache.org/licenses/LICENSE-2.0.txt
and is included in `licenses/Apache-2.0.txt`.

### BSD-2-Clause and BSD-3-Clause

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the copyright notice, this list
of conditions and the disclaimer are retained. Binary redistributions must
reproduce those notices in the documentation or other materials provided
with the distribution. The BSD-3-Clause variant additionally prohibits use
of the copyright holder name for endorsement without prior written
permission.

### LGPL-3.0-or-later

The GNU Lesser General Public License version 3 text is included in
`licenses/LGPL-3.0.txt`. Combined works that redistribute LGPL-covered
libraries must preserve notices and satisfy the applicable source and
replaceability conditions for those libraries.

### MPL-2.0

The Mozilla Public License 2.0 text is included in `licenses/MPL-2.0.txt`.
MPL-covered files remain under MPL-2.0 when redistributed.

### MIT-0

MIT No Attribution permits use without an attribution requirement. The
licence text is published at https://opensource.org/licenses/MIT-0.

## 9. Upstream references

- Next.js: https://github.com/vercel/next.js
- Prisma: https://github.com/prisma/prisma
- Sharp: https://github.com/lovell/sharp
- JSZip: https://github.com/Stuk/jszip
- Tauri: https://github.com/tauri-apps/tauri
- buffers: https://github.com/substack/node-buffers
- Debian buffers copyright: https://sources.debian.org/copyright/license/node-buffers/0.1.1-2/

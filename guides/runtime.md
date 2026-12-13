# Run PHP in the playground

[Open Kumwe Studio](https://studio.kumwe.net/) · [Integration guide](https://studio.kumwe.net/guides/integrate/) · [Agent guide](https://studio.kumwe.net/agents.md)

In the [homepage demo](https://studio.kumwe.net/php/?demo=home), choose **Start PHP preview**. Open **Content**, change **Page title** and press Tab. The preview updates when Studio applies the edit. Expand **HTML, CSS and requested enhancements** to inspect Producer’s output.

The **PHP demo** at `php/` pairs [Studio 0.1.0-beta.14](https://github.com/kumwe/studio/releases/tag/studio-v0.1.0-beta.14) with [Producer 0.9.0](https://github.com/kumwe/producer/tree/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1). This pairing remains available when another editor channel moves ahead. Download your project before switching pages. Each editor starts its own session.

## Choose a rendering path

| Path                  | Use it for                                                | Cost or limit                                                 |
| --------------------- | --------------------------------------------------------- | ------------------------------------------------------------- |
| Studio canvas         | Everyday editing                                          | Uses the browser renderer                                     |
| Local PHP             | Checking Producer output against unsaved edits            | Downloads about 19.35 MB on first use before HTTP compression |
| Static public example | Checking a published layout with JavaScript disabled      | Changes require a rebuild                                     |
| Authenticated host    | Resolving private media, permissions and application data | Requires a server and an authorized preview workflow          |

## What runs in the browser

[The worker](https://github.com/kumwe/studio-playground/blob/main/php/worker.js) loads [JoomEngine PHP-WASM int64 v0.0.4](https://github.com/joomengine/php-wasm-int64/releases/tag/v0.0.4), PHP 8.4.28, mbstring, Oniguruma and a gzip bundle of Producer and its Studio resources. The WebAssembly binary alone is 15,022,832 bytes. Serve the files from one origin over HTTPS or localhost. Chromium tests use a plain static server without a service worker, `SharedArrayBuffer` or cross-origin isolation headers.

The worker verifies the integrity of `producer.bin` and runs a fixed [PHP entry point](https://github.com/kumwe/studio-playground/blob/main/php/render.php). It treats every draft as untrusted data, checks canonical JSON and the snapshot schema, and resolves static values and Entry fields. Unsupported sources and transforms use the declared fallback when available. Input and output each have a 16 MiB limit. The host resolves only bundled illustration IDs. The preview embeds their verified bytes so the isolated frame never fetches project URLs. The worker removes the draft file after rendering and uses no persistent project storage.

[The preview controller](https://github.com/kumwe/studio-playground/blob/main/public/preview.js) ignores stale replies and displays the current result in a sandboxed frame with scripts and network access blocked. **Stop PHP preview** terminates the worker. The canvas remains usable if PHP fails.

## Update and verify

1. Review the archive URLs, SHA-256 values and file list in [the PHP build](https://github.com/kumwe/studio-playground/blob/main/php/build.mjs). Match [the Studio pin](https://github.com/kumwe/studio-playground/blob/main/release.mjs) to Producer’s contract. Keep the generated runtime notices in `php/LICENSES.txt` and Studio notices in `licenses.txt`.
2. When changing the renderer or the sample, [regenerate the tour with native PHP](https://github.com/kumwe/studio-playground/tree/main/examples/public) before building. Review the resulting HTML, CSS and manifest.
3. On Linux with Node 24, npm, curl, GNU tar, gzip, zip and unzip, follow [the Pages workflow](https://github.com/kumwe/studio-playground/blob/main/.github/workflows/pages.yml). Run `npm ci --ignore-scripts`, `npm run build`, `./node_modules/.bin/playwright install --with-deps chromium` and `npm test`.
4. [The worker test](https://github.com/kumwe/studio-playground/blob/main/test/worker.test.mjs) renders the original tour from the pinned PHP editor and compares the SHA-256 hashes of the HTML fragment and CSS against `dist/example/manifest.json`. A difference stops deployment. The HTML hash excludes the surrounding host template.

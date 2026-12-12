# Windhoek walks

The playground and this example start with [the same Studio project](tour.json). Its Entry supplies the heading. The Hero supplies the description and the link to `#route`. [The PHP host](generate.php) adds the navigation, illustration, itinerary and [site theme](page/tour.css). GitHub Pages serves the files in [page/](page/) at `example/` with no running PHP, editor or JavaScript.

This is a fixed, reviewed demonstration. Editing the tour in the playground cannot change the public example. A production publisher also needs to authorize the request, check the published revision and approve the exact dependency versions.

## Reproduce the output

From the repository root, use PHP 8.1 or newer with JSON and mbstring, plus Composer 2. The temporary directory keeps the PHP dependencies outside the published site.

```sh
set -eu
deps=$(mktemp -d)
composer --working-dir="$deps" require --no-interaction --no-plugins --no-scripts kumwe/producer:0.9.0
php examples/public/generate.php "$deps/vendor/autoload.php"
git diff --exit-code -- examples/public/page
```

The generator verifies the Producer commit and the canonical Studio 0.1.0-beta.14 project. It checks the approved block lock digest before registering exact renderer coordinates. It then uses `RenderPolicy::RequireRegistered` and rejects JavaScript enhancements. A change to the locks calls for an independent review of the block definitions and implementations.

[The delivery manifest](page/manifest.json) records the SHA-256 of the Producer HTML fragment and the [public stylesheet record](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/contracts/renderer-web.md#required-output). To compare the browser worker with native PHP, render the unchanged `tour.json` and hash the UTF-8 bytes of the worker’s `html` and `css` strings. Compare with `htmlSha256` and `publicStyleAsset.contentHash` respectively. The surrounding host page and theme are separate.

Keep the canonical JSON and generated CSS byte-for-byte intact. After rebuilding the site, open `example/` with JavaScript disabled and follow **View the route** to the three stops.

# Work with Kumwe Studio

This repository consumes published packages. Keep playground code, guides, browser tests and Pages automation here. The package is private in npm to prevent accidental publication.

## Integrate in another project

1. Read [Integration](guides/integrate.md) before adding dependencies. Choose a tab-local editor or the authenticated host contract. Check the public exports and schemas at the exact selected release. A local fallback after a host refusal would change the meaning of the session.
2. For the live playground at [studio.kumwe.net](https://studio.kumwe.net/), fetch [release.json](https://studio.kumwe.net/release.json) and [guides.json](https://studio.kumwe.net/guides.json). Use `version` for the default, `latest` for the newest channel and `producer.studio` for the PHP pair. Select the corresponding member of `releases` to obtain its module path, protocol, checksums and source archive. Read `agents.md` and the Markdown links in the guide inventory. The same documents are available as HTML.
3. Extract `starter.zip` from the chosen editor's directory and serve it over HTTP. Confirm the Windhoek walking tour opens automatically. Change the title, download the project and reopen it. Import the bundled `tour.json` to restore the example. Check a refused host operation, a stale revision and an explicit save separately when implementing a host.
4. Read [Publishing](guides/publish.md) for the host's responsibilities. Use [Browser PHP](guides/runtime.md) to reproduce local rendering. The [live preview design](guides/live-draft.md) explicitly distinguishes released operations from proposals.

## Change the playground

Follow the [build and test instructions](README.md#run-from-source). Edit sources in `public/`, `guides/`, `php/` and `examples/public/`. Register new guides once in `build.mjs`. Treat `dist/` and `.cache/` as generated data. Keep host credentials, private projects and downloaded distributions out of commits.

Run `npm run build` then `npm test`. Review both root and project-relative paths. The tests cover the released catalogue, guide snippets, host refusal, project round-trips, channel selection, starter extraction, PHP parity, failure handling and JavaScript-free public output. Keep release integrity and visible failure checks intact. Any change to actual Studio or Producer behavior belongs in a separately reviewed upstream change.

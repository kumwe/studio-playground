# Embed Studio in your application

[Open Kumwe Studio](https://studio.kumwe.net/) · [Integration guide](https://studio.kumwe.net/guides/integrate/) · [Agent guide](https://studio.kumwe.net/agents.md)

Start with a blank editor. Add your host when authors need to reopen a record, use private data or publish. Studio edits three things together. The Model defines the fields, the Blueprint arranges the blocks and bindings, and the Entry holds one item's values.

This example pairs [Studio 0.1.0-beta.14](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/studio-release.json) with [Producer 0.9.0](https://github.com/kumwe/producer/blob/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1/README.md). Keep Studio packages on the same exact release. Check [qualification status](https://github.com/kumwe/studio/blob/main/docs/roadmap/STATUS.md) before deployment.

## Explore the live host

Open the [homepage](https://studio.kumwe.net/?demo=home) or the [workshop](https://studio.kumwe.net/?demo=contact). This playground adds examples, a theme and an illustration provider to the released editor. The plain mount below starts blank.

For a working example without a bundler, extract [the starter](https://studio.kumwe.net/starter.zip) and serve it over HTTP. Its `editor.js` calls `element.importProjectJson` after mounting so the Windhoek walking tour opens immediately. Import the included `tour.json` to restore the original project.

The [demo definitions](https://github.com/kumwe/studio-playground/tree/main/examples/demos) produce normal Model, Blueprint and Entry snapshots. Use **Project files → Download project JSON** to inspect one. The [media provider](https://github.com/kumwe/studio-playground/blob/main/public/controls.js) exposes a fixed catalogue. To reuse the images in another host, resolve their asset IDs in that host's media provider and renderer. Project files carry references. The host supplies the image bytes.

### Share a site design

The [playground adapter](https://github.com/kumwe/studio-playground/blob/main/public/site-style.js) checks for `siteStyle` on the standalone element. This allows newer editors to share a design across the example gallery while retaining support for older releases. The pinned PHP example above predates this capability.

On a compatible standalone mount, set `element.siteStyle` to a validated profile independently of `importProjectJson`. Supply `element.sitePages` with the authorized page IDs and labels. On `studio-site-page`, look up the requested ID in that same list before opening the project. On `studio-site-style-change`, read `element.siteStyle` for the current design. This demo uses local browser storage only when the visitor opts in.

A production host must independently check site permissions, scope, revision and the site's menu destinations. Keep the design separate from a page save. Load the same accepted profile and trusted font assets in both preview and public rendering. The starter includes Latin and extended Latin files in `fonts/` for Inter, Urbanist, Roboto, Lato, Montserrat, Open Sans, Poppins, Raleway, Merriweather and Nunito, plus their licence notices. Add approved language subsets for your audience as needed.

### How the workshop works

Studio 0.1.0-beta.14 has no general registration form block. The [playground host](https://github.com/kumwe/studio-playground/blob/main/public/editor.js) shows **Try form** when it recognises the Model's `workshop.local/title` or `workshop.local/email` role, even after import. The [form renderer](https://github.com/kumwe/studio-playground/blob/main/public/form.js) uses `title`, `venue` and `action` as page copy. Other visible, editable fields supply controls in authoring order.

Try adding a text field in **Model** and entering a fictional value in **Content**. In **Try form**, choose **Use sample details**. Visitor changes stay in the form and never overwrite the Entry. The demo lists unsupported optional fields and blocks validation if it cannot check a required field. A real registration service must authorize and validate submissions on the server.

## Open a local editor

In an existing browser project with an ES module bundler and Node 24 on the build machine, install the editor.

```sh
npm install --save-exact @kumwe/studio@0.1.0-beta.14
```

Add this target and module to your page.

```html
<div id="studio"></div>
<script type="module" src="./editor.js"></script>
```

Create `editor.js` beside the page. Importing Studio alone leaves the page unchanged.

```js
import { mountStudio } from '@kumwe/studio';

const handle = await mountStudio('#studio');
```

Open the page through your development server. Insert the Hero pattern, then choose Download project JSON. Reload and import the project. The same heading should reappear without any host API calls. Download save-intent JSON describes one requested save operation. Only the project file reopens the workspace.

Each mount owns its own draft. Before removing a target, let the author download unsaved work and call `await handle.dispose()`. See [local interchange](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/integration/standalone-local.md).

### Serve static files without a bundler

Use the [prebuilt browser distribution](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/integration/prebuilt-browser-assets.md). Resolve the manifest through `@kumwe/studio/browser-assets` at build time. Verify file sizes and integrity, copy the module selected by `module.entryPoint` from `dist/browser/` with its notices and licenses, and generate the import above with its relative URL. Serve JavaScript with a JavaScript MIME type. The deployed site needs no Node.js or npm process.

## Open the current record

Launch Studio from your application's Create or Edit screen. On the server, authorize the exact target and emit the `#studio` element beside an inert `application/json` script with ID `article-config`. Follow the [deployment schema](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/schemas/studio-deployment.schema.json).

- Set `kind` to `studio-deployment`, select the mount exactly once with `mount` and copy `release` from the verified manifest. Example fixtures contain illustrative release values.
- Give `launch` and `session` the same resource context. Set `transport.kind` to `http`. With same-origin sessions, keep the cookie HttpOnly and supply the scoped CSRF header. Escape `<` as `\u003C` in the serialized configuration.
- Configure an `operation-map` matching the advertised operations exactly, or a `single-endpoint` dispatcher that checks `X-Studio-Operation`. Authenticate and authorize each request independently.

Replace the local startup module with this one. Pass the configuration element's ID without a leading hash.

```js
import { mountStudioFromConfigElement } from '@kumwe/studio';

let handle;
try {
  handle = await mountStudioFromConfigElement('article-config');
} catch {
  const target = document.getElementById('studio');
  if (target && !target.querySelector('[role="alert"]')) {
    target.setAttribute('role', 'alert');
    target.textContent = 'The editor could not start. Reload the page to try again.';
  }
}
```

## Implement the authoring operations

Opening an existing record or a blank-only target requires the first two operations. Add `list-types` whenever you offer a reusable type and `plan-save` for any save option. Each row names a JSON POST operation and the member inside `arguments`.

| Operation                         | Member    | Expected result                                          |
| --------------------------------- | --------- | -------------------------------------------------------- |
| `authoring/resolve-target`        | `request` | Authorized target, starts and capabilities               |
| `authoring/start`                 | `request` | Exact snapshot of Model, Blueprint and Entry             |
| `authoring/list-types`            | `query`   | Permitted versions before a from-type start              |
| `authoring/plan-save`             | `intent`  | Affected revisions, consequences and confirmation policy |
| `authoring/save-item`             | `request` | Entry and any permitted item-specific layout             |
| `authoring/save-new-type-version` | `request` | Immutable successor type, Model and Blueprint            |
| `authoring/save-as-new-type`      | `request` | A new reusable type without Entry values                 |

Edit loads the item's exact versions. Creating from a type starts with empty values unless the host supplies defaults. Make start and save mutations idempotent. Before saving, show the plan, collect required confirmations and recheck the expected revisions. Commit atomically and reconcile the returned session. [Request and response contracts](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/integration/generic-host.md#4-implement-host-ports-and-httpajax-endpoints) cover the complete exchange.

### PHP with Producer

With PHP 8.1 or newer, JSON and mbstring, verify the exact Studio version your Composer package expects.

```sh
composer require kumwe/producer:0.9.0
php -r 'require "vendor/autoload.php"; echo Kumwe\Producer\Schema\StudioContractResources::releaseRecord()->release(), PHP_EOL;'
```

Expect `0.1.0-beta.14`. Use [StudioDeploymentEmitter](https://github.com/kumwe/producer/blob/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1/src/Deployment/StudioDeploymentEmitter.php) to generate the target and configuration. Pass admitted requests to `Kumwe\Producer\Wire\Dispatcher`. Implement authorization, the mutation boundary, artifact storage and the authoring port through your [host adapter](https://github.com/kumwe/producer/blob/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1/src/Wire/Port/HostAdapterInterface.php). The [minimal PHP example](https://github.com/kumwe/producer/tree/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1/examples/minimal-host) demonstrates artifact loading and rendering. See [Kumwe App](https://github.com/kumwe/app/blob/94c80023cf4f4309ed41e3b8def4517a41b10969/docs/studio-composition-authoring.md) for contextual authoring.

### Other server languages

Implement the same [HTTP contract](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/contracts/host-transport.md) in your own services. For this example, install `@kumwe/studio-protocol@0.1.0-beta.14` and `@kumwe/studio-testkit@0.1.0-beta.14` as exact development dependencies. Copy the schema files from the protocol package’s `schemas/` directory. Verify `@kumwe/studio-testkit/corpus-manifest.json` against the release digest. Replay `vectors/authoring-http/transport-matrix.json`, `vectors/host` and `vectors/host-sequence` in your native test runner. The [porting guide](https://github.com/kumwe/producer/blob/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1/docs/porting-guide.md) covers canonical JSON, rendering and stylesheets.

## Check preview and publication

The local canvas shows unsaved edits. In this beta, keep `session.preview.enabled` false for configured HTTP mounts. [Complete draft staging is unavailable](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/packages/studio-lit/src/hosted-services.ts#L315-L331). Kumwe App offers a separate saved-revision preview. Never save an item just to preview it.

Your host controls publication. Render approved revisions with authorized bindings and registered blocks through Producer's `CompositionRenderer` or a compatible renderer. Serve HTML and generated CSS independently of the editor. Load the manifest's deferred enhancement runtime only when needed. Verify the public page with JavaScript disabled.

## Verify the integration

- If startup fails before a request, compare the mount selector, manifest release and route map. An empty object is invalid configuration.
- Force a 403 on one of two mounts. Its refusal must remain visible while the other mount keeps its draft. On a 409, preserve edits and reconcile the current revision before retrying.
- Save and reopen an item, then create another from its type. Check that the second item inherits the layout without copying the first item's values.

From a [prepared Studio checkout](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/CONTRIBUTING.md#environment-setup), run `npm run verify` for the Studio suite. Run the [integrated acceptance journey](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/product-contract.md#canonical-acceptance-journey) against your own host and record the exact versions, observed outcomes and any remaining gaps.

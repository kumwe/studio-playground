# Preview and publish a page

Change the heading in the Hero pattern. The canvas shows your edit immediately. In the playground, choose **Download project JSON** before closing the tab to keep your work. **Download save-intent JSON** describes one requested save and cannot reopen the project. Neither action publishes your page.

## Which page am I looking at?

| View                       | What supplies the page                                                            | What changes                                                |
| -------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Local canvas               | Studio renders the current Blueprint and Entry in the browser.                    | Unsaved edits appear as you work.                           |
| Local PHP preview          | Kumwe Producer renders a snapshot of your project.                                | Render again to see later edits.                            |
| Saved preview in Kumwe App | The host checks your access and renders the accepted revision with its own data.  | Later edits stay in the editor until the host accepts them. |
| Public page                | The host selects the published content and its exact layout, theme and renderers. | The host's workflow decides what readers see.               |

In [Kumwe App](https://github.com/kumwe/app/blob/94c80023cf4f4309ed41e3b8def4517a41b10969/docs/studio-composition-authoring.md#current-app-truth), confirming a layout change on an already published item can update the public page immediately. Read the save confirmation before proceeding. Avoid saving just to preview.

## Try Producer in your browser

[Kumwe Producer](https://github.com/kumwe/producer/blob/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1/README.md) checks Studio documents and renders semantic HTML, CSS and a list of requested enhancements. Your application supplies permissions, revisions, storage and publishing.

Open the Producer demo and render the sample. The first render downloads PHP and Producer. Change the title, leave the field and render again. The second result should show the new title with the same layout. The demo runs PHP in a browser worker using [JoomEngine PHP-WASM](https://github.com/joomengine/php-wasm-int64/tree/v0.0.4). Your draft stays in the browser. The worker reads static values and Entry fields from this project. A block that depends on host data can show a fallback.

## Render the Hero on your own machine

Try this local example with a Hero you created in [Studio 0.1.0-beta.14](https://github.com/kumwe/studio/releases/tag/studio-v0.1.0-beta.14). Save the project export as `project.json` in an empty directory. With PHP 8.1 or newer, JSON, mbstring and Composer, install the matching Producer release there.

```sh
composer require kumwe/producer:0.9.0
```

Save this script as `preview.php` beside the export.

```php
<?php
declare(strict_types=1);

use Kumwe\Producer\Canonical\CanonicalJson;
use Kumwe\Producer\Render\CompositionRenderer;
use Kumwe\Producer\Schema\StudioDocumentSchemaRegistry;

require __DIR__ . '/vendor/autoload.php';

$project = CanonicalJson::decode(file_get_contents(__DIR__ . '/project.json'));
$registry = StudioDocumentSchemaRegistry::fromVendoredCorpus();
if (!$registry->validateDefinition('authoring-session', 'snapshot', $project)->valid()) {
    fwrite(STDERR, "Expected a Studio project export.\n");
    exit(1);
}

$page = (new CompositionRenderer())->renderDocument($project->state->blueprint);
if (file_put_contents(__DIR__ . '/preview.css', $page->css) !== strlen($page->css)) {
    exit(1);
}
echo '<!doctype html><html lang="en"><meta charset="utf-8"><title>Local draft</title>';
echo '<meta name="viewport" content="width=device-width, initial-scale=1">';
echo '<link rel="stylesheet" href="preview.css"><main>', $page->html, '</main></html>';
```

Run the script from that directory and open `preview.html` beside the generated `preview.css`.

```sh
php preview.php > preview.html
```

Check that your heading, paragraph and action label are visible with JavaScript disabled. This short example uses the Hero’s static values. For Entry fields and media, pass authorized resolvers in [RenderContext](https://github.com/kumwe/producer/blob/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1/src/Render/RenderContext.php). Keep private project files outside your public directory.

## Publish from a host application

1. Open the item's editor in its normal Create or Edit workflow. Plan the save, show its consequences and confirm the revisions returned by the host. Saving a reusable type leaves the item’s values out of that type.
2. Check the exact Model, theme and block dependencies. Register each trusted block implementation by type, version and revision. Use [RenderPolicy::RequireRegistered](https://github.com/kumwe/producer/blob/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1/docs/host-guide.md#rendering-published-pages) for public output. If a renderer is missing, stop publication and restore the approved dependency. Draft mode can display an unsupported block message.
3. Apply your publication workflow to the accepted item. For a separately managed artifact, [artifact/publish](https://github.com/kumwe/producer/blob/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1/src/Wire/Port/ArtifactPortInterface.php) takes a reference and an expected revision. The host checks permission and dependencies, commits the new revision with its audit record and refuses stale writes. Handle conflicts before retrying.
4. Embed the rendered fragment in your page template. Serve its CSS as a separate file with a content hash and integrity value. Include the [prebuilt enhancement runtime](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/contracts/renderer-web.md#required-output) with `defer` only when the page requests a supported public behavior such as tabs. Leave the editor off the public page.
5. Open the published URL in a signed-out browser with JavaScript disabled. Check the text, links and media against the approved revision. Enable JavaScript and check keyboard interaction with any enhanced controls.

See the [App publication guard](https://github.com/kumwe/app/blob/94c80023cf4f4309ed41e3b8def4517a41b10969/src/Studio/Application/Composition/StudioPublishedCompositionGuard.php) for a PHP implementation. Other languages can verify their output against the same [renderer fixtures](https://github.com/kumwe/studio/tree/83fac0b49c7cf91b8becbed507ded288c034b5b4/schemas/conformance/renderer-web).

## Planned hosted live preview

The [HTTP editor in this release](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/packages/studio-lit/src/hosted-services.ts#L315-L331) cannot stage unsaved work for server rendering. Keep `session.preview.enabled` false for that integration. A local PHP render can demonstrate the renderer without access to your application's private data.

The proposed host flow would stage the current Model, Blueprint and Entry together for a short-lived, authenticated preview. The host would check the base revisions, permissions and draft identity, then render privately. Only the latest request could replace the preview. Closing it would discard the staged data and leave the saved revision, publication state and undo history unchanged. See the [preview contract](https://github.com/kumwe/studio/blob/83fac0b49c7cf91b8becbed507ded288c034b5b4/docs/contracts/preview.md).

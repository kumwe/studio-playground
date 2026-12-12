<?php

declare(strict_types=1);

use Composer\InstalledVersions;
use Kumwe\Producer\Canonical\CanonicalJson;
use Kumwe\Producer\Render\BlockCoordinate;
use Kumwe\Producer\Render\BlockRendererRegistry;
use Kumwe\Producer\Render\CompositionRenderer;
use Kumwe\Producer\Render\RenderContext;
use Kumwe\Producer\Render\RenderPolicy;
use Kumwe\Producer\Schema\StudioDocumentSchemaRegistry;

if (PHP_SAPI !== 'cli' || $argc !== 2) {
    throw new RuntimeException('Run php examples/public/generate.php path/to/vendor/autoload.php');
}
require $argv[1];

if (InstalledVersions::getReference('kumwe/producer') !== 'c304b2befbb2c694a00b6fdab8a0cb36aa724ed1') {
    throw new RuntimeException('Install kumwe/producer 0.9.0 to reproduce this example.');
}

$bytes = file_get_contents(__DIR__ . '/tour.json');
$project = CanonicalJson::decode($bytes);
$schemas = StudioDocumentSchemaRegistry::fromVendoredCorpus();
if (
    !$schemas->validateDefinition('authoring-session', 'snapshot', $project)->valid()
    || CanonicalJson::stringify($project) !== $bytes
) {
    throw new RuntimeException('Expected a canonical Studio project export.');
}

// Only this reviewed set of Studio beta.14 core block coordinates is approved.
$blueprint = $project->state->blueprint;
$locks = $blueprint->dependencyLock->blocks;
if (hash('sha256', CanonicalJson::stringify($locks)) !== '55804f8c1353d6950702292a789e462841cff0fc58dfcbcd810ae28e9cc5a104') {
    throw new RuntimeException('Review the changed block dependencies before publishing.');
}
$registry = BlockRendererRegistry::withCoreCatalog();
foreach ($locks as $lock) {
    $renderer = $registry->draftRendererFor($lock->type, $lock->version)
        ?? throw new RuntimeException('Missing implementation for ' . $lock->type);
    $registry->register(new BlockCoordinate($lock->type, $lock->version, $lock->revision), $renderer);
}

$title = $project->state->entry->values->title;
$resolve = static function (stdClass $node, string $port) use ($title): mixed {
    $binding = $node->bindings->{$port} ?? null;
    if ($binding === null) {
        return null;
    }
    if ($binding->transforms !== []) {
        throw new RuntimeException('This example does not run transforms.');
    }
    $source = $binding->source;
    return match (true) {
        $source->kind === 'static-value' => $source->value,
        $source->kind === 'entry-field' && $source->fieldPath === ['title'] => $title,
        default => throw new RuntimeException('Unexpected binding in the tour.'),
    };
};

$result = (new CompositionRenderer($registry))->renderDocument(
    $blueprint,
    new RenderContext(resolveBinding: $resolve, policy: RenderPolicy::RequireRegistered),
);
if ($result->enhancementNames() !== []) {
    throw new RuntimeException('This example only supports pages without JavaScript enhancements.');
}

$hash = hash('sha256', $result->css);
$style = 'assets/studio-public-' . substr($hash, 0, 16) . '.min.css';
$integrity = 'sha256-' . base64_encode(hex2bin($hash));
if (strlen($result->css) < 1 || strlen($result->css) > 262144) {
    throw new RuntimeException('The public stylesheet is outside the Studio size budget.');
}
$manifest = json_encode([
    'htmlSha256' => hash('sha256', $result->html),
    'publicStyleAsset' => [
        'path' => $style,
        'role' => 'public-style',
        'mediaType' => 'text/css',
        'bytes' => strlen($result->css),
        'budgetBytes' => 262144,
        'contentHash' => $hash,
        'integrity' => $integrity,
        'minified' => true,
    ],
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . "\n";
$page = <<<HTML
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
  <title>Windhoek walks · Kumwe Studio example</title>
  <link rel="stylesheet" href="$style" integrity="$integrity">
  <link rel="stylesheet" href="tour.css">
</head>
<body>
  <header>
    <h1>Windhoek walks</h1>
    <a href="../">Back to the playground</a>
  </header>
  <main>
    <div class="hero">
      <div>
        <p class="label">Namibia &nbsp; / &nbsp; City guide</p>
        {$result->html}
      </div>
      <img src="skyline.svg" width="480" height="400" alt="">
    </div>
    <section id="route" tabindex="-1">
      <h2>The route</h2>
      <ol>
        <li><strong>Zoo Park</strong>Meet beneath the trees.</li>
        <li><strong>Independence Avenue</strong>Follow the shopfronts through town.</li>
        <li><strong>Post Street Mall</strong>End the walk with a coffee break.</li>
      </ol>
    </section>
  </main>
  <footer>Sample itinerary for Kumwe Studio. Kumwe Producer rendered this page ahead of time.</footer>
</body>
</html>

HTML;

$assets = __DIR__ . '/page/assets';
if (!is_dir($assets) && !mkdir($assets, 0755, true)) {
    throw new RuntimeException('Unable to create the public asset directory.');
}
foreach ([$style => $result->css, 'manifest.json' => $manifest, 'index.html' => $page] as $file => $contents) {
    if (file_put_contents(__DIR__ . '/page/' . $file, $contents) !== strlen($contents)) {
        throw new RuntimeException('Failed to write ' . $file);
    }
}
printf("HTML fragment SHA-256 %s\nCSS SHA-256 %s\n", hash('sha256', $result->html), $hash);

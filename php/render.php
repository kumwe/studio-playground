<?php

declare(strict_types=1);

use Kumwe\Producer\Canonical\CanonicalJson;
use Kumwe\Producer\Render\BindingResolution;
use Kumwe\Producer\Render\CompositionRenderer;
use Kumwe\Producer\Render\RenderContext;
use Kumwe\Producer\Render\ResolvedMedia;
use Kumwe\Producer\Schema\StudioDocumentSchemaRegistry;

// This entry runs in the playground's private PHP worker. Its only input is a
// standalone export. It cannot publish, fetch resources or load project code.
(static function (): void {
    $limit = 16 * 1024 * 1024;
    $autoload = static function (string $class): void {
        $prefix = 'Kumwe\\Producer\\';
        if (str_starts_with($class, $prefix)) {
            $relative = str_replace('\\', '/', substr($class, strlen($prefix)));
            require __DIR__ . '/producer/src/' . $relative . '.php';
        }
    };

    spl_autoload_register($autoload);
    try {
        $file = __DIR__ . '/draft.json';
        $input = is_file($file) ? file_get_contents($file, false, null, 0, $limit + 1) : false;
        if ($input === false || strlen($input) > $limit) {
            echo '{"ok":false,"error":"invalid-input"}';
            return;
        }
        $project = CanonicalJson::decode($input);
        $schemas = StudioDocumentSchemaRegistry::fromVendoredCorpus();
        if (
            !$schemas->validateDefinition('authoring-session', 'snapshot', $project)->valid()
            || CanonicalJson::stringify($project) !== $input
        ) {
            echo '{"ok":false,"error":"invalid-project"}';
            return;
        }

        // Match the local canvas. Only static values and fields in this Entry
        // are available. Other sources and transforms use the declared fallback.
        $entry = $project->state->entry->values;
        $resolve = static function (stdClass $node, string $port) use ($entry): BindingResolution {
            $binding = $node->bindings->{$port} ?? null;
            if ($binding === null) {
                return BindingResolution::unavailable();
            }
            $fallback = static fn (string $policy): BindingResolution =>
                $policy === 'fallback' && property_exists($binding, 'fallback')
                    ? BindingResolution::available($binding->fallback)
                    : BindingResolution::unavailable();

            $source = $binding->source;
            if ($binding->transforms !== []) {
                return $fallback($binding->onError);
            }
            if ($source->kind === 'static-value') {
                return BindingResolution::available($source->value);
            }
            if ($source->kind !== 'entry-field') {
                return $fallback($binding->onError);
            }
            $value = $entry;
            foreach ($source->fieldPath as $key) {
                if (!$value instanceof stdClass || !isset($value->{$key})) {
                    return $fallback($binding->onNull);
                }
                $value = $value->{$key};
            }

            return BindingResolution::available($value);
        };

        // The signed-in application would provide its own media service. Here
        // the verified worker bundle is the only source of paths and dimensions.
        $assets = json_decode(file_get_contents(__DIR__ . '/media.json'), false, 16, JSON_THROW_ON_ERROR);
        $resolveMedia = static function (stdClass $reference) use ($assets): ?ResolvedMedia {
            $asset = $assets->{$reference->assetId} ?? null;
            if (
                $asset === null
                || (isset($reference->assetRevision) && $reference->assetRevision !== $asset->revision)
            ) {
                return null;
            }
            $usage = $reference->accessibility ?? null;
            $decorative = ($usage->mode ?? null) === 'decorative';
            return new ResolvedMedia(
                src: '/' . $asset->src,
                altText: $decorative ? '' : (is_string($usage->altText ?? null) ? $usage->altText : $asset->altText),
                caption: !$decorative && is_string($usage->caption ?? null) ? $usage->caption : null,
                mediaType: 'image/webp',
                width: $asset->width,
                height: $asset->height,
            );
        };

        $result = (new CompositionRenderer())->renderDocument(
            $project->state->blueprint,
            new RenderContext(resolveBinding: $resolve, resolveMedia: $resolveMedia),
        );
        $output = json_encode([
            'ok' => true,
            'html' => $result->html,
            'css' => $result->css,
            'enhancements' => $result->enhancementNames(),
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        echo strlen($output) <= $limit ? $output : '{"ok":false,"error":"output-too-large"}';
    } catch (Throwable) {
        echo '{"ok":false,"error":"preview-unavailable"}';
    } finally {
        spl_autoload_unregister($autoload);
    }
})();

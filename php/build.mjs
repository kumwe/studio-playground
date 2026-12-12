import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { producerStudio, sha256, sri } from '../release.mjs';

const cache = join(import.meta.dirname, '../.cache/php');
const php = {
  name: 'php-wasm-int64-0.0.4-php8.4.tar.gz',
  url: 'https://github.com/joomengine/php-wasm-int64/releases/download/v0.0.4/php-wasm-int64-0.0.4-php8.4.tar.gz',
  sha256: '236ab4f5d2612b7ee598692c8f363db36e0115d8c6bff61afa628f58ebf6a448',
};
const producer = {
  name: 'producer-0.9.0.tar.gz',
  url: 'https://codeload.github.com/kumwe/producer/tar.gz/c304b2befbb2c694a00b6fdab8a0cb36aa724ed1',
  sha256: 'e59adc3b7c63947306e101c1cd67a26a5a45bbcf335ff37592790df84cac8387',
};

// Keep the upstream module layout, including case and leading underscores. The
// CLI, CGI, debugging runtimes, and unrelated extensions stay out of Pages.
const modules = [
  'packages/php-wasm/PhpWorker.mjs',
  'packages/php-wasm/PhpBase.mjs',
  'packages/php-wasm/OutputBuffer.mjs',
  'packages/php-wasm/_Event.mjs',
  'packages/php-wasm/fsOps.mjs',
  'packages/php-wasm/resolveDependencies.mjs',
  'packages/php-wasm/webTransactions.mjs',
  'packages/php-wasm/php8.4-worker.mjs',
  'packages/php-wasm/php8.4-worker.mjs.wasm',
  'packages/mbstring/8.4.mjs',
  'packages/mbstring/php8.4-mbstring.so',
  'packages/mbstring/libonig.so',
];

// Never unpack a download or a cache hit before checking its pinned bytes.
function extract(pin, directory) {
  const file = join(cache, pin.name);
  mkdirSync(directory);
  const source = existsSync(file) ? file : join(directory, pin.name);
  if (source !== file) {
    execFileSync('curl', [
      '--fail',
      '--silent',
      '--show-error',
      '--location',
      '--proto',
      '=https',
      '--retry',
      '2',
      '--max-time',
      '180',
      '--output',
      source,
      pin.url,
    ]);
  }
  if (sha256(readFileSync(source)) !== pin.sha256) {
    throw new Error(
      `SHA-256 mismatch for ${pin.name}. Remove the cached archive and verify the release.`,
    );
  }
  if (source !== file) renameSync(source, file);
  execFileSync('tar', ['-xzf', file, '--strip-components=1', '-C', directory]);
}

function filesAt(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => relative(directory, join(file.parentPath, file.name)).replaceAll('\\', '/'))
    .sort();
}

// A single verified data file preserves Producer's relative filesystem and exact
// bytes. Studio project input is always supplied separately, after startup.
function packProducer(directory, output) {
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const files = {
    'render.php': decoder.decode(readFileSync(join(import.meta.dirname, 'render.php'))),
  };
  for (const name of filesAt(directory)) {
    if (name.startsWith('src/') || name.startsWith('resources/')) {
      files['producer/' + name] = decoder.decode(readFileSync(join(directory, name)));
    }
  }
  const pin = JSON.parse(files['producer/resources/studio-contract/PIN.json']);
  if (pin.source.release !== producerStudio) throw new Error('Unexpected Producer contract');
  const bytes = gzipSync(JSON.stringify(files), { level: 9 });
  writeFileSync(join(output, 'producer.bin'), bytes);
  writeFileSync(join(output, 'producer.js'), `export const integrity = '${sri(bytes)}';\n`);
  return pin.source;
}

export async function buildPhp(directory) {
  mkdirSync(cache, { recursive: true });
  const temp = mkdtempSync(join(cache, 'build-'));
  const runtime = join(temp, 'php');
  const library = join(temp, 'producer');
  try {
    extract(php, runtime);
    extract(producer, library);
    const manifest = JSON.parse(readFileSync(join(runtime, 'manifest.json'), 'utf8'));
    const notices = [
      'LICENSE',
      'NOTICE',
      ...Object.keys(manifest.files)
        .filter(
          (name) =>
            name.startsWith('licenses/') ||
            /^packages\/(php-wasm|mbstring)\/(LICENSE|LICENSE-GPL|NOTICE)$/.test(name),
        )
        .sort(),
    ];
    const texts = [];
    for (const name of [...modules, ...notices]) {
      const bytes = readFileSync(join(runtime, name));
      if (sha256(bytes) !== manifest.files[name].sha256)
        throw new Error(`Invalid PHP runtime file ${name}`);
      if (modules.includes(name)) {
        mkdirSync(dirname(join(directory, name)), { recursive: true });
        writeFileSync(join(directory, name), bytes);
      } else {
        texts.push(`PHP-WASM int64 v0.0.4 / ${name}\n\n`, bytes, '\n\n');
      }
    }
    texts.push('Kumwe Producer 0.9.0 / LICENSE\n\n', readFileSync(join(library, 'LICENSE')));
    writeFileSync(
      join(directory, 'LICENSES.txt'),
      Buffer.concat(texts.map((text) => Buffer.from(text))),
    );
    const studio = packProducer(library, directory);
    writeFileSync(
      join(directory, 'worker.js'),
      readFileSync(join(import.meta.dirname, 'worker.js')),
    );
    return { studio, producer, php, phpVersion: manifest.php.version };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

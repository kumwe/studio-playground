import { PhpWorker } from './packages/php-wasm/PhpWorker.mjs';
import mbstring from './packages/mbstring/8.4.mjs';
import { integrity } from './producer.js';

const limit = 16 * 1024 * 1024;
const encoder = new TextEncoder();
let runtime;
let busy = false;

async function openRuntime() {
  const response = await fetch(new URL('./producer.bin', import.meta.url), {
    integrity,
    credentials: 'omit',
    redirect: 'error',
  });
  if (!response.ok || !response.body) throw new Error('Producer is unavailable.');
  const payload = response.body.pipeThrough(new DecompressionStream('gzip'));
  const files = await new Response(payload).json();
  const php = new PhpWorker({
    version: '8.4',
    sharedLibs: [mbstring],
    persist: [],
    autoTransaction: false,
    ini: 'date.timezone=UTC\nmemory_limit=128M\nmax_execution_time=20\nlog_errors=0\ndisplay_errors=0',
  });
  const { FS } = await php.binary;
  for (const [file, source] of Object.entries(files)) {
    const path = '/lab/' + file;
    FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
    FS.writeFile(path, encoder.encode(source));
  }
  return { php, FS };
}

async function render(project) {
  if (
    typeof project !== 'string' ||
    !project.length ||
    project.length > limit ||
    !project.isWellFormed()
  ) {
    return { ok: false, error: 'invalid-input' };
  }
  const bytes = encoder.encode(project);
  if (bytes.length > limit) return { ok: false, error: 'invalid-input' };

  runtime ??= await openRuntime();
  const { php, FS } = runtime;
  let output = '';
  let failed = false;
  php.onoutput = ({ detail }) => {
    output += detail.join('');
  };
  php.onerror = () => {
    failed = true;
  };
  FS.writeFile('/lab/draft.json', bytes);
  try {
    // Only this packaged entry point can run. Draft data never becomes source.
    const status = await php.run("<?php require '/lab/render.php';");
    if (status !== 0 || failed || output.length > limit) throw new Error('Rendering failed.');
    const result = JSON.parse(output);
    if (result.ok === false) return { ok: false, error: result.error };
    const { html, css, enhancements } = result;
    if (
      result.ok !== true ||
      typeof html !== 'string' ||
      typeof css !== 'string' ||
      !Array.isArray(enhancements)
    ) {
      throw new Error('Invalid Producer response.');
    }
    return { ok: true, html, css, enhancements };
  } finally {
    FS.unlink('/lab/draft.json');
    php.onoutput = php.onerror = undefined;
  }
}

self.onmessage = async ({ data }) => {
  const id = data?.id;
  if (!Number.isSafeInteger(id) && !(typeof id === 'string' && id.length <= 128)) return;
  if (busy) {
    self.postMessage({ id, ok: false, error: 'busy' });
    return;
  }
  busy = true;
  try {
    self.postMessage({ id, ...(await render(data.project)) });
  } catch {
    runtime = undefined;
    self.postMessage({ id, ok: false, error: 'preview-unavailable' });
  } finally {
    busy = false;
  }
};

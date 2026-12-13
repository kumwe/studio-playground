import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { verifyProducerPin } from '../php/build.mjs';
import { sha256 } from '../release.mjs';
import { serve } from './server.mjs';

const read = (path) => readFileSync(new URL('../dist/' + path, import.meta.url));

test('Producer rejects a different release or changed Studio module at the pinned version', () => {
  const { releases, producer } = JSON.parse(read('release.json'));
  const release = releases.find(({ version }) => version === producer.studio);
  const files = JSON.parse(gunzipSync(read('php/producer.bin')));
  const prefix = 'producer/resources/studio-contract/browser/';
  const assets = new Map();
  for (const [name, value] of Object.entries(files)) {
    if (name.startsWith(prefix)) assets.set(name.slice(prefix.length), Buffer.from(value));
  }
  // Exercise the actual module served by the PHP page, even when latest has moved on.
  assets.set(release.entry, read('php/' + release.entry));
  const distribution = { ...release, files: assets, raw: assets.get('studio-assets.json') };
  assert.equal(verifyProducerPin(files, distribution).release, producer.studio);
  for (const field of [
    'archiveSha256',
    'releaseRecordSha256',
    'npmIntegrity',
    'corpusManifestDigest',
  ]) {
    assert.throws(
      () => verifyProducerPin(files, { ...distribution, [field]: 'changed' }),
      /does not match the Producer contract pin/,
      field,
    );
  }
  assets.set(release.entry, Buffer.from('changed'));
  assert.throws(() => verifyProducerPin(files, distribution), /differs from the Producer pin/);
});

test(
  'the PHP worker refuses malformed drafts then renders the exact native tour without reloading',
  { timeout: 90_000 },
  async (t) => {
    const { url, close } = await serve();
    t.after(close);
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const assets = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/producer.bin')) assets.push(request.url());
    });
    await page.goto(new URL('php/?demo=tour', url).href);
    const editor = page.locator('kumwe-studio-standalone');
    await editor.locator('button.pattern-apply').first().waitFor({ state: 'attached' });

    // Send requests directly so the editor's own import validation cannot mask a
    // broken PHP boundary. Only the built worker URL is allowed by this policy.
    const replies = await editor.evaluate(async (runtime) => {
      const project = runtime.exportProjectJson();
      const invalid = JSON.parse(project);
      delete invalid.state.blueprint.roots;
      const path = new URL('./worker.js', location.href).href;
      const policy = globalThis.trustedTypes?.createPolicy('studio-worker', {
        createScriptURL(value) {
          if (value !== path) throw new TypeError('Unexpected worker');
          return value;
        },
      });
      const worker = new Worker(policy?.createScriptURL(path) ?? path, {
        type: 'module',
      });
      const send = (id, project) =>
        new Promise((resolve, reject) => {
          worker.onmessage = (event) => resolve(event.data);
          worker.onerror = (event) => reject(new Error(event.message));
          worker.postMessage({ id, project });
        });
      try {
        return [
          await send(1, null),
          await send(2, JSON.stringify(invalid)),
          await send(3, '{"kind":"authoring-session",' + project.slice(1)),
          await send(4, project),
        ];
      } finally {
        worker.terminate();
      }
    });
    assert.deepEqual(replies.slice(0, 3), [
      { id: 1, ok: false, error: 'invalid-input' },
      { id: 2, ok: false, error: 'invalid-project' },
      { id: 3, ok: false, error: 'invalid-project' },
    ]);
    assert.equal(replies[3].id, 4);
    assert.equal(replies[3].ok, true);
    const { htmlSha256, publicStyleAsset } = JSON.parse(read('example/manifest.json'));
    assert.equal(sha256(replies[3].html), htmlSha256);
    assert.equal(sha256(replies[3].css), publicStyleAsset.contentHash);
    assert.equal(Buffer.byteLength(replies[3].css), publicStyleAsset.bytes);
    assert.deepEqual(assets, [new URL('php/producer.bin', url).href]);
  },
);

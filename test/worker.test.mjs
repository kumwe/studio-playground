import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

test(
  'the PHP worker refuses malformed drafts and renders again without reloading',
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
    await page.goto(new URL('php/', url).href);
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
    assert.equal(typeof replies[3].html, 'string');
    assert.equal(typeof replies[3].css, 'string');
    assert.deepEqual(assets, [new URL('php/producer.bin', url).href]);
  },
);

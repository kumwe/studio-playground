import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

for (const path of ['', 'latest/']) {
  test(`/${path} loads PHP on demand only for a compatible Studio release`, async (t) => {
    const { url, close } = await serve();
    t.after(close);
    const release = await (await fetch(url + 'release.json')).json();
    const version = path ? release.latest : release.version;
    const compatible = version === release.producer.studio;
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    const workers = [];
    const resources = [];
    page.on('worker', (worker) => workers.push(worker.url()));
    page.context().on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (/(?:\/worker\.js|\/producer\.bin|\.wasm)$/.test(pathname)) resources.push(pathname);
    });

    await page.goto(url + path);
    assert.equal(await page.locator('.version').textContent(), version);
    const editor = page.locator('kumwe-studio-standalone');
    const snapshot = () => editor.evaluate((runtime) => runtime.project.state);
    await editor.getByRole('tab', { name: 'Content', exact: true }).click();
    const input = editor.getByRole('textbox', { name: 'Tour title', exact: true });
    const title = 'Unsaved sunset walk in Windhoek';
    await input.fill(title);
    await input.press('Tab');
    const draft = await snapshot();
    assert.equal(draft.entry.values.title, title);
    assert.deepEqual(workers, []);
    assert.deepEqual(resources, []);
    const start = page.getByRole('button', { name: 'Start PHP preview', exact: true });
    assert.equal(await start.count(), compatible ? 1 : 0);
    if (!compatible) return;

    await start.click();
    const heading = page.frameLocator('#php-page').locator('h2');
    await heading.waitFor({ timeout: 50_000 });
    assert.equal(await heading.textContent(), title);
    assert.equal(page.url(), url + path);
    assert.ok(workers.includes(url + 'php/worker.js'));
    assert.ok(resources.some((name) => name.endsWith('.wasm')));
    await page.getByRole('button', { name: 'Stop PHP preview', exact: true }).click();
    assert.equal(await page.locator('#php-page').getAttribute('src'), null);
    assert.equal(await input.inputValue(), title);
    assert.deepEqual(await snapshot(), draft);
  });
}

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

test(
  'PHP preview follows unsaved Entry edits and restarts from the current draft',
  { timeout: 120_000 },
  async (t) => {
    const { url, close } = await serve();
    t.after(close);
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    const errors = [];
    const writes = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (request.method() !== 'GET') writes.push([request.method(), request.url()]);
    });

    await page.goto(url);
    await page.getByRole('link', { name: 'PHP demo', exact: true }).click();
    assert.equal(page.url(), new URL('php/', url).href);
    await page.locator('[data-demo=tour]').click();
    const editor = page.locator('kumwe-studio-standalone');
    const snapshot = () => editor.evaluate((runtime) => runtime.project.state);
    const start = page.getByRole('button', { name: 'Start PHP preview', exact: true });
    const stop = page.getByRole('button', { name: 'Stop PHP preview', exact: true });
    const frame = page.locator('#php-page');
    const preview = page.frameLocator('#php-page');
    const rendered = async (title) => {
      // The inert preview deliberately has no interactive accessibility tree.
      await preview.locator('h2', { hasText: title }).waitFor({ timeout: 50_000 });
      assert.equal(await preview.locator('h2').textContent(), title);
      assert.equal(await frame.getAttribute('sandbox'), '');
      assert.equal(await stop.getAttribute('aria-pressed'), 'true');
      // Verify that the browser applied the Producer's generated stylesheet.
      const stack = preview.locator('[data-studio-layout="stack"]');
      assert.equal(await stack.evaluate((element) => getComputedStyle(element).display), 'flex');
    };

    await editor.getByRole('tab', { name: 'Content', exact: true }).waitFor();
    await start.click();
    await rendered('Explore Windhoek on foot');
    const before = await snapshot();

    await editor.getByRole('tab', { name: 'Content', exact: true }).click();
    const input = editor.getByRole('textbox', { name: 'Tour title', exact: true });
    const edit = async (value) => {
      await input.fill(value);
      await input.press('Tab');
    };
    const latest = 'Ontdek Windhoek te voet – ’n stad vol stories';
    await edit('Morning walk');
    await edit(latest);
    await rendered(latest);
    const after = await snapshot();
    assert.deepEqual(after.model, before.model);
    assert.deepEqual(after.blueprint, before.blueprint);
    assert.deepEqual(after.coordinates, before.coordinates);
    assert.deepEqual(after.entry, {
      ...before.entry,
      values: { ...before.entry.values, title: latest },
    });

    await stop.click();
    assert.equal(await start.getAttribute('aria-pressed'), 'false');
    assert.equal(await frame.isHidden(), true);
    assert.equal(await frame.getAttribute('src'), null);
    assert.equal(await page.locator('#markup').textContent(), '');
    assert.equal(await input.inputValue(), latest);
    const resumed = 'Windhoek by night';
    await edit(resumed);
    assert.equal(await frame.getAttribute('src'), null);
    await start.click();
    await rendered(resumed);

    await t.test(
      'active PHP follows consecutive file imports, Start blank and Restore tour',
      async () => {
        const project = await editor.evaluate((runtime) => JSON.parse(runtime.exportProjectJson()));
        const file = editor.locator('input[type="file"][accept=".json,application/json"]');
        // Consecutive imports announce the same status, even when their contents differ.
        for (const title of ['First imported walk', 'Second imported walk']) {
          project.state.entry.values.title = title;
          await file.setInputFiles({
            name: 'walk.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(project)),
          });
          await editor.locator('.local-canvas-host h2', { hasText: title }).waitFor();
          await rendered(title);
        }

        page.once('dialog', (dialog) => dialog.accept());
        await page.locator('[data-demo=blank]').click();
        await preview.locator('main:empty').waitFor({ state: 'attached' });
        assert.deepEqual((await snapshot()).blueprint.roots, []);
        assert.equal(await stop.getAttribute('aria-pressed'), 'true');
        await page.locator('[data-demo=tour]').click();
        await rendered('Second imported walk');
        await page.getByRole('button', { name: 'Restore tour', exact: true }).click();
        await rendered(before.entry.values.title);
      },
    );

    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
  },
);

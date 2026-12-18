import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

const demos = [
  {
    path: '',
    title: 'Publish your world. Run your business. Extend everything.',
    image: 'home-hero-image',
    file: 'home-connected-design.webp',
  },
  {
    path: '?demo=studio',
    title: 'Author in context. Stay with the work.',
    image: 'studio-hero-art',
    file: 'studio-contextual-authoring-hero.webp',
  },
];

test('website demos open in Studio and preserve both content and layout changes', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  for (const demo of demos) {
    await t.test('/' + demo.path, async (step) => {
      const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
      step.after(() => page.close());
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      const editor = page.locator('#editor kumwe-studio-standalone');
      const canvas = editor.locator('.local-canvas-host .canvas-page');
      const title = (name) => canvas.getByRole('heading', { name, level: 1, exact: true });
      const image = `[data-studio-node="${demo.image}"]`;
      const first = canvas.locator(image + ':first-child');
      const last = canvas.locator(image + ':last-child');
      const state = () => editor.evaluate((element) => element.project.state);
      const files = page.getByRole('button', { name: 'Project files', exact: true });
      const button = (name) => editor.getByRole('button', { name, exact: true });

      await page.goto(url + demo.path);
      await title(demo.title).waitFor();
      await page
        .locator('header img[src*="kumwe-wordmark"]')
        .first()
        .evaluate((img) => img.decode());
      const art = last.locator('img');
      await art.evaluate((img) => img.decode());
      assert.equal(await art.evaluate((img) => img.currentSrc), url + 'brand/' + demo.file);
      const original = await state();
      assert.equal(original.entry.values.title, demo.title);

      const edited = 'A new page in Windhoek';
      await editor.getByRole('tab', { name: 'Content', exact: true }).click();
      const input = editor.getByRole('textbox', { name: 'Page title', exact: true });
      await input.fill(edited);
      await input.press('Tab');
      await editor.getByRole('tab', { name: 'Blueprint', exact: true }).click();
      await title(edited).waitFor();
      const changed = await state();
      assert.equal(changed.entry.values.title, edited);
      assert.deepEqual(changed.blueprint, original.blueprint);

      // Use the native outline command. The image and its sibling change places.
      const row = editor.locator(`button.outline-entry[data-node-id="${demo.image}"]`);
      await row.press('Alt+ArrowUp');
      await first.waitFor();
      const moved = await state();
      assert.notDeepEqual(moved.blueprint, changed.blueprint);
      assert.deepEqual(moved.entry, changed.entry);
      await button('Undo').click();
      await last.waitFor();
      assert.deepEqual((await state()).blueprint, original.blueprint);
      await button('Redo').click();
      await first.waitFor();

      await files.click();
      const pending = page.waitForEvent('download');
      await button('Download project JSON').click();
      const download = await pending;
      const buffer = await readFile(await download.path());
      const saved = JSON.parse(buffer);
      assert.deepEqual(saved.state.blueprint, moved.blueprint);
      assert.deepEqual(saved.state.entry, moved.entry);

      // Opening a fresh document proves the round trip uses the downloaded bytes.
      await page.reload();
      await title(demo.title).waitFor();
      await last.waitFor();
      await files.click();
      await editor.getByLabel('Import project JSON').setInputFiles({
        name: download.suggestedFilename(),
        mimeType: 'application/json',
        buffer,
      });
      await title(edited).waitFor();
      await first.locator('img').evaluate((img) => img.decode());
      const restored = await state();
      assert.deepEqual(restored.blueprint, saved.state.blueprint);
      assert.deepEqual(restored.entry, saved.state.entry);
      assert.deepEqual(restored.model, saved.state.model);
      assert.deepEqual(errors, []);
    });
  }
});

test('the homepage outline shows block edges and one contextual grip', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  await page.goto(url);
  const outline = page.locator('#editor aside.outline');
  const grid = outline.locator('.outline-entry[data-node-id="home-product-grid"]');
  await grid.waitFor();
  const entries = outline.locator('.outline-entry');
  const grips = outline.locator('.map-handle:visible');
  assert.equal(await grips.count(), 0);
  assert.ok(await entries.evaluateAll((rows) => rows.every((row) => {
    const style = getComputedStyle(row);
    // Section and column labels keep the same 1px space but reveal their stroke on hover.
    const label = row.matches(
      ':is([data-section="true"], [data-columns-block]) > .map-row > button, .map-row > button[aria-label]',
    );
    return style.borderTopWidth === '1px' && (label || style.borderTopColor !== 'rgba(0, 0, 0, 0)');
  })));
  const color = () => grid.evaluate((row) => getComputedStyle(row).borderTopColor);
  const idle = await color();
  await grid.hover();
  await grid.locator('.map-handle').waitFor();
  assert.equal(await grips.count(), 1);
  assert.notEqual(await color(), idle);
  await page.locator('.preview-canvas-region[data-node-id="home-product-grid"][data-hovered="true"]')
    .waitFor({ state: 'attached' });
  await page.mouse.move(0, 0);
  await grid.locator('.map-handle').waitFor({ state: 'hidden' });
  assert.equal(await color(), idle);
});

test('the home theme preserves Studio badge outlines, padding and tone colors', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  await page.goto(url + '?demo=home');
  const editor = page.locator('#editor kumwe-studio-standalone');
  const badge = editor.locator('.canvas-page [data-studio-node="home-eyebrow"] [data-studio-badge]');
  await badge.waitFor();
  assert.equal(await badge.textContent(), 'ONE CORE · EVERY SURFACE');
  const palette = await badge.evaluate((element) => {
    const style = getComputedStyle(element);
    return ['neutral', 'information', 'warning', 'success', 'error'].map((tone) =>
      style.getPropertyValue('--studio-badge-' + tone).trim(),
    );
  });
  assert.equal(new Set(palette).size, 5);
  assert.ok(palette.every((color) => /^#[a-f0-9]{6}$/i.test(color)));

  // Import the same badge with a different authored appearance. A theme reset
  // used to hide the border and remove all spacing even when the markup changed.
  await editor.evaluate((runtime) => {
    const project = JSON.parse(runtime.exportProjectJson());
    const hero = project.state.blueprint.roots[0].slots.content[0].slots.items[0];
    const eyebrow = hero.slots.items.find((node) => node.id === 'home-eyebrow');
    eyebrow.properties.appearance = 'outline';
    eyebrow.properties.tone = 'warning';
    runtime.importProjectJson(project);
  });
  await editor
    .locator('[data-studio-node="home-eyebrow"] [data-studio-badge="outline"][data-studio-tone="warning"]')
    .waitFor();
  const presentation = await badge.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      border: style.borderTopStyle,
      inset: parseFloat(style.paddingInlineStart),
      width: parseFloat(style.borderTopWidth),
    };
  });
  assert.equal(presentation.border, 'solid');
  assert.ok(presentation.inset > 0 && presentation.width >= 1);
});

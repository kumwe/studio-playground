import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

test('replace an illustration through Studio and reopen its portable reference', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1680, height: 960 } });
  const faults = [];
  page.on('pageerror', (error) => faults.push(error.message));
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(url)) faults.push(request.url());
  });
  await page.goto(url + '?demo=home');
  const editor = page.locator('kumwe-studio-standalone');
  const image = editor.locator('[data-studio-node="home-hero-image"] img');
  const replacement = 'studio-one-workspace';
  const src = new URL('brand/' + replacement + '.webp', url);
  await image.waitFor();
  assert.match(await image.getAttribute('src'), /home-connected-design\.webp$/);
  // Actual pointer input on the canvas reaches the editor's selection overlay.
  await editor.locator('rect[data-node-id="home-hero-image"]').click();
  // Newer editors show a compact selection first. Older channels keep search visible.
  const replace = editor.getByRole('button', { name: 'Replace media', exact: true });
  await replace.first().waitFor();
  if (!(await editor.getByLabel('Search media', { exact: true }).isVisible())) await replace.click();
  await editor.getByLabel('Search media', { exact: true }).fill('studio workspace');
  await editor.getByRole('button', { name: 'Search media library' }).click();
  const tile = editor.getByRole('button', { name: 'Select ' + replacement + '.webp (image)' });
  await tile.waitFor();
  const library = editor.getByRole('region', { name: 'Media library' });
  assert.equal(await library.getByRole('button', { name: /^Select / }).count(), 1);
  assert.equal(await library.getByLabel('Upload media').isDisabled(), true);
  assert.equal(
    await tile.evaluate((el) => getComputedStyle(el, '::before').backgroundImage),
    'url("' + src.href + '")',
  );
  await tile.click();
  const alternative = 'Editing a Kumwe page at the workstation';
  await editor.getByLabel('Media alternative text', { exact: true }).fill(alternative);
  const updated = editor.getByRole('img', { name: alternative, exact: true });
  await updated.waitFor();
  assert.equal(await image.getAttribute('src'), src.pathname);
  const json = await editor.evaluate((runtime) => runtime.exportProjectJson());
  const project = JSON.parse(json);
  const hero = project.state.blueprint.roots[0].slots.content[0].slots.items.find(
    (node) => node.id === 'home-hero-image',
  );
  const reference = hero.bindings.asset.source.value;
  const bytes = await (await page.request.get(src.href)).body();
  assert.equal(reference.assetId, replacement);
  assert.equal(
    reference.assetRevision,
    createHash('sha256').update(bytes).digest('hex').slice(0, 16),
  );
  assert.equal(reference.accessibility.altText, alternative);
  assert.equal(Object.hasOwn(reference, 'src'), false);
  await page.reload();
  await editor
    .locator('[data-studio-node="home-hero-image"] img[src$="home-connected-design.webp"]')
    .waitFor();
  await page.getByRole('button', { name: 'Project files', exact: true }).click();
  await editor.getByLabel('Import project JSON').setInputFiles({
    name: 'edited.json',
    mimeType: 'application/json',
    buffer: Buffer.from(json),
  });
  await updated.waitFor();
  assert.equal(await image.getAttribute('src'), src.pathname);
  assert.deepEqual(faults, []);
});

test('a new image has a visible target and guidance until the author chooses a picture', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(12000);
  await page.goto(url + '?demo=blank');
  const editor = page.locator('kumwe-studio-standalone');
  await editor.getByRole('button', { name: 'Image', exact: true }).first().click();
  const feedback = page.locator('#feedback');
  await feedback.filter({ hasText: 'choose a picture' }).waitFor();
  const block = editor.locator('.local-canvas-host [data-studio-block="image"]').first();
  const fallback = block.locator('p[role="status"]');
  await fallback.waitFor();
  // The desktop page is scaled to the available editor width.
  assert.ok(await fallback.evaluate((element) => element.offsetHeight >= 96));
  assert.ok((await fallback.boundingBox()).height >= 48);
  const id = await block.getAttribute('data-studio-node');
  await editor.locator('rect[data-node-id="' + id + '"]').first().click();
  const tile = editor.getByRole('button', { name: /^Select .*\.webp \(image\)$/ }).first();
  await tile.click();
  await block.locator('img').waitFor();
  await feedback.filter({ hasText: 'Select a block on your page' }).waitFor();
  assert.equal(await fallback.count(), 0);
});

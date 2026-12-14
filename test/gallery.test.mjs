import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

test('mobile gallery keeps drafts separate across history, reset and file imports', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 875 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const editor = page.locator('kumwe-studio-standalone');
  const card = (id) => page.locator('[data-demo="' + id + '"]');
  const selected = (id) => page.locator('[data-demo="' + id + '"][aria-current]').waitFor();
  const draft = () => editor.evaluate((element) => element.exportProjectJson());
  const load = (json) =>
    editor.getByLabel('Import project JSON').setInputFiles({
      name: 'project.json',
      mimeType: 'application/json',
      buffer: Buffer.from(json),
    });
  const report = async () => new URL(await page.locator('#report').getAttribute('href'));
  await page.goto(url + 'latest/?demo=blank&ignore=uniqueTestMarker1783');
  await selected('blank');
  const box = await card('blank').boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 875 });
    const header = editor.locator('.contextual-header');
    const size = editor.getByRole('button', { name: 'Fullscreen', exact: true });
    await size.waitFor();
    assert.ok(await header.evaluate((element) => element.scrollWidth <= element.clientWidth));
    const rect = await size.boundingBox();
    assert.ok(rect.x >= 0 && rect.x + rect.width <= width);
    const toolbar = editor.locator('.canvas-toolbar');
    assert.ok(await toolbar.evaluate((element) => element.scrollWidth <= element.clientWidth));
  }
  assert.deepEqual(JSON.parse(await draft()).state.blueprint.roots, []);
  const issue = await report();
  assert.equal(
    issue.origin + issue.pathname,
    'https://github.com/kumwe/studio-playground/issues/new',
  );
  assert.ok(issue.searchParams.get('body').includes('https://studio.kumwe.net/latest/?demo=blank'));
  assert.ok(!issue.href.includes('uniqueTestMarker1783'));

  await card('home').click();
  await selected('home');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  const home = await draft();
  const before = JSON.parse(home).state.entry.values.title;
  const title = editor.locator('.local-canvas-host h1');
  await title.waitFor();
  assert.ok((await title.boundingBox()).y < 875);
  await editor.getByRole('tab', { name: 'Content', exact: true }).click();
  const input = editor.getByRole('textbox', { name: 'Page title', exact: true });
  const edit = 'Confidential edit';
  await input.fill(edit);
  await input.press('Tab');
  await page.locator('[data-demo=home][data-changed]').waitFor();
  await card('contact').click();
  await selected('contact');
  const workshop = await draft();
  await page.goBack();
  await selected('home');
  assert.equal(JSON.parse(await draft()).state.entry.values.title, edit);
  assert.ok(!(await report()).href.includes('Confidential'));
  await page.goForward();
  await selected('contact');
  assert.equal(await draft(), workshop);
  await page.goBack();
  await selected('home');

  const reset = page.locator('#sample');
  page.once('dialog', (dialog) => dialog.dismiss());
  await reset.click();
  assert.equal(JSON.parse(await draft()).state.entry.values.title, edit);
  page.once('dialog', (dialog) => dialog.accept());
  await reset.click();
  await page.locator('[data-demo=home]:not([data-changed])').waitFor();
  assert.equal(JSON.parse(await draft()).state.entry.values.title, before);

  // Opening the form depends on the imported Model, even in the homepage slot.
  await page.locator('#files').click();
  await load(workshop);
  await page.locator('#visitor-form').click();
  await page.getByRole('form', { name: 'Workshop registration' }).waitFor();
  assert.ok(await page.locator('#php-toggle').isHidden());
  await page.locator('#visitor-form').click();
  await load(home);
  await page.locator('#visitor-form').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
});

test('the headline shortcut edits the native field and follows the current project', async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  for (const [base, width, demo, name, tag] of [
    ['/', 1366, 'home', 'Page title', 'h1'],
    ['/studio-playground/', 390, 'tour', 'Tour title', 'h2'],
  ]) {
    await t.test(base + demo, async (step) => {
      const { url, close } = await serve(base);
      step.after(close);
      const page = await browser.newPage({ viewport: { width, height: 768 } });
      step.after(() => page.close());
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(url + '?demo=' + demo);
      const editor = page.locator('kumwe-studio-standalone');
      const heading = editor.locator('.local-canvas-host ' + tag).first();
      const edit = page.getByRole('button', { name: 'Edit headline', exact: true });
      const back = page.getByRole('button', { name: 'Back to page', exact: true });
      const field = editor.getByRole('textbox', { name, exact: true });
      const state = () => editor.evaluate((el) => el.project.state);
      await heading.waitFor();
      const original = await state();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.ok((await heading.boundingBox()).y < 600);
      await edit.press('Enter');
      await field.waitFor();
      await field.evaluate((input) => {
        if (
          !input.matches(':focus') ||
          input.selectionStart !== 0 ||
          input.selectionEnd !== input.value.length
        )
          throw Error('The existing headline must be ready to replace');
      });
      const title = 'Windhoek by night';
      await page.keyboard.type(title);
      await back.click();
      await heading.waitFor();
      assert.equal(await heading.textContent(), title);
      const changed = await state();
      assert.deepEqual(changed.blueprint, original.blueprint);
      assert.deepEqual(changed.model, original.model);
      assert.equal(changed.entry.values.title, title);

      await page.locator('[data-demo=blank]').click();
      await edit.waitFor({ state: 'hidden' });
      await page.locator('[data-demo=' + demo + ']').click();
      await edit.waitFor();
      assert.equal(await heading.textContent(), title);

      // Keep the title field but remove the heading it supplies.
      const imported = await editor.evaluate((el) => JSON.parse(el.exportProjectJson()));
      imported.state.blueprint.roots = [];
      await page.locator('#files').click();
      await editor.getByLabel('Import project JSON').setInputFiles({
        name: 'without-heading.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(imported)),
      });
      await page.locator('#feedback', { hasText: 'Project imported' }).waitFor();
      await page.locator('#files').click();
      assert.ok(await edit.isHidden());
      assert.deepEqual((await state()).blueprint.roots, []);
      assert.deepEqual(errors, []);
    });
  }
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';
import { connectSite } from '../public/site-style.js';

// Exercise the host before a Studio release exposing siteStyle is available.
test('site storage is opt-in, deployment-scoped and uses the validated profile', () => {
  const base = new URL('https://test.invalid/preview/');
  const key = 'studio-playground:site-style:v1:/preview/';
  const store = new Map();
  const status = {};
  const remember = new EventTarget();
  const editor = new EventTarget();
  editor.ownerDocument = {
    createElement: () => ({}),
    head: { append: (link) => assert.equal(link.href, base.href + 'fonts/faces.css') },
    getElementById: (id) => (id === 'remember-site' ? remember : status),
    defaultView: {
      localStorage: {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => store.set(key, value),
        removeItem: (key) => store.delete(key),
      },
    },
  };
  editor.siteStyle = { header: 'This tab' };
  const page = { dataset: { demo: 'home' }, querySelector: () => ({ textContent: 'Home' }) };
  const visits = [];
  const site = connectSite(editor, base, [page], (item) => visits.push(item));
  site.showPage('home');
  assert.deepEqual(editor.sitePages, []);
  site.showPage('studio');
  assert.equal(editor.siteBaseFont, 'inter');
  assert.deepEqual(editor.siteBaseColors, { heading: '#f4f8fc', body: '#bdcada' });
  assert.deepEqual(editor.sitePages, [{ id: 'home', label: 'Home' }]);
  editor.dispatchEvent(new CustomEvent('studio-site-page', { detail: 'https://test.invalid/' }));
  editor.dispatchEvent(new CustomEvent('studio-site-page', { detail: 'home' }));
  assert.deepEqual(visits, [page]);
  const change = () =>
    editor.dispatchEvent(new CustomEvent('studio-site-style-change', { detail: 'untrusted' }));
  change();
  assert.equal(store.size, 0);
  remember.checked = true;
  remember.dispatchEvent(new Event('change'));
  assert.deepEqual(JSON.parse(store.get(key)), editor.siteStyle);
  editor.siteStyle = { header: 'Shared style' };
  change();
  assert.deepEqual(JSON.parse(store.get(key)), editor.siteStyle);
  remember.checked = false;
  remember.dispatchEvent(new Event('change'));
  assert.equal(store.size, 0);
  editor.ownerDocument.defaultView.localStorage.setItem = () => {
    throw Error('Quota exceeded');
  };
  remember.checked = true;
  remember.dispatchEvent(new Event('change'));
  assert.equal(remember.checked, false);
  assert.match(status.textContent, /Could not remember/);
  // A failed save must not revive an old copy on reload.
  store.set(key, JSON.stringify({ footer: 'Stale news' }));
  store.set('unrelated', 'other application');
  assert.equal(site.hasChanges(), true);
  site.reset();
  assert.deepEqual(editor.siteStyle, {});
  assert.equal(site.hasChanges(), false);
  assert.equal(store.has(key), false);
  assert.equal(store.get('unrelated'), 'other application');
  assert.equal(remember.checked, false);
  editor.ownerDocument.defaultView.localStorage.removeItem = () => {
    throw Error('Blocked');
  };
  editor.siteStyle = { header: 'Reset despite storage failure' };
  site.reset();
  assert.deepEqual(editor.siteStyle, {});
  assert.match(status.textContent, /could return/);
});

test('starter includes the licensed local font library', () => {
  const css = readFileSync(new URL('../dist/fonts/faces.css', import.meta.url), 'utf8');
  const notices = readFileSync(new URL('../dist/fonts/LICENSES.txt', import.meta.url), 'utf8');
  const archived = execFileSync('unzip', ['-Z1', 'dist/starter.zip'], { encoding: 'utf8' }).split(
    '\n',
  );
  assert.ok(archived.includes('fonts/LICENSES.txt'));
  assert.ok(archived.includes('fonts/faces.css'));
  const families = new Set([...css.matchAll(/font-family: '([^']+)'/g)].map((item) => item[1]));
  assert.equal(families.size, 10);
  for (const name of families)
    assert.ok(notices.toLowerCase().includes(name.toLowerCase().replace(' ', '-')));
  for (const [, path] of css.matchAll(/src: url\('\.\/([-a-z0-9]+\.woff2)'\)/g)) {
    const bytes = readFileSync(new URL('../dist/fonts/' + path, import.meta.url));
    assert.ok(archived.includes('fonts/' + path));
    assert.equal(bytes.subarray(0, 4).toString(), 'wOF2');
  }
});

test('site defaults follow the active page, keep dynamic bindings and survive only by consent', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(url + 'latest/?demo=home');
  const editor = page.locator('kumwe-studio-standalone');
  const h1 = editor.locator('.canvas-page h1').first();
  await h1.waitFor();
  const files = page.locator('#files');
  const remember = page.locator('#remember-site');
  await files.click();
  if (!(await editor.evaluate((el) => 'siteStyle' in el))) {
    assert.ok(await remember.isHidden());
    assert.deepEqual(errors, []);
    t.diagnostic('This published Studio predates site styles. Confirmed the legacy host path.');
    return;
  }

  const original = await editor.evaluate((el) => el.exportProjectJson());
  const profile = {
    typography: { h1: { default: { font: 'urbanist', color: '#99eeaa' } } },
    header: 'All examples',
    form: { radius: 23 },
  };
  await editor.evaluate((el, profile) => {
    el.siteStyle = profile;
  }, profile);
  const themed = async () => {
    await editor.locator('.canvas-page [data-studio-site] h1').first().waitFor();
    await h1.evaluate(async (element) => {
      await document.fonts.ready;
      if (!getComputedStyle(element).fontFamily.includes('Urbanist'))
        throw Error('Wrong H1 family');
      if (getComputedStyle(element).color !== 'rgb(153, 238, 170)') throw Error('Wrong H1 color');
      const fonts = await document.fonts.load('700 16px Urbanist');
      if (!fonts.length) throw Error('Urbanist unavailable');
    });
  };
  await themed();
  assert.equal(await editor.evaluate((el) => el.exportProjectJson()), original);
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  await remember.check();
  await files.click();
  // Changes from Studio update the opted-in profile without touching project data.
  await editor.locator('.site-launch [data-site-open="website"]').click();
  await page.locator('#feedback', { hasText: 'Choose Layout' }).waitFor();
  assert.match(await page.locator('#feedback').innerText(), /Menus for navigation/);
  const siteMenu = await editor.locator('.site-home').isVisible();
  await editor.locator('.site-row[data-site-open="style"]').click();
  await editor.locator('[data-site-open="typography"]').click();
  await editor.locator('.site-typography select[name="level"]').selectOption('h1');
  const role = editor.locator('.site-typography [data-role="default"]');
  await role.locator('select[name="decoration"]').selectOption('line');
  assert.equal(await editor.evaluate((el) => el.exportProjectJson()), original);
  const back = editor.locator('.site-head .panel-back');
  await back.click();
  await back.click();
  await editor.locator('[data-site-open="pages"]').click();
  const pages = editor.locator('[data-site-view="pages"]');
  assert.equal(await pages.getByRole('button', { name: 'Kumwe home' }).count(), 0);
  await page.locator('#feedback', { hasText: 'Switch examples' }).waitFor();
  if (siteMenu) {
    assert.equal(await editor.getByRole('button', { name: 'Page styles', exact: true }).count(), 0);
    await pages.getByText('This page only', { exact: true }).waitFor();
    await pages.getByRole('searchbox').fill('studio');
    assert.equal(await pages.locator('.site-row').count(), 1);
  }
  await pages.getByRole('button', { name: 'Studio page' }).click();
  await page.locator('[data-demo="studio"][aria-current]').waitFor();
  await themed();
  await editor.getByRole('tab', { name: 'Content', exact: true }).click();
  const title = editor.getByRole('textbox', { name: 'Page title', exact: true });
  await title.fill('Dynamic heading');
  await title.press('Tab');
  await editor.getByRole('tab', { name: 'Blueprint', exact: true }).click();
  await editor.locator('.canvas-page h1', { hasText: 'Dynamic heading' }).waitFor();
  await themed();
  await page.locator('[data-demo="contact"]').click();
  await page.locator('#visitor-form').click();
  const input = page.locator('.workshop-form input[type="text"]').first();
  assert.equal(await input.evaluate((el) => getComputedStyle(el).borderRadius), '23px');

  await page.goto(url);
  await themed();
  assert.equal(await editor.evaluate((el) => el.siteStyle.typography.h1.default.decoration), 'line');
  await files.click();
  assert.ok(await remember.isChecked());
  await remember.uncheck();
  await page.reload();
  await h1.waitFor();
  assert.deepEqual(await editor.evaluate((el) => el.siteStyle), {});
  assert.deepEqual(errors, []);
});

test('Reset demo clears all drafts and remembered website settings, including the shared footer', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  const editor = page.locator('kumwe-studio-standalone');
  const select = async (id) => {
    await page.locator('[data-demo=' + id + ']').click();
    await page.locator('[data-demo=' + id + '][aria-current]').waitFor();
  };
  await page.locator('[data-demo=home][aria-current]').waitFor();
  if (!(await editor.evaluate((el) => 'siteStyle' in el))) {
    t.diagnostic('This published Studio predates site styles.');
    return;
  }

  const project = () => editor.evaluate((el) => el.exportProjectJson());
  const original = await project();
  await editor.locator('.site-launch [data-site-open=website]').click();
  await editor.locator('.site-panel [data-site-open=layout]').click();
  await page.locator('#feedback', { hasText: 'Open either one to edit it' }).waitFor();
  const openFooter = editor.locator('.site-panel [data-site-open=footerStyle]');
  const direct = (await openFooter.getAttribute('data-build-region')) === 'footer';
  await openFooter.click();
  const builder = editor.locator('[data-build-region=footer]');
  const footer = editor.locator('footer[data-studio-bar]');
  if (direct || (await builder.count())) {
    // The previous block builder opens via a second button in the appearance panel.
    if (!direct) await builder.click();
    const region = editor.locator('kumwe-studio[data-site-region=footer]');
    await region.waitFor();
    await page.locator('#feedback', { hasText: 'Arrange blocks in the footer' }).waitFor();
    const theme = (target) =>
      target.evaluate((el) => getComputedStyle(el).getPropertyValue('--studio-primary'));
    const pageBuilder = editor.locator('kumwe-studio:not([data-site-region])');
    assert.equal(await theme(region), await theme(pageBuilder));
    if (direct) {
      assert.match(await page.locator('#feedback').innerText(), /Add blocks/);
      await region.getByRole('button', { name: 'Add blocks', exact: true }).waitFor();
      await region.getByRole('button', { name: 'Menus', exact: true }).click();
      await page.locator('#feedback', { hasText: 'Add links' }).waitFor();
      await region.getByRole('button', { name: 'Back to Footer', exact: true }).click();
      await region.getByRole('button', { name: 'Appearance', exact: true }).click();
      await page.locator('#feedback', { hasText: 'shared footer' }).waitFor();
      await region.getByRole('button', { name: 'Back to Footer', exact: true }).click();
      await page.locator('#feedback', { hasText: 'Arrange blocks in the footer' }).waitFor();
      await region.getByRole('button', { name: 'Start with 2 columns', exact: true }).click();
    } else {
      await region.locator('button.pattern-apply[data-pattern-id="studio.pattern/hero"]').click();
    }
    await region.locator('.canvas-page [data-studio-node]').first().waitFor();
    await editor.locator('[data-region-done]').click();
    await footer.locator('[data-studio-region-node]').first().waitFor();
    assert.ok(await editor.evaluate((el) => el.siteStyle.footerBlocks?.length > 0));
    await page.locator('#feedback', { hasText: 'shared' }).waitFor();
  } else {
    // The previous release supports text footers and shared typography.
    await editor.evaluate((el) => {
      el.siteStyle = { footer: 'Shared across pages' };
    });
  }
  await footer.waitFor();
  const design = await editor.evaluate((el) => el.siteStyle);
  assert.equal(await project(), original);
  await page.locator('#files').click();
  const remember = page.locator('#remember-site');
  await remember.check();
  await page.evaluate(() => localStorage.setItem('unrelated', 'untouched'));
  await page.reload();
  await page.locator('[data-demo=home][aria-current]').waitFor();
  await footer.waitFor();
  assert.deepEqual(await editor.evaluate((el) => el.siteStyle), design);

  // A different draft is dirty while the active example has no edits of its own.
  await editor.getByRole('tab', { name: 'Content', exact: true }).click();
  const title = editor.getByRole('textbox', { name: 'Page title', exact: true });
  await title.fill('Previous draft');
  await title.press('Tab');
  await page.locator('[data-demo=home][data-changed]').waitFor();
  await select('contact');
  await footer.waitFor();
  if (design.footerBlocks) await footer.locator('[data-studio-region-node]').first().waitFor();
  assert.deepEqual(await editor.evaluate((el) => el.siteStyle), design);
  await page.locator('#visitor-form').click();
  const form = page.getByRole('form', { name: 'Workshop registration' });
  await form.waitFor();
  const reset = page.getByRole('button', { name: 'Reset demo', exact: true });
  let prompt;
  page.once('dialog', (dialog) => {
    prompt = dialog.message();
    return dialog.dismiss();
  });
  await reset.click();
  assert.match(prompt, /all examples/i);
  assert.match(prompt, /shared design/i);
  assert.ok(await form.isVisible());
  assert.deepEqual(await editor.evaluate((el) => el.siteStyle), design);
  assert.ok(await remember.isChecked());
  page.once('dialog', (dialog) => dialog.accept());
  await reset.click();
  await form.waitFor({ state: 'detached' });
  await footer.waitFor({ state: 'detached' });
  assert.deepEqual(await editor.evaluate((el) => el.siteStyle), {});
  assert.equal(await remember.isChecked(), false);
  assert.equal(await page.locator('[data-demo][data-changed]').count(), 0);
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), { unrelated: 'untouched' });
  await page.goBack();
  await page.locator('[data-demo=home][aria-current]').waitFor();
  assert.equal(await project(), original);
  await editor.locator('.site-launch [data-site-open=website]').click();
  assert.ok(await editor.locator('.site-history button').first().isDisabled());
  await page.reload();
  await page.locator('[data-demo=home][aria-current]').waitFor();
  assert.deepEqual(await editor.evaluate((el) => el.siteStyle), {});
  assert.deepEqual(errors, []);
});

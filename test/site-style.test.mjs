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
  const updateSitePages = connectSite(editor, base, [page], (item) => visits.push(item));
  updateSitePages('home');
  assert.deepEqual(editor.sitePages, []);
  updateSitePages('studio');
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
  await pages.getByRole('button', { name: 'Studio page' }).click();
  await page.locator('[data-demo="studio"][aria-current]').waitFor();
  await themed();
  await page.locator('#headline').click();
  const title = editor.getByRole('textbox', { name: 'Page title', exact: true });
  await title.fill('Dynamic heading');
  await title.press('Tab');
  await page.locator('#headline').click();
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

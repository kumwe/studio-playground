import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

test('release channels and their extracted starters run the advertised Studio bundle', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const release = await (await page.request.get(new URL('release.json', url).href)).json();
  assert.equal(release.version, release.stable ?? release.latest);

  const editor = page.locator('kumwe-studio-standalone');
  const heading = editor.locator('.local-canvas-host').getByRole('heading', {
    name: 'Explore Windhoek on foot',
    exact: true,
  });
  const checkPage = async (entry, starter = false) => {
    if (starter) await heading.waitFor();
    else
      await editor
        .getByRole('heading', {
          level: 1,
          name: 'Publish your world. Run your business. Extend everything.',
          exact: true,
        })
        .waitFor();
    // A version label alone cannot detect a channel importing the default bundle by mistake.
    const modules = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map(({ name }) => name)
        .filter((name) => name.includes('/studio-browser-')),
    );
    assert.deepEqual(modules, [new URL(entry, page.url()).href]);
  };

  await page.goto(url);
  assert.equal(await page.locator('.version').innerText(), release.version);
  const channels = [['Latest', release.latest]];
  if (release.stable) channels.push(['Stable', release.stable]);
  else {
    assert.equal(await page.getByRole('link', { name: /^Stable/ }).count(), 0);
    await page.getByText('Stable pending', { exact: true }).waitFor();
  }

  for (const [channel, version] of channels) {
    const { entry } = release.releases.find((item) => item.version === version);
    const target = new URL(channel.toLowerCase() + '/', url);
    const link = page.getByRole('link', { name: channel + ' ' + version, exact: true });
    await link.click();
    assert.equal(page.url(), target.href);
    assert.equal(await link.getAttribute('aria-current'), 'page');
    assert.equal(await page.locator('.version').innerText(), version);
    await checkPage(entry);

    const pending = page.waitForEvent('download');
    await page.getByRole('link', { name: /Download starter/ }).click();
    const archive = await pending;
    assert.equal(archive.url(), new URL('starter.zip', target).href);
    const root = mkdtempSync(join(tmpdir(), 'studio-starter-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    execFileSync('unzip', ['-q', await archive.path(), '-d', root]);

    // Use a separate origin and subdirectory so the playground cannot supply missing files.
    const starter = await serve('/my-app/', root);
    t.after(starter.close);
    await page.goto(starter.url);
    assert.equal(await page.title(), 'Kumwe Studio ' + version);
    await checkPage(entry, true);
    const sample = readFileSync(join(root, 'tour.json'), 'utf8');
    assert.equal(await editor.evaluate((element) => element.exportProjectJson()), sample);
    await editor.getByRole('tab', { name: 'Content', exact: true }).click();
    const title = editor.getByRole('textbox', { name: 'Tour title', exact: true });
    await title.fill('Windhoek by night');
    await title.press('Tab');
    await editor.getByRole('tab', { name: 'Blueprint', exact: true }).click();
    await editor.locator('.local-canvas-host h2', { hasText: 'Windhoek by night' }).waitFor();
    await editor.getByLabel('Import project JSON').setInputFiles(join(root, 'tour.json'));
    await heading.waitFor();
    assert.equal(await editor.evaluate((element) => element.exportProjectJson()), sample);
    await page.goto(url);
  }
  assert.deepEqual(errors, []);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { media } from '../brand.mjs';
import { sha256 } from '../release.mjs';
import { serve } from './server.mjs';

test(
  'the Studio page keeps the same six illustrations in the canvas and isolated PHP preview',
  { timeout: 155_000 },
  async (t) => {
    const { url, close } = await serve();
    t.after(close);
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (r.url().startsWith('http') && !r.url().startsWith(url)) errors.push(r.url());
    });

    // This editor stays on Producer's exact Studio release when Latest advances.
    await page.goto(url + 'php/?demo=studio');
    const images = Object.entries(media)
      .filter(([id]) => id.startsWith('studio-'))
      .map(([, asset]) => asset);
    assert.equal(images.length, 6);
    const host = page.locator('#editor .local-canvas-host');
    const canvas = host.locator('img');
    await canvas.nth(5).waitFor({ state: 'attached', timeout: 60_000 });
    assert.ok(
      await host.evaluate((el) =>
        el.shadowRoot.adoptedStyleSheets.some((sheet) => sheet.cssRules.length > 0),
      ),
    );
    const actual = await canvas.evaluateAll((items) => items.map((img) => img.src));
    assert.deepEqual(actual.sort(), images.map(({ src }) => url + src).sort());
    for (const image of await canvas.all()) {
      await image.scrollIntoViewIfNeeded();
      await image.evaluate((img) => img.decode());
    }

    await page.locator('#php-toggle').click();
    const frame = page.frameLocator('#php-page');
    const rendered = frame.locator('img');
    await rendered.nth(5).waitFor({ state: 'attached', timeout: 50_000 });
    assert.equal(await page.locator('#php-page').getAttribute('sandbox'), '');
    assert.equal(await frame.locator('script').count(), 0);
    assert.equal(
      await frame
        .locator('[data-studio-layout="stack"]')
        .first()
        .evaluate((el) => getComputedStyle(el).display),
      'flex',
    );
    // Verify the actual embedded bytes, including the cover, rather than just matching six placeholders.
    const expected = images.map(({ src }) =>
      sha256(readFileSync(new URL('../dist/' + src, import.meta.url))),
    );
    const seen = [];
    for (const image of await rendered.all()) {
      await image.scrollIntoViewIfNeeded();
      const src = await image.evaluate(async (img) => {
        await img.decode();
        return img.currentSrc;
      });
      const prefix = 'data:image/webp;base64,';
      assert.ok(src.startsWith(prefix), 'The sandbox must use bundled WebP bytes.');
      seen.push(sha256(Buffer.from(src.slice(prefix.length), 'base64')));
    }
    assert.deepEqual(seen.sort(), expected.sort());
    assert.deepEqual(errors, []);
  },
);

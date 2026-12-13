import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

for (const [base, width] of [
  ['/', 390],
  ['/studio-playground/', 1280],
]) {
  test('guides and public page work without JavaScript at ' + base, async (t) => {
    const { url, close } = await serve(base);
    t.after(close);
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({
      javaScriptEnabled: false,
      viewport: { width, height: 900 },
    });
    page.setDefaultTimeout(8000);
    const href = (path) => new URL(path, url).href;
    const errors = [];
    page.on('requestfailed', (request) => errors.push(request.url()));
    page.on('response', (response) => {
      if (!response.ok()) errors.push([response.status(), response.url()]);
    });
    // A static reader should never need the editor, worker, PHP or a remote origin.
    await page.route('**/*', (route) => {
      const request = route.request();
      return request.url().startsWith(url) &&
        request.method() === 'GET' &&
        ['document', 'image', 'stylesheet'].includes(request.resourceType())
        ? route.continue()
        : route.abort();
    });

    const get = async (path) => {
      const response = await page.request.get(href(path));
      assert.equal(response.status(), 200, path);
      return response;
    };
    const links = async (selector, paths) => {
      const targets = await page
        .locator(selector + ' a')
        .evaluateAll((a) => a.map((el) => el.href));
      for (const path of paths)
        assert.ok(targets.includes(href(path)), selector + ' needs ' + path);
    };
    const checkStaticPage = async () => {
      assert.equal(await page.locator('script, link[rel="modulepreload"]').count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    };

    const { guides, version } = await (await get('guides.json')).json();
    assert.equal(version, (await (await get('release.json')).json()).version);
    const agentGuide = await (await get('agents.md')).text();
    assert.ok(agentGuide.includes('](https://studio.kumwe.net/)'));
    const inventory = href('demos.json');
    const { examples } = await (await get('demos.json')).json();
    assert.deepEqual(
      examples.map((demo) => new URL(demo.href, inventory).href),
      ['home', 'contact', 'studio', 'tour', 'blank'].map((id) => href('?demo=' + id)),
    );
    const tour = await (await get('tour.json')).json();
    assert.ok((await (await get('licenses.txt')).text()).includes('Studio ' + version));
    for (const slug of ['try', 'integrate', 'publish', 'live-draft']) {
      assert.ok(
        guides.some((guide) => guide.page === 'guides/' + slug + '/'),
        slug,
      );
    }

    for (const guide of guides) {
      await page.goto(href(guide.page));
      await checkStaticPage();
      assert.equal(await page.evaluate(() => document.styleSheets[0]?.href), href('site.css'));
      await links('nav[aria-label="Playground"]', ['', 'php/', ...guides.map((item) => item.page)]);
      await links('nav[aria-label="Guide resources"]', [
        guide.markdown,
        'starter.zip',
        'tour.json',
        'example/',
      ]);
      await links('footer', ['agents.md', 'release.json', 'licenses.txt', 'example/']);
      assert.equal(await page.locator('nav [aria-current="page"]').innerText(), guide.title);
      assert.ok(agentGuide.includes('](' + guide.markdown + ')'));
      const markdown = await (await get(guide.markdown)).text();
      assert.equal(markdown.split('\n')[0], '# ' + (await page.locator('article h1').innerText()));
      const sections = page.locator('article h2');
      const contents = page.locator('nav[aria-label="On this page"] a');
      assert.ok((await sections.count()) > 0);
      assert.deepEqual(await contents.allTextContents(), await sections.allTextContents());
      await contents.first().click();
      assert.equal(
        await page.locator('article h2:target').innerText(),
        await contents.first().innerText(),
      );
    }

    await page.getByRole('link', { name: /Public example/ }).click();
    assert.equal(page.url(), href('example/'));
    await checkStaticPage();
    assert.equal(await page.locator('main h2').first().innerText(), tour.state.entry.values.title);
    const { htmlSha256, publicStyleAsset: style } = await (
      await get('example/manifest.json')
    ).json();
    const fragment = await page
      .locator('[data-studio-block="section"]')
      .evaluate((node) => node.outerHTML);
    assert.equal(createHash('sha256').update(fragment).digest('hex'), htmlSha256);
    const css = await (await get('example/' + style.path)).body();
    assert.equal(css.length, style.bytes);
    const digest = createHash('sha256').update(css).digest();
    assert.equal(digest.toString('hex'), style.contentHash);
    assert.equal('sha256-' + digest.toString('base64'), style.integrity);
    assert.equal(await page.locator('link[integrity]').getAttribute('href'), style.path);
    assert.equal(await page.locator('link[integrity]').getAttribute('integrity'), style.integrity);
    const stack = page.locator('[data-studio-layout="stack"]');
    assert.equal(await stack.evaluate((node) => getComputedStyle(node).display), 'flex');
    await page.getByRole('link', { name: /View the route/ }).click();
    assert.equal(page.url(), href('example/#route'));
    assert.equal(await page.locator('#route:target ol li').count(), 3);
    await links('header', ['']);
    assert.deepEqual(errors, []);
  });
}

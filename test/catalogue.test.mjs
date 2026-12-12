import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

test('the released palette renders and reopens every block and pattern', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const release = await (await fetch(url + 'release.json')).json();
  const channels = [['', release.version]];
  if (release.latest !== release.version) channels.push(['latest/', release.latest]);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  for (const [path, version] of channels) {
    await t.test(`/${path} Studio ${version}`, async (channel) => {
      const { entry } = release.releases.find((item) => item.version === version);
      const assets = new URL('../dist/' + path + 'assets/', import.meta.url);
      const modules = readdirSync(assets).filter((name) =>
        /^studio-browser-[a-f0-9]{16}\.min\.js$/.test(name),
      );
      assert.deepEqual(modules.map((name) => 'assets/' + name), [entry]);
      const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
      channel.after(() => page.close());
      await checkCatalogue(page, url + path, entry);
    });
  }
});

async function checkCatalogue(page, url, entry) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  const editor = page.locator('kumwe-studio-standalone');
  await editor.locator('button.pattern-apply').first().waitFor({ state: 'attached' });
  const counts = await editor.evaluate(
    async (runtime, entry) => {
      const studio = await import(entry);
      const blank = studio.createStudioStandaloneProject();
      const settle = async () => {
        await runtime.updateComplete;
        const context = runtime.contextualElement;
        await context.updateComplete;
        await context.authoringReady;
        const shell = context.blueprintElement;
        await shell.updateComplete;
        await shell.canvasReady;
        return shell.shadowRoot;
      };
      const blocks = studio.createCoreProductionBlockDefinitions();
      const patterns = studio.createCoreProductionPatterns();
      const check = async (id, pattern) => {
        runtime.importProjectJson(blank);
        const palette = await settle();
        const attribute = pattern ? 'data-pattern-id' : 'data-block-type';
        const button = palette.querySelector(`button[${attribute}="${id}"]`);
        if (!button || button.disabled) throw new Error(`Cannot insert ${id}`);
        button.click();
        await settle();
        const json = runtime.exportProjectJson();
        const original = JSON.parse(json).state;
        const root = original.blueprint.roots[0];
        const inserted = pattern ? root?.extensions?.['studio.pattern/source']?.id : root?.type;
        if (inserted !== id) throw new Error(`Wrong insertion for ${id}`);
        runtime.importProjectJson(blank);
        await settle();
        runtime.importProjectJson(json);
        const surface = await settle();
        const canvas = surface.querySelector('.local-canvas-host').shadowRoot;
        if (
          !surface.querySelector('[data-local-canvas-state="current"]') ||
          !canvas.querySelector(`[data-studio-node="${root.id}"]`)
        ) {
          throw new Error(`Reopened canvas is missing ${id}`);
        }
        const reopened = runtime.exportProjectJson();
        if (pattern && json !== reopened) throw new Error(`Pattern changed on reopen: ${id}`);
        // Incomplete blocks may report validation warnings. Compare the authored artifacts.
        const restored = JSON.parse(reopened).state;
        for (const key of ['model', 'blueprint', 'entry']) {
          if (JSON.stringify(original[key]) !== JSON.stringify(restored[key])) {
            throw new Error(`${key} changed on reopen: ${id}`);
          }
        }
      };
      for (const { id } of patterns) await check(id, true);
      for (const { type } of blocks) await check(type, false);
      return { blocks: blocks.length, patterns: patterns.length };
    },
    new URL(entry, url).href,
  );
  assert.ok(counts.blocks >= 45);
  assert.ok(counts.patterns >= 10);
  assert.deepEqual(errors, []);
}

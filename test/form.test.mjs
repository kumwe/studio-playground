import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './server.mjs';

test('workshop host derives the form from Studio and keeps visitor input out of the draft', async (t) => {
  const { url, close } = await serve();
  t.after(close);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    timezoneId: 'Africa/Windhoek',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const requests = [];
  page.on('request', (request) => requests.push([request.method(), request.url()]));
  await page.goto(url + '?demo=contact');
  const editor = page.locator('kumwe-studio-standalone');
  const snapshot = () => editor.evaluate((runtime) => runtime.exportProjectJson());
  // Use Studio itself to add a visitor field and change the page copy.
  await editor.getByRole('tab', { name: 'Model', exact: true }).click();
  const builder = editor.locator('form.model-field-form');
  await builder.locator('[name=id]').fill('organisation');
  await builder.locator('[name=label]').fill('Organisation');
  await builder.locator('[name=kind]').selectOption('string');
  await builder.locator('[type=submit]').click();
  await editor.getByRole('tab', { name: 'Content', exact: true }).click();
  const title = editor.getByRole('textbox', { name: 'Workshop title', exact: true });
  await title.fill('Build a page in Windhoek');
  await title.press('Tab');
  const draft = await snapshot();
  const preview = page.locator('#form-view');
  await page.locator('#visitor-form').click();
  await preview.getByRole('heading', { name: 'Build a page in Windhoek' }).waitFor();
  const form = preview.getByRole('form');
  await form.getByRole('textbox', { name: 'Organisation' }).waitFor();
  const check = form.getByRole('button', { name: 'Check my registration' });
  const status = form.getByRole('status');
  const email = form.getByLabel('Email address', { exact: false });
  const seats = form.getByRole('spinbutton');
  await check.click();
  assert.match(await status.textContent(), /Full name/);
  await form.getByRole('button', { name: 'Use sample details' }).click();
  assert.equal(await email.inputValue(), 'maya@example.com');
  assert.equal(await form.getByRole('combobox').inputValue(), 'layout');
  await email.fill('not-an-address');
  await check.click();
  assert.match(await status.textContent(), /Email address/);
  await email.fill('visitor@example.org');
  await seats.fill('7');
  await check.click();
  assert.match(await status.textContent(), /Places/);
  await seats.fill('2');
  await check.click();
  assert.match(await status.textContent(), /check passed/);
  assert.equal(await email.inputValue(), '');
  assert.equal(await snapshot(), draft);

  // Supply typed Entry values, including an explicit false and an instant.
  async function showExtendedWorkshop(required) {
    await page.locator('#visitor-form').click();
    await editor.evaluate(
      async (runtime, { draft, required }) => {
        const project = JSON.parse(draft);
        const { model, entry } = project.state;
        function add(id, label, kind, required) {
          model.fields.push({
            id,
            kind,
            required,
            cardinality: 'one',
            localized: false,
            label: { key: 'workshop.local/' + id, defaultMessage: label },
          });
        }
        add('laptop', 'Bringing a laptop?', 'boolean', true);
        add('arrival', 'Arrival time', 'date-time', false);
        add('distance', 'Travel distance', 'decimal', required);
        entry.values.laptop = false;
        entry.values.arrival = '2026-12-13T10:00:30Z';
        runtime.importProjectJson(project);
        await runtime.updateComplete;
        await runtime.contextualElement.updateComplete;
        await runtime.contextualElement.authoringReady;
      },
      { draft, required },
    );
    await page.locator('#visitor-form').click();
  }

  await showExtendedWorkshop(false);
  assert.match(await form.innerText(), /Optional fields omitted.*Travel distance/);
  assert.ok(await check.isEnabled());
  await form.getByRole('button', { name: 'Use sample details' }).click();
  const laptop = form.getByLabel('Bringing a laptop?');
  assert.equal(await laptop.inputValue(), 'false');
  assert.equal(await form.getByLabel('Arrival time').inputValue(), '2026-12-13T12:00:30');
  await laptop.selectOption('');
  await check.click();
  assert.match(await status.textContent(), /Bringing a laptop/);
  await laptop.selectOption('false');
  await check.click();
  assert.match(await status.textContent(), /check passed/);
  await showExtendedWorkshop(true);
  assert.match(await form.innerText(), /cannot validate these required fields.*Travel distance/);
  assert.ok(await check.isDisabled());

  assert.ok(
    requests.every(
      ([method, address]) =>
        method === 'GET' && address.startsWith(url) && !address.includes('visitor%40'),
    ),
  );
  assert.deepEqual(errors, []);
});

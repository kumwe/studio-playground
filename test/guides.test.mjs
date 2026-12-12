import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { marked } from 'marked';
import { chromium } from 'playwright';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

// Reuse the released editor's session shape so this test needs no checkout or separate schema fixture.
// The test server grants no authority and always refuses the first configured operation.
function refusedDeployment(session, release) {
  const operations = [
    'studio.operation/authoring.resolve-target',
    'studio.operation/authoring.start',
  ];
  session.hostCapabilities.ports = [{ id: 'studio.port/authoring', version: '1.0.0', operations }];
  session.permissions = operations;
  return {
    kind: 'studio-deployment',
    mount: '#studio',
    release,
    launch: {
      targetId: 'guide.example/page',
      intent: 'create',
      resourceContext: session.resourceContext,
      start: { kind: 'blank' },
      initialPresentation: 'inline',
    },
    session,
    transport: {
      kind: 'http',
      routing: { kind: 'single-endpoint', endpoint: '/host' },
      authentication: {
        kind: 'same-origin-session',
        credentials: 'same-origin',
        csrf: { headerName: 'X-CSRF-Token', token: 'guide-test' },
      },
    },
  };
}

test('the integration guide reopens a local project and preserves a hosted refusal', async (t) => {
  const snippets = marked
    .lexer(read('guides/integrate.md'))
    .filter((block) => block.type === 'code');
  const html = snippets.find((block) => block.lang === 'html').text;
  const [local, hosted] = snippets.filter((block) => block.lang === 'js');
  const { version, corpusManifestDigest } = JSON.parse(read('dist/release.json'));
  const bundles = readdirSync(new URL('../dist/assets/', import.meta.url)).filter((file) =>
    /^studio-browser-[a-f0-9]{16}\.min\.js$/.test(file),
  );
  assert.equal(bundles.length, 1);
  const entry = '/assets/' + bundles[0];
  const browserSource = read('dist' + entry);
  const map = JSON.stringify({ imports: { '@kumwe/studio': entry } });
  let configuration = '';
  const requests = [];
  const server = createServer((request, response) => {
    const send = (mime, body, status = 200) =>
      response.writeHead(status, { 'Content-Type': mime, 'Cache-Control': 'no-store' }).end(body);
    if (request.url === entry) return send('text/javascript', browserSource);
    if (request.url === '/editor.js')
      return send('text/javascript', configuration ? hosted.text : local.text);
    if (request.url === '/')
      return send(
        'text/html',
        `<!doctype html><script type="importmap">${map}</script>${html}${configuration}`,
      );
    if (request.url !== '/host') return send('text/plain', '', 404);
    requests.push([request.method, request.headers['x-studio-operation']]);
    send(
      'application/json',
      JSON.stringify({
        contractVersion: '0.1-draft',
        kind: 'host-error',
        category: 'forbidden',
        retryable: false,
        message: {
          key: 'guide.example/denied',
          defaultMessage: 'Access denied by the guide host.',
        },
      }),
      403,
    );
  });
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => errors.push(request.url()));
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );

  await page.goto(origin);
  const editor = page.locator('kumwe-studio-standalone');
  await editor.locator('[data-pattern-id="studio.pattern/hero"]').click();
  const heading = editor.locator('.local-canvas-host').getByRole('heading').first();
  const title = await heading.innerText();
  const downloading = page.waitForEvent('download');
  await editor.getByRole('button', { name: 'Download project JSON' }).click();
  const project = await (await downloading).path();
  await page.reload();
  await editor.getByLabel('Import project JSON').setInputFiles(project);
  assert.equal(await heading.innerText(), title);
  assert.equal(
    await editor.evaluate((element) => element.exportProjectJson()),
    readFileSync(project, 'utf8'),
  );
  assert.deepEqual(requests, []);

  const session = await editor.evaluate(
    (element) => element.contextualElement.configuration.session,
  );
  const deployment = refusedDeployment(session, { version, corpusManifestDigest });
  configuration = `<script id="article-config" type="application/json">${JSON.stringify(deployment).replaceAll('<', '\\u003C')}</script>`;
  await page.reload();
  await page.getByRole('alert').getByText('Access denied by the guide host.').waitFor();
  assert.deepEqual(requests, [['POST', 'authoring/resolve-target']]);
  assert.equal(await editor.count(), 0);
  assert.deepEqual(errors, []);
});

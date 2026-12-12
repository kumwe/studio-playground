import assert from 'node:assert/strict';
import { test } from 'node:test';
import { needsDeployment } from '../changed.mjs';

const project = 'https://kumwe.github.io/studio-playground/release.json';
const domain = 'https://studio.kumwe.net/release.json';
const selected = { primary: { version: '1.0.0' }, latest: { version: '1.1.0-beta.2' } };
const current = { version: '1.0.0', latest: '1.1.0-beta.2' };

test('the Pages project works before the custom domain is available', async () => {
  const calls = [];
  const changed = await needsDeployment(selected, async (url, options) => {
    calls.push(url);
    assert.equal(options.redirect, 'manual');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.headers, undefined);
    return Response.json(current);
  });
  assert.equal(changed, false);
  assert.deepEqual(calls, [project]);
});

test('check both the default and latest editor versions', async () => {
  for (const live of [
    { ...current, version: '0.9.0' },
    { ...current, latest: '1.1.0-beta.1' },
  ]) {
    assert.equal(await needsDeployment(selected, async () => Response.json(live)), true);
  }
});

test('redirects, DNS errors, and invalid project records use only the known alternate domain', async () => {
  for (const first of [
    () => Response.redirect('https://example.org/unrelated', 301),
    () => {
      throw new TypeError('DNS lookup failed');
    },
    () => new Response(null, { status: 404 }),
    () => new Response('<!doctype html>'),
    () => Response.json({ version: '1.0.0' }),
    () => Response.json({ version: '1.0.0', latest: '0.9.0' }),
  ]) {
    const calls = [];
    const changed = await needsDeployment(selected, async (url) => {
      calls.push(url);
      return url === project ? first() : Response.json(current);
    });
    assert.equal(changed, false);
    assert.deepEqual(calls, [project, domain]);
  }
});

test('a verified update on the custom domain still triggers a build', async () => {
  const changed = await needsDeployment(selected, async (url) =>
    url === project ? Response.redirect(domain) : Response.json({ ...current, latest: '1.0.0' }),
  );
  assert.equal(changed, true);
});

test('an outage or invalid record cannot trigger a scheduled deployment', async () => {
  for (const request of [
    async () => {
      throw new TypeError('DNS lookup failed');
    },
    async () => new Response(null, { status: 503 }),
    async () => Response.json({ version: 'bad', latest: 'bad' }),
  ]) {
    await assert.rejects(needsDeployment(selected, request), (error) => {
      assert.ok(error instanceof AggregateError);
      assert.equal(error.errors.length, 2);
      assert.match(error.message, /deployment skipped/);
      return true;
    });
  }
});

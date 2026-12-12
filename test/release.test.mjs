import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectReleases } from '../release.mjs';

function release(version, overrides = {}) {
  return {
    tag_name: `studio-v${version}`,
    draft: false,
    prerelease: version.includes('-'),
    published_at: '2026-12-12T15:49:00Z',
    assets: [{ name: `studio-browser-${version}.tar` }],
    ...overrides,
  };
}

test('the highest beta is the default before stable, regardless of publication order', () => {
  const current = release('0.1.0-beta.14');
  const { stable, latest, primary } = selectReleases([
    release('0.1.0-beta.9', { published_at: '2026-12-13T00:00:00Z' }),
    current,
    release('0.1.0-beta.13'),
  ]);
  assert.equal(stable, undefined);
  assert.deepEqual(latest, { version: '0.1.0-beta.14', channel: 'beta', assets: current.assets });
  assert.deepEqual(primary, latest);
});

test('a published RC outranks a beta of the same version, except for the quarantined RC', () => {
  const beta = release('0.1.0-beta.14');
  const quarantine = release('0.1.0-rc.1');
  assert.equal(selectReleases([quarantine, beta]).latest.version, '0.1.0-beta.14');
  assert.equal(selectReleases([release('0.2.0-rc.1')]).latest.version, '0.2.0-rc.1');
  const rc = release('0.1.0-rc.2');
  const { stable, latest, primary } = selectReleases([beta, rc, quarantine]);
  assert.equal(stable, undefined);
  assert.deepEqual(latest, { version: '0.1.0-rc.2', channel: 'rc', assets: rc.assets });
  assert.deepEqual(primary, latest);
});

test('stable remains the default when a later prerelease is available', () => {
  const current = release('1.10.0');
  const preview = release('1.11.0-beta.1');
  const { stable, latest, primary } = selectReleases([preview, release('1.9.9'), current]);
  assert.deepEqual(stable, { version: '1.10.0', channel: 'stable', assets: current.assets });
  assert.deepEqual(primary, stable);
  assert.deepEqual(latest, { version: '1.11.0-beta.1', channel: 'beta', assets: preview.assets });
});

test('a stable release supersedes the RC of the same version on both tracks', () => {
  const { stable, latest, primary } = selectReleases([release('2.0.0-rc.2'), release('2.0.0')]);
  assert.equal(stable.version, '2.0.0');
  assert.deepEqual(latest, stable);
  assert.deepEqual(primary, stable);
});

test('only published Studio family tags with matching release metadata qualify', () => {
  const invalid = [
    release('0.1.0-rc.1'),
    release('3.0.0', { draft: true }),
    release('3.0.0', { published_at: null }),
    release('3.0.0', { prerelease: true }),
    release('3.0.0-beta.1', { prerelease: false }),
    release('3.0.0-rc.2', { prerelease: false }),
    release('3.0.0', { tag_name: '@kumwe/studio@3.0.0' }),
    release('3.0.0', { tag_name: 'v3.0.0' }),
    release('3.0.0-alpha.1'),
    release('3.0.0-beta.01'),
    release('3.0.0-beta.1+build'),
    release('3.0.0-rc.2-extra'),
    release('3.0.0+build'),
  ];
  assert.throws(() => selectReleases([]));
  for (const item of invalid) {
    assert.throws(() => selectReleases([item]), `Unexpected release: ${item.tag_name}`);
  }
  const valid = release('1.0.0');
  assert.deepEqual(selectReleases([...invalid, valid]), selectReleases([valid]));
});

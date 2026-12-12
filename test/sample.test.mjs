import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createTour } from '../sample.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = read('examples/public/tour.json');
const release = JSON.parse(read('dist/release.json'));
// The PHP lab retains the original Studio version while the default and latest tracks advance.
const { entry, version } = release.releases.find(
  (item) => item.version === release.producer.studio,
);
const pinned = {
  version,
  entry,
  files: new Map([[entry, Buffer.from(read('dist/php/' + entry))]]),
};

test('the original tour survives the released Studio parser byte for byte', async () => {
  assert.equal(await createTour(pinned, source), source);
});

test('adding, retiring, or revising unused blocks updates only the complete catalogue lock', async () => {
  const tour = JSON.parse(source);
  const locks = tour.state.blueprint.dependencyLock.blocks;
  locks.splice(
    locks.findIndex((block) => block.type === 'studio.core/video'),
    1,
  );
  locks.find((block) => block.type === 'studio.core/audio').revision = 'earlier-audio-r1';
  locks.push({ type: 'studio.core/retired', version: '1.0.0', revision: 'retired-r1' });
  assert.equal(await createTour(pinned, JSON.stringify(tour)), source);
});

test('a changed nested block, theme, or pattern needs an explicit sample review', async () => {
  const tour = JSON.parse(source);
  const { dependencyLock, roots } = tour.state.blueprint;
  const heading = dependencyLock.blocks.find((block) => block.type === 'studio.core/heading');
  const hero = roots[0].extensions['studio.pattern/source'];
  for (const [item, reason] of [
    [heading, /studio.core\/heading/],
    [dependencyLock.theme, /theme changed/],
    [hero, /exact built-in pattern/],
  ]) {
    const original = item.revision;
    item.revision = 'changed-r9';
    await assert.rejects(createTour(pinned, JSON.stringify(tour)), reason);
    item.revision = original;
  }
});

import { appendFileSync } from 'node:fs';
import semver from 'semver';
import { currentRelease } from './release.mjs';

const records = [
  'https://kumwe.github.io/studio-playground/release.json',
  'https://studio.kumwe.net/release.json',
];

export async function needsDeployment({ primary, latest }, request = fetch) {
  const errors = [];
  for (const url of records) {
    try {
      // GitHub redirects project URLs after a custom domain is configured.
      // Only try the known alternate URL, with no GitHub credentials.
      const response = await request(url, {
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const live = await response.json();
      if (
        !live?.version ||
        !live.latest ||
        semver.valid(live.version) !== live.version ||
        semver.valid(live.latest) !== live.latest ||
        semver.lt(live.latest, live.version)
      ) {
        throw new Error('Invalid playground version record');
      }
      return live.version !== primary.version || live.latest !== latest.version;
    } catch (error) {
      errors.push(new Error(`${url} — ${error.message}`));
    }
  }
  // The first deployment and recovery use a push to main or manual dispatch.
  throw new AggregateError(
    errors,
    'Cannot verify the live playground. Scheduled deployment skipped.',
  );
}

if (process.argv[1] === import.meta.filename) {
  const releases = currentRelease();
  const changed = await needsDeployment(releases);
  console.log(
    'Studio',
    releases.primary.version,
    releases.latest.version,
    changed ? 'needs deployment' : 'already deployed',
  );
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
}

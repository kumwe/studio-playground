import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import semver from 'semver';

const cache = join(import.meta.dirname, '.cache');
const releases = 'https://api.github.com/repos/kumwe/studio/releases';
export const producerStudio = '0.1.0-beta.14';
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const sri = (bytes) => 'sha256-' + createHash('sha256').update(bytes).digest('base64');

function download(url) {
  const github = url.startsWith(releases) && process.env.GH_TOKEN;
  return execFileSync(
    'curl',
    [
      '--fail',
      '--silent',
      '--show-error',
      '--retry',
      '3',
      '--max-time',
      '90',
      '--proto',
      '=https',
      ...(github ? ['--header', '@-'] : ['--location']),
      url,
    ],
    { input: github ? 'Authorization: Bearer ' + github + '\n' : '', maxBuffer: 16 * 1024 * 1024 },
  );
}

// Ignore individual package tags, the quarantined RC, drafts and mismatched channels.
export function selectReleases(items) {
  const candidates = items.flatMap((item) => {
    if (
      item.draft ||
      !item.published_at ||
      !/^studio-v\d+\.\d+\.\d+(?:-(?:beta|rc)\.\d+)?$/.test(item.tag_name)
    )
      return [];
    const version = item.tag_name.slice(8);
    if (
      version === '0.1.0-rc.1' ||
      !semver.valid(version) ||
      item.prerelease !== Boolean(semver.prerelease(version))
    )
      return [];
    return [{ version, channel: semver.prerelease(version)?.[0] ?? 'stable', assets: item.assets }];
  });
  candidates.sort((a, b) => semver.rcompare(a.version, b.version));
  if (!candidates.length) throw new Error('No eligible Studio release.');
  const latest = candidates[0];
  const stable = candidates.find((item) => item.channel === 'stable');
  return { latest, stable, primary: stable ?? latest };
}

export function currentRelease() {
  const items = [];
  for (let page = 1; ; page++) {
    const batch = JSON.parse(download(releases + '?per_page=100&page=' + page));
    items.push(...batch);
    if (batch.length < 100) break;
  }
  return selectReleases(items);
}

function getBytes(url, hash) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('Missing release SHA-256.');
  mkdirSync(cache, { recursive: true });
  const file = join(cache, hash);
  const bytes = existsSync(file) ? readFileSync(file) : download(url);
  if (sha256(bytes) !== hash) throw new Error('Release integrity mismatch: ' + url);
  writeFileSync(file, bytes);
  return bytes;
}

// Read named regular members into memory. Never extract release paths into the build tree.
function member(archive, name) {
  return execFileSync('tar', ['-xOf', '-', '--', name], {
    input: archive,
    maxBuffer: 8 * 1024 * 1024,
  });
}

export function verifyBrowser(archive, version) {
  const read = (path) => member(archive, 'studio-browser-' + version + '/' + path);
  const raw = read('studio-assets.json');
  const manifest = JSON.parse(raw);
  const releaseBytes = read('studio-release.json');
  const record = JSON.parse(releaseBytes);
  const packages = [
    '@kumwe/studio',
    '@kumwe/studio-core',
    '@kumwe/studio-media',
    '@kumwe/studio-preview',
    '@kumwe/studio-protocol',
    '@kumwe/studio-renderer-web',
    '@kumwe/studio-rich-text',
    '@kumwe/studio-testkit',
  ];
  const entry = manifest.module.entryPoint;
  if (
    manifest.kind !== 'studio-browser-assets' ||
    manifest.schemaVersion !== 1 ||
    manifest.release.version !== version ||
    record.release !== version ||
    record.kind !== 'studio-release' ||
    Object.keys(record.packages).length !== packages.length ||
    packages.some((name) => record.packages[name] !== version) ||
    record.corpusManifestDigest !== manifest.release.corpusManifestDigest ||
    manifest.module.format !== 'esm' ||
    !manifest.module.exports.includes('mountStudio') ||
    !/^assets\/studio-browser-[a-f0-9]{16}\.min\.js$/.test(entry)
  )
    throw new Error('Unexpected Studio release or browser entry point.');
  const files = new Map();
  for (const asset of manifest.assets) {
    if (
      !/^[A-Za-z0-9_./-]+$/.test(asset.path) ||
      asset.path.split('/').some((s) => !s || s === '..' || s === '.') ||
      files.has(asset.path)
    )
      throw new Error('Invalid browser asset path.');
    const bytes = read(asset.path);
    if (bytes.length !== asset.bytes || sri(bytes) !== asset.integrity)
      throw new Error('Asset integrity failure: ' + asset.path);
    files.set(asset.path, bytes);
  }
  for (const [role, path, stem] of [
    ['browser-module', entry, 'browser'],
    ['enhancement-runtime', manifest.enhancementRuntime.entryPoint, 'enhancements'],
  ]) {
    const assets = manifest.assets.filter((a) => a.role === role);
    const asset = assets[0];
    if (
      assets.length !== 1 ||
      asset.path !== path ||
      asset.minified !== true ||
      asset.mediaType !== 'text/javascript' ||
      !Number.isSafeInteger(asset.budgetBytes) ||
      asset.bytes > asset.budgetBytes ||
      asset.contentHash !== sha256(files.get(path)) ||
      path !== 'assets/studio-' + stem + '-' + asset.contentHash.slice(0, 16) + '.min.js'
    )
      throw new Error('Unexpected Studio asset for ' + role);
  }
  return {
    entry,
    files,
    raw,
    releaseRecordSha256: sha256(releaseBytes),
    corpusManifestDigest: record.corpusManifestDigest,
    protocol: record.protocolVersion,
  };
}

export function browserDistribution({ version, channel, assets }) {
  const stem = 'studio-browser-' + version;
  const base = 'https://github.com/kumwe/studio/releases/download/studio-v' + version + '/';
  const candidates = assets.filter((a) => a.name.startsWith(stem + '-') && a.name.endsWith('.tar'));
  if (candidates.length !== 1)
    throw new Error('Expected one official browser archive for ' + version);
  const asset = candidates[0];
  const hash = asset.digest?.split(':')[1];
  if (!hash || asset.name !== stem + '-' + hash.slice(0, 16) + '.tar')
    throw new Error('Unexpected release archive name.');
  const checksum = assets.find((a) => a.name === asset.name + '.sha256');
  if (!checksum?.digest) throw new Error('Missing detached Studio checksum.');
  const proof = getBytes(base + checksum.name, checksum.digest.split(':')[1]);
  if (proof.toString() !== hash + '  ' + asset.name + '\n')
    throw new Error('Detached release checksum does not match.');
  const archive = getBytes(base + asset.name, hash);
  const browser = verifyBrowser(archive, version);
  const npm = JSON.parse(download('https://registry.npmjs.org/@kumwe%2fstudio/' + version));
  if (npm.version !== version || npm.name !== '@kumwe/studio')
    throw new Error('No matching npm publication.');
  const tgz = download('https://registry.npmjs.org/@kumwe/studio/-/studio-' + version + '.tgz');
  const npmIntegrity = 'sha512-' + createHash('sha512').update(tgz).digest('base64');
  if (npmIntegrity !== npm.dist.integrity) throw new Error('Unexpected npm checksum.');
  const npmFile = (path) =>
    execFileSync('tar', ['-xzOf', '-', 'package/dist/browser/' + path], {
      input: tgz,
      maxBuffer: 8 * 1024 * 1024,
    });
  if (
    !browser.raw.equals(npmFile('studio-assets.json')) ||
    [...browser.files].some(([path, bytes]) => !bytes.equals(npmFile(path)))
  )
    throw new Error('npm and GitHub Studio distributions differ.');
  return {
    ...browser,
    version,
    channel,
    archiveSha256: hash,
    archiveUrl: base + asset.name,
    npmIntegrity,
  };
}

export function pinnedDistribution() {
  const item = JSON.parse(download(releases + '/tags/studio-v' + producerStudio));
  const selected = selectReleases([item]).primary;
  if (selected.version !== producerStudio) throw new Error('Producer Studio pin mismatch.');
  return browserDistribution(selected);
}

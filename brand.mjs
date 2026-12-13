import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { sha256 } from './release.mjs';

// Pin both revision and archive. An unrelated website change cannot alter a published demo.
export const websiteRevision = '0033769ee8c9c257083a9ebafdef361807f9103b';
const archiveHash = '7b6363daed390d23a0247bc079231fa2392b3874584527aea997531d86414fef';

// Asset IDs are portable project data. Only these local paths can resolve them.
function illustration(id, altText, width = 1600, height = 800) {
  return [id, { src: 'brand/' + id + '.webp', altText, width, height }];
}

export const media = Object.fromEntries([
  illustration(
    'home-connected-design',
    'The Kumwe meerkat connects content, business operations and delivery services at one console.',
    1536,
    1024,
  ),
  illustration(
    'home-extensible-workshop',
    'The meerkat installs an extension while the platform core stays intact.',
    1536,
    1024,
  ),
  illustration(
    'home-public-evidence',
    'The meerkat reviews engineering evidence for work at different stages.',
    1536,
    1024,
  ),
  illustration(
    'home-working-platform-cta',
    'The Kumwe meerkat pilots a spacecraft toward its destination.',
  ),
  illustration(
    'studio-contextual-authoring-hero',
    'The Kumwe meerkat arranges content and layout blocks in a spacecraft design studio.',
  ),
  illustration(
    'studio-one-workspace',
    'The meerkat edits fields, layout and revisions in one workspace.',
  ),
  illustration(
    'studio-connected-primitives',
    'The meerkat connects editing tools around a central canvas.',
  ),
  illustration('studio-open-gap', 'The meerkat carries a bridge component between two decks.'),
  illustration(
    'studio-authority-boundary',
    'The meerkat operates a display connected to application services.',
  ),
  illustration(
    'studio-public-journey-cta',
    'The meerkat compares two consoles that lead to the same destination.',
  ),
  illustration(
    'clients-contract-first-hero',
    'The meerkat connects one service to a phone, tablet, terminal and handheld device.',
    1600,
    900,
  ),
  illustration(
    'clients-shaping-direction-cta',
    'The meerkat plots a route from shared services to future mobile clients.',
    1600,
    900,
  ),
  illustration(
    'platform-working-system-cta',
    'The Kumwe meerkat stands beside a spacecraft and the Namibian flag.',
  ),
]);

function archive() {
  const cache = join(import.meta.dirname, '.cache');
  const file = join(cache, archiveHash);
  const cached = existsSync(file);
  const bytes = cached
    ? readFileSync(file)
    : execFileSync(
        'curl',
        [
          '--fail',
          '--silent',
          '--show-error',
          '--location',
          '--proto',
          '=https',
          '--retry',
          '3',
          '--max-time',
          '120',
          'https://codeload.github.com/kumwe/website/tar.gz/' + websiteRevision,
        ],
        { maxBuffer: 16 * 1024 * 1024 },
      );
  if (sha256(bytes) !== archiveHash)
    throw new Error('Kumwe website asset archive checksum mismatch.');
  if (!cached) {
    mkdirSync(cache, { recursive: true });
    writeFileSync(file, bytes);
  }
  return file;
}

export function buildBrand(dist) {
  const source = archive();
  const work = mkdtempSync(join(import.meta.dirname, '.cache/website-'));
  try {
    // Unpack the verified archive once, entirely outside the served directory.
    execFileSync('tar', ['-xzf', source, '--strip-components=1', '-C', work]);
    return copyArtwork(dist, (path) => readFileSync(join(work, path)));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function copyArtwork(dist, read) {
  const out = join(dist, 'brand');
  mkdirSync(out, { recursive: true });
  const files = [
    'public/favicon.svg',
    'public/brand/kumwe-symbol.svg',
    'public/brand/kumwe-wordmark-255x100.png',
    'public/brand/kumwe-wordmark-1276x500.png',
  ];
  for (const path of files) writeFileSync(join(out, basename(path)), read(path));
  for (const [id, asset] of Object.entries(media)) {
    const bytes = read('public/images/mascot/' + id.split('-')[0] + '/' + id + '.webp');
    // Derive the picker's size and revision from the verified image it will actually display.
    asset.byteSize = bytes.length;
    asset.revision = sha256(bytes).slice(0, 16);
    writeFileSync(join(dist, asset.src), bytes);
  }

  // Preserve the website's product glyphs and inline their original stroke treatment.
  const dock = read('src/components/ProductDock.astro').toString('utf8');
  for (const icon of ['core', 'studio', 'extension', 'clients']) {
    const svg = dock
      .split("item.icon === '" + icon + "'")[1]
      ?.match(/<svg viewBox="0 0 48 48">([\s\S]+?)<\/svg>/u);
    if (!svg) throw new Error('Missing Kumwe product icon ' + icon);
    const stroke = icon === 'extension' ? '#a780ff' : '#31dac7';
    writeFileSync(
      join(out, 'product-' + icon + '.svg'),
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="${stroke}" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${svg[1]}</svg>\n`,
    );
  }

  const notice = [
    'Illustrations, logo and adapted ProductDock icons from https://github.com/kumwe/website/tree/' +
      websiteRevision,
    read('NOTICE'),
    read('LICENSE'),
    read('THIRD_PARTY_NOTICES.md'),
  ].join('\n\n');
  writeFileSync(join(out, 'NOTICE.txt'), notice);
  return notice;
}

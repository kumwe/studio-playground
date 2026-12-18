import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { marked } from 'marked';
import {
  browserDistribution,
  currentRelease,
  pinnedDistribution,
  producerStudio,
  sha256,
  sri,
} from './release.mjs';
import { createTour } from './sample.mjs';
import { buildBrand, media, websiteRevision } from './brand.mjs';
import { home } from './examples/demos/home.mjs';
import { studio } from './examples/demos/studio.mjs';
import { contact } from './examples/demos/contact.mjs';
import { buildPhp } from './php/build.mjs';
import { buildFonts } from './fonts.mjs';

const root = import.meta.dirname;
const dist = join(root, 'dist');
const read = (p) => readFileSync(join(root, p), 'utf8');
function put(path, bytes) {
  const out = join(dist, path);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, bytes);
}
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const { primary, latest, stable } = currentRelease();
const releases = new Map();
for (const selected of [primary, latest])
  if (!releases.has(selected.version))
    releases.set(selected.version, browserDistribution(selected));
if (!releases.has(producerStudio)) releases.set(producerStudio, pinnedDistribution());
const active = releases.get(primary.version);
const sourceTour = read('examples/public/tour.json');
for (const distribution of releases.values()) {
  distribution.tour = await createTour(distribution, sourceTour);
  distribution.samples = { tour: JSON.parse(distribution.tour) };
  for (const [name, build] of Object.entries({ home, contact, studio })) {
    const source = build(JSON.parse(sourceTour));
    distribution.samples[name] = JSON.parse(await createTour(distribution, JSON.stringify(source)));
  }
}
if (releases.get(producerStudio).tour !== sourceTour) {
  throw new Error('Rebuild the public example with the pinned Studio and Producer versions.');
}
const guides = [
  ['try', 'Try the builder'],
  ['integrate', 'Integration'],
  ['publish', 'Publishing'],
  ['runtime', 'Browser PHP'],
  ['live-draft', 'Live preview design'],
];
const pages = guides.map(([slug, title]) => ({
  title,
  page: 'guides/' + slug + '/',
  markdown: 'guides/' + slug + '.md',
}));
const link = (href, text, selected = false) =>
  `<a href="${href}"${selected ? ' aria-current="page"' : ''}>${text}</a>`;
const demos = [
  ['home', 'Kumwe home', 'Content & layout', 'home-connected-design'],
  ['contact', 'Workshop', 'Registration form', 'clients-contract-first-hero'],
  ['studio', 'Studio page', 'Feature story', 'studio-contextual-authoring-hero'],
  ['tour', 'Windhoek tour', 'First steps', 'platform-working-system-cta'],
  ['blank', 'Start blank', 'New project', null],
];
rmSync(dist, { recursive: true, force: true });
put('.nojekyll', '');
const brandNotices = buildBrand(dist);
const fontNotices = buildFonts(put);
put('form.css', read('public/form.css'));
const theme = read('public/canvas.css');
const ui = read('public/workspace.css');
const mediaFiles = Object.values(media).map(({ src }) => src);
const icons = ['core', 'studio', 'extension', 'clients'].map(
  (id) => 'brand/product-' + id + '.svg',
);
const inlineMedia = Object.fromEntries(
  [...mediaFiles, ...icons].map((src) => [
    '/' + src,
    'data:' +
      (src.endsWith('.svg') ? 'image/svg+xml' : 'image/webp') +
      ';base64,' +
      readFileSync(join(dist, src)).toString('base64'),
  ]),
);
// Only the optional PHP viewer needs embedded images for its network-free document.
put('php/illustrations.js', 'export default ' + JSON.stringify(inlineMedia) + ';\n');
put(
  'demos.json',
  json({
    websiteRevision,
    examples: demos.map(([id, title, description, art]) => ({
      id,
      title,
      description,
      href: './?demo=' + id,
      art: art ? media[art].src : null,
    })),
  }),
);
put('site.css', read('public/site.css'));
put('tour.json', active.tour);
cpSync(join(root, 'examples/public/page'), join(dist, 'example'), { recursive: true });
const php = await buildPhp(join(dist, 'php'), releases.get(producerStudio));
put('php/preview.js', read('public/preview.js'));
function clientModule(file) {
  const code = read('public/' + file + '.js');
  const name = file + '-' + sha256(code).slice(0, 16) + '.js';
  put(name, code);
  return name;
}
const formModule = clientModule('form');
const controlModule = clientModule('controls');
const siteModule = clientModule('site-style');

function shell(title, base, current, body, extra = '', lab = false, gallery = '') {
  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'" + (lab ? ' data:' : ''),
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    "connect-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "require-trusted-types-for 'script'",
    lab ? 'trusted-types lit-html studio-worker' : 'trusted-types lit-html',
    lab ? 'frame-src blob:' : "frame-src 'none'",
    lab ? "worker-src 'self'" : "worker-src 'none'",
  ].join('; ');
  const nav = [['', 'Editor'], ['php/', 'PHP demo'], ...pages.map((p) => [p.page, p.title])];
  const navigation = `<nav aria-label="Playground">${nav.map(([path, label]) => link(base + path, label, path === current || (!path && ['latest/', 'stable/'].includes(current)))).join('')}</nav>
<a class="main-site" href="https://www.kumwe.net/">Kumwe.net ↗</a>`;
  return `<!doctype html>
<html lang="en" data-theme="${gallery ? 'light' : 'dark'}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Kumwe Studio</title>
<meta name="description" content="Build a page in Kumwe Studio, run PHP Producer in your browser and integrate the editor into your own application.">
<link rel="icon" type="image/svg+xml" href="${base}brand/favicon.svg">
<link rel="stylesheet" href="${base}site.css">
${extra}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap top-inner">
<a class="brand" href="${base}"><img width="108" height="42" src="${base}brand/kumwe-wordmark-255x100.png" alt="Kumwe"><span>Studio</span></a>
${gallery ? `<nav class="examples" aria-label="Example projects">${gallery}</nav>${link(base + 'guides/try/', 'Quick guide')}` : navigation}</div></header>
<main id="main" class="wrap">${body}</main>
<footer class="wrap">${gallery ? navigation : ''}<strong>Kumwe Studio</strong> ${link(base + 'example/', 'Example public page')} ${link(base + 'agents.md', 'Agent guide')} ${link(base + 'release.json', 'Release data')} ${link(base + 'licenses.txt', 'Licenses')} ${link('https://github.com/kumwe/studio-playground', 'Source')}</footer>
</body></html>\n`;
}

function identity(d) {
  const {
    version,
    channel,
    corpusManifestDigest,
    protocol,
    archiveSha256,
    archiveUrl,
    releaseRecordSha256,
    npmIntegrity,
    entry,
  } = d;
  return {
    version,
    channel,
    corpusManifestDigest,
    protocol,
    archiveSha256,
    archiveUrl,
    releaseRecordSha256,
    npmIntegrity,
    entry,
  };
}

function editor(path, d) {
  const lab = path === 'php/';
  const base = path ? '../' : './';
  const compatible = d.version === producerStudio;
  const module = d.files.get(d.entry);
  const program = read('public/editor.js')
    .replace("'./form.js'", JSON.stringify(base + formModule))
    .replace("'./controls.js'", JSON.stringify(base + controlModule))
    .replace("'./site-style.js'", JSON.stringify(base + siteModule))
    .replace(
      '/* playground-data */',
      () =>
        'const site=' +
        JSON.stringify({ samples: d.samples, media, theme, ui, base, path, version: d.version }) +
        ';',
    )
    .replace("'./studio.js'", JSON.stringify('./' + d.entry))
    .replace("'./preview.js'", JSON.stringify(base + 'php/preview.js'));
  put(path + d.entry, module);
  const programPath = 'editor-' + sha256(program).slice(0, 16) + '.js';
  put(path + programPath, program);
  const tracks = stable
    ? link(base + 'stable/', 'Stable ' + stable.version, path === 'stable/' || !path)
    : '<span>Stable pending</span>';
  const toggle =
    '<button type="button" id="php-toggle" disabled aria-pressed="false" aria-controls="php-result" title="Download about 19 MB once to render this draft locally">Start PHP preview</button>';
  const labIntro = `<section class="lab" aria-label="Local PHP rendering">
 <div><strong>Producer 0.9.0 · PHP ${php.phpVersion}</strong>
 <p>Preview each edit in this tab. PHP and its data load on demand, about 19 MB before compression. No server receives your draft. ${link('./LICENSES.txt', 'Runtime licenses')}</p></div>
 </section>`;
  const viewer = `<section id="php-result" aria-label="PHP output" tabindex="-1" hidden>
 <div class="preview-tools"><p id="php-status" role="status"></p>${link('#editor', 'Back to editor')}</div>
 <iframe sandbox="" title="PHP draft without scripts" id="php-page" tabindex="-1" hidden></iframe>
 <details><summary>HTML, CSS and requested enhancements</summary><pre id="markup"></pre></details>
 </section>`;
  const gallery = demos
    .map(
      ([
        id,
        name,
        detail,
        image,
      ]) => `<a href="?demo=${id}" data-demo="${id}" ${id === 'blank' ? 'id="blank"' : ''}>
    ${image ? '<img src="' + base + media[image].src + '" width="96" height="72" alt="">' : '<span class="plus" aria-hidden="true">+</span>'}
    <span><strong>${name}</strong><small>${detail}</small></span></a>`,
    )
    .join('');
  const page = `<h1 class="visually-hidden">${lab ? 'PHP demo' : 'Page playground'}</h1>
 ${lab ? labIntro : ''}
 <div class="toolbar">
 <button id="headline" type="button" class="primary" aria-controls="editor" hidden>Edit headline</button>
 <p id="feedback" role="status">Choose an example to edit.</p>
 <div class="actions">
 <button id="visitor-form" type="button" aria-controls="form-view" aria-expanded="false" class="primary" hidden>Try form</button>
 <button id="files" type="button" aria-expanded="false" aria-controls="editor site-options">Project files</button>
 <button id="sample" type="button">Reset demo</button>
 ${compatible ? toggle : ''}
 </div></div>
 <div id="site-options" hidden>
 <label><input id="remember-site" type="checkbox" autocomplete="off"> Remember site style on this device</label>
 <span>All examples share one style, including the header, footer and menu. Page content stays in this tab.</span>
 </div>
 <p id="site-status" role="status"></p>
 <section id="form-view" hidden></section>
 <noscript>Enable JavaScript to edit. The guides and example public page work without it.</noscript>
 <p id="loading">Opening the local editor… If it stays closed, reload the page or ${link(base + 'guides/try/', 'read the walkthrough')}.</p>
 <p id="php-message" role="status"></p>
 <div class="workspace">
 ${compatible ? viewer : ''}
 <div id="editor" tabindex="-1"></div>
 </div>
 ${compatible ? '<a class="return" href="#php-result" hidden>Jump to PHP preview</a>' : ''}
 <div class="browse">
  <strong>Studio</strong><span class="version">${d.version}</span>
  <span id="catalogue"></span>
  <div class="tracks">${lab ? link('./LICENSES.txt', 'Runtime licenses') : tracks + link(base + 'latest/', 'Latest ' + latest.version, path === 'latest/' || (!path && !stable)) + link('./starter.zip', 'Download starter ↓')}</div>
 </div>
 <details id="project"><summary>Inspect the current Model, Blueprint and Entry</summary><pre id="snapshot"></pre></details>
 <p class="more">Projects stay in this tab. Choose Project files → Download project JSON to keep a copy. ${link('https://github.com/kumwe/studio/releases/tag/studio-v' + d.version, 'Studio ' + d.version + ' release notes')} · <a id="report" target="_blank" rel="noopener noreferrer" href="https://github.com/kumwe/studio-playground/issues/new">Give feedback on GitHub ↗</a></p>`;
  put(
    path + 'index.html',
    shell(
      lab ? 'PHP demo' : 'Playground',
      base,
      path,
      page,
      `<link rel="stylesheet" href="${base}form.css">
<link rel="modulepreload" href="./${d.entry}" crossorigin="anonymous" integrity="${sri(module)}">
<script type="module" src="./${programPath}" crossorigin="anonymous" integrity="${sri(program)}"></script>`,
      compatible,
      gallery,
    ),
  );
  if (!lab) starter(path, d);
}

function starter(path, d) {
  const directory = join(dist, path, 'starter');
  cpSync(join(dist, 'fonts'), join(directory, 'fonts'), { recursive: true });
  const js = `import { mountStudio, StudioAuthoringControlRegistry } from './${d.entry}';
const { element } = await mountStudio('#studio');
element.importProjectJson(${JSON.stringify(d.tour)});
await element.updateComplete;
element.contextualElement.authoringControlRegistry = new StudioAuthoringControlRegistry({
  strictContentSecurityPolicy: true,
});
`;
  put(
    path + 'starter/index.html',
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; require-trusted-types-for 'script'; trusted-types lit-html; base-uri 'none'; form-action 'none'">
<title>Kumwe Studio ${d.version}</title>
<link rel="stylesheet" href="./fonts/faces.css">
<link rel="modulepreload" href="./${d.entry}" crossorigin="anonymous" integrity="${sri(d.files.get(d.entry))}">
<div id="studio"></div><script type="module" src="./editor.js" crossorigin="anonymous" integrity="${sri(js)}"></script></html>\n`,
  );
  put(path + 'starter/editor.js', js);
  put(
    path + 'starter/README.txt',
    `Studio ${d.version}\nServe this folder from a static web server. For example, run\npython3 -m http.server 8080 --bind 127.0.0.1\nOpen http://127.0.0.1:8080/ to edit the preloaded Windhoek walking tour.\nIn Content, change Tour title and press Tab. Check the heading in Blueprint.\nDownload project JSON to keep edits. Reload or import tour.json to restore the example.\n\n${d.archiveUrl}\nSHA-256 ${d.archiveSha256}\n`,
  );
  put(path + 'starter/tour.json', d.tour);
  for (const [name, bytes] of d.files)
    if (
      name === d.entry ||
      name === 'LICENSE' ||
      name === 'THIRD_PARTY_NOTICES.md' ||
      name.startsWith('third-party-licenses/')
    )
      put(path + 'starter/' + name, bytes);
  execFileSync('zip', ['-q', '-X', '-r', '../starter.zip', '.'], { cwd: directory });
  rmSync(directory, { recursive: true });
}

editor('', active);
editor('latest/', releases.get(latest.version));
if (stable) editor('stable/', active);
editor('php/', releases.get(producerStudio));
const licenses = [brandNotices, fontNotices, 'Kumwe Studio playground\n\n' + read('LICENSE')];
for (const d of releases.values()) {
  for (const [name, bytes] of d.files)
    if (
      name === 'LICENSE' ||
      name === 'THIRD_PARTY_NOTICES.md' ||
      name.startsWith('third-party-licenses/')
    )
      licenses.push('Studio ' + d.version + ' / ' + name + '\n\n' + bytes);
}
put('licenses.txt', licenses.join('\n\n'));
const info = {
  ...identity(active),
  latest: latest.version,
  stable: stable?.version ?? null,
  releases: [...releases.values()].map(identity),
  producer: {
    version: '0.9.0',
    studio: producerStudio,
    php: php.phpVersion,
    source: php.producer.url,
    sha256: php.producer.sha256,
    runtime: { source: php.php.url, sha256: php.php.sha256 },
  },
};
put('release.json', json(info));

for (const page of pages) {
  const source = read(page.markdown);
  put(page.markdown, source);
  const article = marked.parse(source);
  const tools = `<nav class="doclinks" aria-label="Guide resources">${link('../../' + page.markdown, 'Markdown')}${link('../../starter.zip', 'Starter project ↓')}${link('../../tour.json', 'Sample JSON')}${link('../../example/', 'Public example ↗')}</nav>`;
  put(
    page.page + 'index.html',
    shell(
      page.title,
      '../../',
      page.page,
      `<div class="reading"><aside><h2>On this page</h2><nav aria-label="On this page">${[...article.matchAll(/<h2>(.*?)<\/h2>/g)].map((match, i) => link('#part-' + i, match[1])).join('')}</nav></aside>
 <article>${tools}${withAnchors(article)}</article></div>`,
    ),
  );
}
function withAnchors(html) {
  let n = 0;
  return html.replaceAll('<h2>', () => '<h2 id="part-' + n++ + '">');
}
put('guides.json', json({ version: active.version, guides: pages }));
put(
  'agents.md',
  `# Integrate Kumwe Studio

Open [studio.kumwe.net](https://studio.kumwe.net/). Read [demos.json](demos.json) for examples. This site uses Studio ${active.version} and wire protocol ${active.protocol}. Read [release.json](release.json) for exact hashes and channel versions. The PHP demo is independently pinned to Studio ${producerStudio} and Producer 0.9.0.

${pages.map((p) => '- [' + p.title + '](' + p.markdown + ')').join('\n')}

## Verify your implementation

1. Download [the starter](starter.zip) and serve the extracted directory over loopback HTTP. The Windhoek walking tour opens automatically. Change Tour title in Content, press Tab, then check the heading in Blueprint. Download project JSON, reload, import your file and verify the new title. Import [tour.json](tour.json) to restore the example.
2. Use [the integration guide](guides/integrate.md) to choose a standalone or authenticated mount. An HTTP refusal must stay visible. Never silently open a local session on a host failure.
3. Before enabling publication, verify the pinned schemas, test permission refusals and revision conflicts, then compare approved public HTML with JavaScript disabled. The live-draft guide is a proposal. Never register proposed operations against a release that does not implement them.

The [guide inventory](guides.json) lists Markdown and HTML for the same sources. No project file grants permissions.
`,
);
console.log(
  'Verified Studio',
  info.version,
  'latest',
  info.latest,
  'stable',
  info.stable,
  'and PHP',
  info.producer.php,
);

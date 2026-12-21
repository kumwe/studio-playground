import {
  mountStudio,
  createStudioStandaloneProject,
  createCoreProductionPatterns,
  createCoreProductionBlockDefinitions,
  StudioAuthoringControlRegistry,
} from './studio.js';
import { mountForm } from './form.js';
import { connectSite } from './site-style.js';
import { createControls, mediaStyles } from './controls.js';
/* playground-data */

const find = (id) => document.getElementById(id);
const editor = (await mountStudio('#editor')).element;
const samples = new Map(Object.entries(site.samples));
samples.set('blank', createStudioStandaloneProject());
const media = Object.fromEntries(
  Object.entries(site.media).map(([id, item]) => [
    id,
    { ...item, src: new URL(site.base + item.src, document.baseURI).pathname },
  ]),
);
const controls = createControls(StudioAuthoringControlRegistry, media);
const rendering = {
  renderContext: {
    resolveMedia: (ref) =>
      Object.hasOwn(media, ref.assetId) &&
      (ref.assetRevision === undefined || ref.assetRevision === media[ref.assetId].revision)
        ? {
            ...media[ref.assetId],
            altText:
              ref.accessibility?.mode === 'decorative'
                ? ''
                : (ref.accessibility?.altText ?? media[ref.assetId].altText),
            caption:
              ref.accessibility?.mode === 'informative' &&
              typeof ref.accessibility.caption === 'string'
                ? ref.accessibility.caption
                : undefined,
          }
        : { src: '', altText: '' },
  },
};

// Host styling is fixed by this build. A project can never supply a stylesheet.
function sheet(source) {
  const style = new CSSStyleSheet();
  style.replaceSync(source);
  return style;
}
const chrome = sheet(site.ui);
const canvas = sheet(
  site.theme.replaceAll(
    'url(/brand/',
    'url(' + new URL(site.base + 'brand/', document.baseURI).pathname,
  ),
);
const picker = sheet(mediaStyles(media));
function apply(root, style) {
  if (root && !root.adoptedStyleSheets.includes(style)) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, style];
  }
}
apply(editor.shadowRoot, chrome);
const seen = new WeakSet();
function connect(component, callback) {
  if (!component) return;
  if (!seen.has(component)) {
    seen.add(component);
    apply(component.shadowRoot, chrome);
    component.addController({ hostUpdated: () => callback(component) });
  }
  callback(component);
}
function themeCanvas(blueprint) {
  apply(blueprint.shadowRoot, picker);
  apply(blueprint.shadowRoot?.querySelector('.local-canvas-host')?.shadowRoot, canvas);
  // Shared header and footer builders mount their own editor and isolated canvas.
  const page = editor.contextualElement?.blueprintElement;
  const region = page?.shadowRoot?.querySelector('kumwe-studio[data-site-region]');
  if (blueprint === page && region) return connect(region, themeCanvas);
  if (blueprint !== (region ?? page)) return;
  const panel = blueprint.shadowRoot?.querySelector('[data-site-view]')?.dataset.siteView;
  if (activeRegion !== region?.dataset.siteRegion || websitePanel !== panel) {
    activeRegion = region?.dataset.siteRegion;
    websitePanel = panel;
    guide();
  }
}
function configure(context) {
  context.localCanvasContext = rendering;
  context.authoringControlRegistry = controls;
  connect(context.blueprintElement, themeCanvas);
}

const hints = {
  home: 'Edit the page title in Content. Select the illustration to replace it.',
  studio: 'Drag a section to rearrange the page. Undo reverses the move.',
  contact: 'Use Model to add a field, then choose Try form to test it.',
  tour: 'Select the button on the page to edit its label and link.',
  blank: 'Choose Hero for a heading, text and button. You can also find it in Blocks.',
};
const feedback = find('feedback');
let activeRegion;
let websitePanel;
const websiteHints = {
  website: 'Choose Layout for the header and footer, Style for site defaults or Menus for navigation.',
  layout: 'The header and footer are shared across examples. Open either one to edit it.',
  style: 'Set fonts, colours and component styles for every example. Individual overrides still apply.',
  headerStyle: 'Adjust the background and spacing of the shared header.',
  footerStyle: 'Adjust the background and spacing of the shared footer.',
  pages: 'Switch examples without losing your edits. Each page keeps its own draft in this tab.',
  menus: 'Add links and choose where the menu appears on every page.',
  settings: 'Download, import or reset the shared website design separately from your page drafts.',
  typography:
    'Choose a heading level or body text. Its default applies across examples unless overridden.',
};

function needsPicture(node) {
  return (
    (node.type === 'studio.core/image' && !node.bindings?.asset) ||
    Object.values(node.slots ?? {}).some((children) => children.some(needsPicture))
  );
}

function guide() {
  if (opening || !current) return;
  const context = editor.contextualElement;
  const form = !find('form-view').hidden;
  const files = editor.hasAttribute('project-files');
  const minimized = context.currentPresentation === 'minimized';
  const content = context.currentMode === 'content';
  if (form) feedback.textContent = 'Use sample details to try the form. Nothing is submitted.';
  else if (files)
    feedback.textContent =
      'Import replaces the current draft. Download a copy first to keep your edits.';
  else if (minimized) feedback.textContent = 'Choose a larger view to return to the editor.';
  else if (content) feedback.textContent = 'Edit a field and press Tab to update the page.';
  else if (context.currentMode === 'model')
    feedback.textContent = 'Add fields here, then fill them in under Content.';
  else if (websitePanel)
    feedback.textContent =
      websiteHints[websitePanel] ??
      'Shared styles apply to every example. Individual page and block settings take priority.';
  else if (activeRegion)
    feedback.textContent =
      'Arrange blocks in the ' + activeRegion + '. In Outline, choose Add blocks for shared content.';
  else if (drafts.get(current).needsPicture)
    feedback.textContent =
      'Select the empty Image block and choose a picture from the media library.';
  else if (drafts.get(current).imported)
    feedback.textContent = 'Use Project files to download a copy before leaving this tab.';
  else if (current === 'blank' && drafts.get(current).hasBlocks)
    feedback.textContent = 'Select a block on your page to edit it, or drag it to move it.';
  else feedback.textContent = hints[current];
}

editor.addEventListener('studio-contextual-mode-change', guide);
editor.addEventListener('studio-contextual-presentation-change', guide);

const requested = () => new URL(location.href).searchParams.get('demo');
const drafts = new Map();
let current;
let opening = false;
let session;
function updateGallery(id) {
  const gallery = document.querySelector('.examples');
  for (const a of gallery.querySelectorAll('[data-demo]')) {
    if (a.dataset.demo === id) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const active = gallery.querySelector('[aria-current]');
  if (gallery.scrollWidth > gallery.clientWidth) {
    // Reveal a deep link in the mobile strip without scrolling the editor vertically.
    const card = active.getBoundingClientRect();
    const strip = gallery.getBoundingClientRect();
    gallery.scrollLeft += card.left - strip.left + (card.width - strip.width) / 2;
  }

  // Only carry public build metadata and a known example into the issue draft.
  const issue = new URL('https://github.com/kumwe/studio-playground/issues/new');
  const demo = 'https://studio.kumwe.net/' + site.path + '?demo=' + id;
  issue.searchParams.set('title', active.querySelector('strong').textContent + ' — ');
  issue.searchParams.set(
    'body',
    [
      'Studio ' + site.version + ' · ' + demo,
      'Please leave out private projects and personal information.',
      '',
      'What were you trying to do?',
      '',
      'What steps can we use to reproduce it?',
      '',
      'What happened, and what did you expect?',
      '',
      'Which browser and device did you use?',
    ].join('\n'),
  );
  find('report').href = issue.href;
}
function closeForm() {
  find('form-view').hidden = true;
  find('form-view').replaceChildren();
  find('visitor-form').setAttribute('aria-expanded', 'false');
  find('visitor-form').textContent = 'Try form';
  document.querySelector('.workspace').hidden = false;
  if (find('php-toggle')) find('php-toggle').hidden = false;
  guide();
}
function track() {
  if (opening || !current) return;
  const json = editor.exportProjectJson();
  const draft = drafts.get(current);
  draft.json = json;
  draft.dirty = draft.original !== json;
  const { state } = editor.project;
  const neededPicture = draft.needsPicture;
  const hadBlocks = draft.hasBlocks;
  draft.hasBlocks = state.blueprint.roots.length > 0;
  draft.needsPicture = state.blueprint.roots.some(needsPicture);
  if (neededPicture !== draft.needsPicture || hadBlocks !== draft.hasBlocks) guide();
  find('visitor-form').hidden = !state.model.fields.some(
    (field) =>
      field.semanticRole === 'workshop.local/title' ||
      field.semanticRole === 'workshop.local/email',
  );
  document
    .querySelector('[data-demo="' + current + '"]')
    .toggleAttribute('data-changed', draft.dirty);
  if (find('project').open) find('snapshot').textContent = JSON.stringify(state, null, 2);
}
editor.addController({
  hostUpdated() {
    const context = editor.contextualElement;
    connect(context, configure);
    if (!context || session === context.session) return;
    session = context.session;
    const captured = session;
    context.updateComplete.then(() => {
      if (session !== captured) return;
      if (!opening && current) {
        drafts.get(current).imported = true;
        track();
        closeForm();
        feedback.textContent =
          'Project imported. Changes stay in this tab. Download a copy to keep them.';
      }
      editor.dispatchEvent(new Event('playground-replaced'));
    });
  },
});

function setFilesVisible(visible) {
  editor.toggleAttribute('project-files', visible);
  find('files').setAttribute('aria-expanded', String(visible));
  find('site-options').hidden = !visible || !('siteStyle' in editor);
}

function resetDemo() {
  if (!current || opening) return;
  track();
  const changed = [...drafts.values()].some((draft) => draft.dirty || draft.imported);
  const design = website.hasChanges();
  if (
    (changed || design || !find('form-view').hidden) &&
    !confirm(
      'Reset all examples? This discards edits, imported drafts and form entries in this tab.' +
        (design ? ' It also clears your shared design and its saved copy on this device.' : '') +
        '\n\nTo keep a copy, cancel and download drafts from Project files' +
        (design ? ' and the design from Website → Settings.' : '.'),
    )
  )
    return;

  // Clear stored drafts as well as the active one. Back and Forward must not
  // resurrect old work. Only the playground's own storage key is removed.
  website.reset();
  drafts.clear();
  for (const page of pages) page.removeAttribute('data-changed');
  setFilesVisible(false);
  find('project').open = false;
  const active = current;
  current = undefined;
  return show(active);
}

async function show(id) {
  if (opening) return;
  if (!samples.has(id)) id = 'home';
  if (current === id) return;
  track();
  opening = true;
  try {
    closeForm();
    const saved = drafts.get(id);
    editor.importProjectJson(saved?.json ?? samples.get(id));
    await editor.updateComplete;
    const context = editor.contextualElement;
    connect(context, configure);
    await context.updateComplete;
    await context.authoringReady;
    if (!saved) {
      const original = editor.exportProjectJson();
      drafts.set(id, { original, json: original, dirty: false });
    }
    current = id;
    updateGallery(id);
    website.showPage(id);
    find('sample').disabled = false;
    find('loading').hidden = true;
  } finally {
    opening = false;
  }
  track();
  guide();
}
find('catalogue').textContent =
  createCoreProductionBlockDefinitions().length +
  ' blocks · ' +
  createCoreProductionPatterns().length +
  ' patterns';
editor.addEventListener('studio-contextual-change', track);
find('project').addEventListener('toggle', () => {
  if (find('project').open) track();
  else find('snapshot').textContent = '';
});
find('files').addEventListener('click', () => {
  setFilesVisible(!editor.hasAttribute('project-files'));
  closeForm();
});
find('visitor-form').addEventListener('click', () => {
  if (!find('form-view').hidden) {
    closeForm();
    return;
  }
  const php = find('php-toggle');
  if (php?.getAttribute('aria-pressed') === 'true') php.click();
  if (php) php.hidden = true;
  mountForm(find('form-view'), editor.project, editor.siteStyle);
  find('form-view').hidden = false;
  document.querySelector('.workspace').hidden = true;
  find('visitor-form').textContent = 'Back to editor';
  find('visitor-form').setAttribute('aria-expanded', 'true');
  guide();
});
find('sample').addEventListener('click', resetDemo);
const pages = [...document.querySelectorAll('.examples [data-demo]')];
async function selectPage(page) {
  if (page.dataset.demo === current || opening) return;
  await show(page.dataset.demo);
  history.pushState(null, '', page.href);
}
const website = connectSite(editor, new URL(site.base, document.baseURI), pages, selectPage);
for (const a of pages) {
  a.addEventListener('click', (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    selectPage(a);
  });
}
window.addEventListener('popstate', () => show(requested()));
window.addEventListener('beforeunload', (event) => {
  const styleInTab = !find('remember-site').checked && Object.keys(editor.siteStyle ?? {}).length;
  if (styleInTab || [...drafts.values()].some((d) => d.dirty)) {
    event.preventDefault();
    event.returnValue = true;
  }
});
await show(requested());
if (find('php-toggle')) {
  const { enablePreview } = await import('./preview.js');
  enablePreview(editor, site.theme);
}

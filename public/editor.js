import {
  mountStudio,
  createStudioStandaloneProject,
  createCoreProductionPatterns,
  createCoreProductionBlockDefinitions,
  StudioAuthoringControlRegistry,
} from './studio.js';
import { mountForm } from './form.js';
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
}
function configure(context) {
  context.localCanvasContext = rendering;
  context.authoringControlRegistry = controls;
  connect(context.blueprintElement, themeCanvas);
}

const hints = {
  home: 'In Content, edit Page title. In Blueprint, select the image to change it or move it.',
  studio: 'Choose a section in Outline. Use Alt + ↑ or ↓ to move it, then try Undo.',
  contact: 'Edit Workshop title in Content, add a field in Model, then choose Try form.',
  tour: 'In Content, change Tour title and press Tab. Check your heading in Blueprint.',
  blank: 'Choose Add blocks or open Blocks to insert a heading, image or pattern.',
};
const requested = () => new URL(location.href).searchParams.get('demo');
const drafts = new Map();
let current;
let opening = false;
let session;
function closeForm() {
  find('form-view').hidden = true;
  find('form-view').replaceChildren();
  find('visitor-form').setAttribute('aria-expanded', 'false');
  find('visitor-form').textContent = 'Try form';
  document.querySelector('.workspace').hidden = false;
}
function track() {
  if (opening || !current) return;
  const json = editor.exportProjectJson();
  const draft = drafts.get(current);
  draft.json = json;
  draft.dirty = draft.original !== json;
  document
    .querySelector('[data-demo="' + current + '"]')
    .toggleAttribute('data-changed', draft.dirty);
  if (find('project').open)
    find('snapshot').textContent = JSON.stringify(editor.project.state, null, 2);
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
      if (!opening) {
        track();
        find('feedback').textContent =
          'Project imported. Changes stay in this tab. Download a copy to keep them.';
        closeForm();
      }
      editor.dispatchEvent(new Event('playground-replaced'));
    });
  },
});

async function show(id, reset = false) {
  if (opening) return;
  if (!samples.has(id)) id = 'home';
  if (current === id && !reset) return;
  track();
  if (
    reset &&
    drafts.get(id)?.dirty &&
    !confirm('Discard changes to this example? Download project JSON first to keep your edits.')
  )
    return;
  opening = true;
  try {
    closeForm();
    const saved = reset ? null : drafts.get(id);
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
    for (const a of document.querySelectorAll('[data-demo]')) {
      if (a.dataset.demo === id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    find('visitor-form').hidden = id !== 'contact';
    find('sample').textContent = id === 'tour' ? 'Restore tour' : 'Reset demo';
    find('feedback').textContent = hints[id];
    find('loading').hidden = true;
  } finally {
    opening = false;
  }
  track();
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
  const visible = editor.toggleAttribute('project-files');
  find('files').setAttribute('aria-expanded', String(visible));
  closeForm();
});
find('visitor-form').addEventListener('click', () => {
  if (!find('form-view').hidden) {
    closeForm();
    return;
  }
  mountForm(find('form-view'), editor.project);
  find('form-view').hidden = false;
  document.querySelector('.workspace').hidden = true;
  find('visitor-form').textContent = 'Back to editor';
  find('visitor-form').setAttribute('aria-expanded', 'true');
});
find('sample').addEventListener('click', () => show(current, true));
for (const a of document.querySelectorAll('[data-demo]')) {
  a.addEventListener('click', async (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    if (a.dataset.demo === current || opening) return;
    await show(a.dataset.demo);
    history.pushState(null, '', a.href);
  });
}
window.addEventListener('popstate', () => show(requested()));
window.addEventListener('beforeunload', (event) => {
  if ([...drafts.values()].some((d) => d.dirty)) {
    event.preventDefault();
    event.returnValue = true;
  }
});
await show(requested());
if (find('php-toggle')) {
  const { enablePreview } = await import('./preview.js');
  enablePreview(editor, site.theme);
}

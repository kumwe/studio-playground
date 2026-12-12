// The builder replaces these two imports with release-specific, relative ESM paths.
import {
  mountStudio,
  createStudioStandaloneProject,
  createCoreProductionPatterns,
  createCoreProductionBlockDefinitions,
} from './studio.js';
import { tour } from './tour.js';

const find = (id) => document.getElementById(id);
const mount = await mountStudio('#editor');
const editor = mount.element;
const blank = createStudioStandaloneProject();
const sample = structuredClone(tour);
const status = find('feedback');

// A new release must explicitly admit our fixture. Never rewrite an imported project's locks.
const load = (project) => editor.importProjectJson(project);
load(sample);
find('catalogue').textContent =
  createCoreProductionBlockDefinitions().length +
  ' blocks · ' +
  createCoreProductionPatterns().length +
  ' patterns';
find('loading').hidden = true;
const settle = async () => {
  await editor.updateComplete;
  await editor.contextualElement.updateComplete;
  await editor.contextualElement.authoringReady;
};
await settle();
let original = editor.exportProjectJson();
let changed = false;
function track() {
  changed = editor.exportProjectJson() !== original;
  if (find('project').open)
    find('snapshot').textContent = JSON.stringify(editor.project.state, null, 2);
}
editor.addEventListener('studio-contextual-change', track);
find('project').addEventListener('toggle', () => {
  if (find('project').open) track();
  else find('snapshot').textContent = '';
});
// Replacing a project creates a new editing session, including successive file imports.
let opened = editor.contextualElement.session;
editor.addController({
  async hostUpdated() {
    const session = editor.contextualElement.session;
    if (opened === session) return;
    opened = session;
    await editor.contextualElement.updateComplete;
    if (opened === session) {
      track();
      editor.dispatchEvent(new Event('playground-replaced'));
    }
  },
});
window.addEventListener('beforeunload', (event) => {
  if (changed) {
    event.preventDefault();
    event.returnValue = true;
  }
});

for (const [id, project] of [
  ['blank', blank],
  ['sample', sample],
]) {
  find(id).addEventListener('click', async () => {
    if (
      changed &&
      !confirm('Replace this draft? Download project JSON first if you want to keep your edits.')
    )
      return;
    load(project);
    await settle();
    original = editor.exportProjectJson();
    track();
    status.textContent =
      id === 'blank'
        ? 'Blank canvas opened. Choose a block or pattern.'
        : 'Walking tour restored. Open Content to change the title.';
  });
}

if (find('php-toggle')) {
  const { enablePreview } = await import('./preview.js');
  enablePreview(editor);
}

// Site style is separate from project files. Only Studio's validated, detached
// profile may be remembered. An imported project never opts into persistence.
export function connectSite(editor, base, pages, selectPage) {
  if (!('siteStyle' in editor)) return { showPage() {}, reset() {}, hasChanges: () => false };
  const document = editor.ownerDocument;
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = new URL('fonts/faces.css', base).href;
  document.head.append(fonts);

  editor.siteBaseFont = 'inter';
  editor.siteBaseColors = { heading: '#f4f8fc', body: '#bdcada' };
  const catalogue = pages.map((link) => ({
    id: link.dataset.demo,
    label: link.querySelector('strong').textContent,
  }));
  editor.addEventListener('studio-site-page', ({ detail }) => {
    const page = pages.find((link) => link.dataset.demo === detail);
    if (page) selectPage(page);
  });

  // Share root and channel views of this deployment, never other project sites
  // on a common Pages origin. Use a new key for an incompatible format.
  const key = 'studio-playground:site-style:v1:' + base.pathname;
  const remember = document.getElementById('remember-site');
  const status = document.getElementById('site-status');
  let storage;
  let remembered = false;
  remember.checked = false;
  try {
    storage = document.defaultView.localStorage;
    const saved = storage.getItem(key);
    if (saved !== null) {
      remembered = true;
      if (saved.length > 524288) throw new RangeError('Site profile is too large.');
      editor.siteStyle = JSON.parse(saved);
      remember.checked = true;
    }
  } catch {
    if (!storage) remember.disabled = true;
    status.textContent = !storage
      ? 'Device storage is unavailable. This tab can still share a style across examples.'
      : 'Could not load a saved site style. Using the demo style in this tab.';
  }

  function save() {
    try {
      storage.setItem(key, JSON.stringify(editor.siteStyle));
      remembered = true;
      status.textContent = '';
    } catch {
      remember.checked = false;
      status.textContent = 'Could not remember this style. Download it before leaving the page.';
    }
  }

  function forget(reset = false) {
    if (!storage) return;
    try {
      storage.removeItem(key);
      remembered = false;
      status.textContent = '';
    } catch {
      remember.checked = !reset;
      status.textContent = reset
        ? 'Reset in this tab. The saved design could return on reload. Check your browser storage settings.'
        : 'Could not remove the saved style. Check your browser storage settings.';
    }
  }

  remember.addEventListener('change', () => {
    if (remember.checked) save();
    else forget();
  });
  editor.addEventListener('studio-site-style-change', () => {
    if (remember.checked) save();
  });
  return {
    showPage(current) {
      // Studio already offers Edit current page. Only list the other destinations.
      editor.sitePages = catalogue.filter((page) => page.id !== current);
    },
    hasChanges() {
      return remembered || Object.keys(editor.siteStyle).length > 0;
    },
    reset() {
      // Replace the accepted style to discard both undo and redo history.
      // Revoke persistence first, even if a previous save failed.
      remember.checked = false;
      editor.siteStyle = {};
      forget(true);
    },
  };
}

// Site style is separate from project files. Only Studio's validated, detached
// profile may be remembered. An imported project never opts into persistence.
export function connectSite(editor, base, pages, selectPage) {
  if (!('siteStyle' in editor)) return () => {};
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
  remember.checked = false;
  try {
    storage = document.defaultView.localStorage;
    const saved = storage.getItem(key);
    if (saved !== null) {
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
      status.textContent = '';
    } catch {
      remember.checked = false;
      status.textContent = 'Could not remember this style. Download it before leaving the page.';
    }
  }

  remember.addEventListener('change', () => {
    if (remember.checked) {
      save();
      return;
    }
    try {
      storage.removeItem(key);
      status.textContent = '';
    } catch {
      remember.checked = true;
      status.textContent = 'Could not remove the saved style. Check your browser storage settings.';
    }
  });
  editor.addEventListener('studio-site-style-change', () => {
    if (remember.checked) save();
  });
  // Studio already offers Edit current page. Only list the other destinations.
  return (current) => {
    editor.sitePages = catalogue.filter((page) => page.id !== current);
  };
}

// The editor and its local canvas stay usable even if the PHP runtime fails to start.
export function enablePreview(editor, theme) {
  const button = document.getElementById('php-toggle');
  const status = document.getElementById('php-status');
  const panel = document.getElementById('php-result');
  const jump = document.querySelector('.return');
  const messageArea = document.getElementById('php-message');
  const frame = document.getElementById('php-page');
  const code = document.getElementById('markup');
  const workerURL = new URL('./worker.js', import.meta.url).href;
  let worker,
    policy,
    timer,
    url,
    active,
    pending,
    queued = false;
  let generation = 0;

  function clearResult() {
    frame.hidden = true;
    frame.removeAttribute('src');
    code.textContent = '';
    if (url) URL.revokeObjectURL(url);
    url = undefined;
  }

  function stop(message) {
    clearTimeout(timer);
    generation++;
    worker?.terminate();
    worker = active = pending = undefined;
    clearResult();
    panel.hidden = true;
    jump.hidden = true;
    messageArea.textContent = message;
    button.textContent = 'Start PHP preview';
    button.setAttribute('aria-pressed', 'false');
  }
  const fail = () => stop('PHP preview unavailable. Keep editing locally or try again.');
  function send() {
    if (!worker || active || !pending) return;
    active = pending;
    pending = undefined;
    worker.postMessage(active);
    timer = setTimeout(fail, 45000);
  }
  function refresh() {
    if (!worker || queued) return;
    queued = true;
    generation++;
    clearResult();
    status.textContent = 'Rendering the current draft…';
    queueMicrotask(() => {
      queued = false;
      if (!worker) return;
      try {
        pending = { id: generation, project: editor.exportProjectJson() };
        send();
      } catch {
        fail();
      }
    });
  }

  async function accept({ data }) {
    if (!worker || !active || data.id !== active.id) return;
    clearTimeout(timer);
    const attempt = active;
    active = undefined;
    if (attempt.id !== generation) {
      send();
      return;
    }
    if (!data.ok) {
      fail();
      return;
    }
    try {
      if (attempt.project !== editor.exportProjectJson()) {
        refresh();
        return;
      }
      // Display only the fixed Producer's typed response. No script or network in this opaque frame.
      let html = data.html;
      let brand = theme;
      // Allow only bundled local media. Never resolve a URL supplied by an imported project.
      if (html.includes('src="/brand/')) {
        const { default: pictures } = await import('./illustrations.js');
        if (!worker || attempt.id !== generation) return;
        html = html.replace(
          /(<img (?:data-studio-part="media" )?)src="(\/brand\/[a-z0-9-]+\.webp)"/gu,
          (_, tag, path) =>
            Object.hasOwn(pictures, path) ? tag + 'src="' + pictures[path] + '"' : tag,
        );
        brand = brand.replace(/url\((\/brand\/[a-z0-9-]+\.svg)\)/gu, (_, path) =>
          Object.hasOwn(pictures, path) ? 'url(' + pictures[path] + ')' : 'none',
        );
      }
      const css = encodeURIComponent(data.css + '\nbody {margin:0;background:#020713}\n' + brand);
      const documentText =
        '<!doctype html><html lang="en"><meta charset="utf-8">' +
        '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src data:; img-src data:; base-uri &#39;none&#39;; form-action &#39;none&#39;">' +
        '<link rel="stylesheet" href="data:text/css;charset=utf-8,' +
        css +
        '"><title>Local draft</title><main class="canvas-page" inert>' +
        html +
        '</main></html>';
      url = URL.createObjectURL(new Blob([documentText], { type: 'text/html;charset=utf-8' }));
      frame.src = url;
      frame.hidden = false;
      code.textContent =
        data.html +
        '\n\n/* Generated stylesheet */\n' +
        data.css +
        '\n\nRequested enhancements: ' +
        (data.enhancements.join(', ') || 'none');
      status.textContent = 'Current draft · Rendered locally with PHP';
    } catch {
      if (attempt.id === generation) fail();
    }
  }

  button.addEventListener('click', () => {
    if (worker) {
      stop('PHP stopped. Your draft stays in this tab.');
      return;
    }
    try {
      policy ??= globalThis.trustedTypes?.createPolicy('studio-worker', {
        createScriptURL(value) {
          if (value !== workerURL) throw new TypeError('Unknown worker');
          return value;
        },
      });
      worker = new Worker(policy?.createScriptURL(workerURL) ?? workerURL, { type: 'module' });
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = accept;
      button.textContent = 'Stop PHP preview';
      button.setAttribute('aria-pressed', 'true');
      panel.hidden = false;
      jump.hidden = false;
      messageArea.textContent = '';
      refresh();
    } catch {
      fail();
    }
  });
  editor.addEventListener('studio-contextual-change', refresh);
  editor.addEventListener('playground-replaced', refresh);
  button.disabled = false;
  window.addEventListener('pagehide', () => stop('PHP stopped.'));
}

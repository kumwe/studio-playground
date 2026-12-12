import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { verifyBrowser } from '../release.mjs';

const version = '1.0.0';
const digest = (text, encoding) => createHash('sha256').update(text).digest(encoding);
const corpusManifestDigest = 'sha256-' + digest('test corpus', 'base64');

// Only the release record, manifest and two runtime scripts are needed for this boundary.
function archive(change = () => {}) {
  const names = [
    'studio',
    'studio-core',
    'studio-media',
    'studio-preview',
    'studio-protocol',
    'studio-renderer-web',
    'studio-rich-text',
    'studio-testkit',
  ];
  const record = {
    kind: 'studio-release',
    release: version,
    corpusManifestDigest,
    packages: Object.fromEntries(names.map((name) => ['@kumwe/' + name, version])),
  };
  const files = new Map();
  function script(stem, role, source) {
    const contentHash = digest(source, 'hex');
    const path = `assets/studio-${stem}-${contentHash.slice(0, 16)}.min.js`;
    files.set(path, source);
    return {
      path,
      role,
      contentHash,
      mediaType: 'text/javascript',
      minified: true,
      bytes: Buffer.byteLength(source),
      budgetBytes: 128,
      integrity: 'sha256-' + digest(source, 'base64'),
    };
  }
  const editor = script('browser', 'browser-module', 'export function mountStudio(){}');
  const runtime = script('enhancements', 'enhancement-runtime', '(()=>{})();');
  const manifest = {
    kind: 'studio-browser-assets',
    schemaVersion: 1,
    release: { version, corpusManifestDigest },
    module: { format: 'esm', entryPoint: editor.path, exports: ['mountStudio'] },
    enhancementRuntime: { entryPoint: runtime.path },
    assets: [editor, runtime],
  };
  change({ manifest, record, editor, runtime, files });
  files.set('studio-assets.json', JSON.stringify(manifest));
  files.set('studio-release.json', JSON.stringify(record));
  const root = mkdtempSync(join(tmpdir(), 'studio-release-'));
  const folder = 'studio-browser-' + version;
  try {
    mkdirSync(join(root, folder, 'assets'), { recursive: true });
    for (const [path, text] of files) writeFileSync(join(root, folder, path), text);
    return execFileSync('tar', ['-cf', '-', folder], { cwd: root });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('a consistent release returns the verified authoring module', () => {
  const { entry, files } = verifyBrowser(archive(), version);
  assert.equal(files.get(entry).toString(), 'export function mountStudio(){}');
});

function reject(name, message, change) {
  test('reject ' + name, () => {
    const bytes = archive(change);
    assert.throws(() => verifyBrowser(bytes, version), message);
  });
}

reject('mixed package versions', /Unexpected Studio release/, ({ record }) => {
  record.packages['@kumwe/studio-core'] = '1.0.1';
});
reject('different corpus', /Unexpected Studio release/, ({ manifest }) => {
  manifest.release.corpusManifestDigest = 'invalid';
});
reject('duplicate path', /Invalid browser asset path/, ({ manifest, editor }) => {
  manifest.assets.push(editor);
});
reject('changed bytes of equal length', /Asset integrity failure/, ({ files, editor }) => {
  files.set(editor.path, files.get(editor.path).replace('mount', 'Mount'));
});
reject('missing runtime role', /enhancement-runtime/, ({ runtime }) => {
  runtime.role = 'documentation';
});
reject('duplicate editor role', /browser-module/, ({ runtime }) => {
  runtime.role = 'browser-module';
});
reject('misdirected runtime', /enhancement-runtime/, ({ manifest, editor }) => {
  manifest.enhancementRuntime.entryPoint = editor.path;
});
reject('exceeded module budget', /browser-module/, ({ editor }) => {
  editor.budgetBytes = editor.bytes - 1;
});

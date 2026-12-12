import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { text } from 'node:stream/consumers';
import { isDeepStrictEqual } from 'node:util';

// Build-time only, for the repository's own tour. Visitor imports always go directly to Studio.
export async function createTour(distribution, sourceText) {
  const module = distribution.files.get(distribution.entry).toString('base64');
  const child = spawn(process.execPath, ['--permission', import.meta.filename], {
    env: {},
    timeout: 15_000,
  });
  child.stdin.end(JSON.stringify({ module, sourceText }));
  const [output, diagnostic, [exit]] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, 'close'),
  ]);
  if (exit !== 0 || !output) {
    throw new Error(`Studio ${distribution.version} cannot open the tour. ${diagnostic.trim()}`);
  }
  return output;
}

function prepare(studio, sourceText) {
  const project = JSON.parse(sourceText);
  const blueprint = project.state.blueprint;
  const current = studio.createStudioStandaloneProject().state.blueprint.dependencyLock;
  const original = blueprint.dependencyLock;
  if (!isDeepStrictEqual(current.theme, original.theme)) {
    throw new Error('The sample theme changed. Review the tour before publishing.');
  }

  // Studio requires every built-in block in the lock, including those absent from the page.
  // Adopt only unrelated catalogue changes. A block used by the tour must still match exactly.
  const pending = [...blueprint.roots];
  while (pending.length) {
    const node = pending.pop();
    const previous = original.blocks.find(
      (block) => block.type === node.type && block.version === node.version,
    );
    if (!previous || !current.blocks.some((block) => isDeepStrictEqual(block, previous))) {
      throw new Error(`Review the tour's dependency on ${node.type}@${node.version}.`);
    }
    for (const children of Object.values(node.slots)) pending.push(...children);
  }
  original.blocks = current.blocks;
  const canonical = studio.serializeStudioStandaloneProject(
    studio.parseStudioStandaloneProject(project),
  );
  if (!isDeepStrictEqual(JSON.parse(canonical), project)) {
    throw new Error(
      'Studio changed the sample during validation. Review the tour before publishing.',
    );
  }
  return canonical;
}

if (process.argv[1] === import.meta.filename) {
  try {
    const { module, sourceText } = JSON.parse(await text(process.stdin));
    // Lit references these globals at module initialization. No elements are constructed or rendered.
    globalThis.HTMLElement = class {};
    globalThis.document = { createTreeWalker: () => ({}) };
    const studio = await import('data:text/javascript;base64,' + module);
    process.stdout.write(prepare(studio, sourceText));
  } catch (error) {
    process.stderr.write(error.message);
    process.exitCode = 1;
  }
}

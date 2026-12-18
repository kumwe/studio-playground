import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Only the checked-in package lock determines which files can become font sources.
// The public editor, downloads and generated CSS never refer to a font CDN.
export function buildFonts(put) {
  const { devDependencies } = JSON.parse(readFileSync(join(import.meta.dirname, 'package.json')));
  const notices = [];
  const rules = [];
  for (const name of Object.keys(devDependencies).filter((key) => key.startsWith('@fontsource'))) {
    const read = (path) => readFileSync(join(import.meta.dirname, 'node_modules', name, path));
    const { family, id, variable, weights } = JSON.parse(read('metadata.json'));
    const ranges = JSON.parse(read('unicode.json'));
    notices.push(name + '@' + devDependencies[name] + '\n' + read('LICENSE'));
    const axis = variable?.wght;
    const choices = axis ? ['wght'] : weights.filter((weight) => [400, 500, 700].includes(weight));
    for (const subset of ['latin', 'latin-ext']) {
      for (const style of ['normal', 'italic']) {
        for (const choice of choices) {
          const weight = axis ? axis.min + ' ' + axis.max : choice;
          const file = [id, subset, choice, style].join('-') + '.woff2';
          put('fonts/' + file, read('files/' + file));
          rules.push(`@font-face {
  font-family: '${family}';
  font-style: ${style};
  font-weight: ${weight};
  font-display: swap;
  src: url('./${file}') format('woff2');
  unicode-range: ${ranges[subset]};
}`);
        }
      }
    }
  }
  put('fonts/faces.css', rules.join('\n') + '\n');
  put('fonts/LICENSES.txt', notices.join('\n\n'));
  return notices.join('\n\n');
}

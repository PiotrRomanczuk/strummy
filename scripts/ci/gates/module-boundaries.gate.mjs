// Gate: imports against the order of the module layers (structure.md S12). The
// map is lib/config/module-map.mjs: every source file belongs to one module, a
// module to one layer, and a file may import only its own layer or a lower one.
// Items, one per importing file and imported file:
//   order: <from> -> <to> | <file> -> <target>   a run-time import upward
//   type: <from> -> <to> | <file> -> <target>    only `import type` upward
//   unowned: <file>                              no pattern of the map matches
// Tests, mocks and lib/testing/ are exempt, as importers and as targets.
import { readText, trackedFiles } from './lib.mjs';
import { readImportKinds, resolveSpecifier } from './module-imports.mjs';
import { LAYERS, MODULES, PATHS } from '../../../lib/config/module-map.mjs';

const SOURCE = /^(app|components|lib|hooks|schemas|types)\/.+\.(tsx?|mts|mjs|jsx?)$/;
const EXEMPT =
  /(\.(test|spec|fixture|type-test)\.[^/]+$)|(^|\/)__tests__\/|(^|\/)__mocks__\/|^lib\/testing\//;

/** True for a source file the gate reads (tests and test infrastructure are not). */
export const isScanned = (file) => SOURCE.test(file) && !EXEMPT.test(file);

/** Module id owning `file`: the first PATHS pattern that matches, or null. */
export function moduleOf(file, paths = PATHS) {
  for (const [pattern, id] of paths) if (pattern.test(file)) return id;
  return null;
}

/** Position of a module's layer, bottom = 0; -1 for an id that is not on the map. */
export function rankOf(id, modules = MODULES, layers = LAYERS) {
  return layers.indexOf(modules[id]);
}

/** True when a file of module `from` may not import module `to`: `to` sits in a higher layer. */
export function isUpward(from, to, modules = MODULES, layers = LAYERS) {
  return rankOf(from, modules, layers) < rankOf(to, modules, layers);
}

/** Items for one file: every upward import it makes. */
function fileItems(file, from, text, tracked) {
  const items = [];
  for (const [spec, kind] of readImportKinds(text)) {
    const target = resolveSpecifier(file, spec, tracked);
    if (!target || target === file || !isScanned(target)) continue;
    const to = moduleOf(target);
    if (!to || !isUpward(from, to)) continue;
    const prefix = kind === 'type' ? 'type' : 'order';
    items.push(`${prefix}: ${from} -> ${to} | ${file} -> ${target}`);
  }
  return items;
}

const gate = {
  id: 'module-boundaries',
  title: 'Imports against the module layer order, and source files not on the module map',
  why: `Layers bottom -> top: ${LAYERS.join(' < ')}. A lower layer never imports a higher one: move the shared code down, or let the higher module call the lower one. A new directory goes on the map (lib/config/module-map.mjs) before it gets code.`,
  collect(repoRoot) {
    const files = trackedFiles(repoRoot);
    const tracked = new Set(files);
    const items = [];
    for (const file of files.filter(isScanned)) {
      const from = moduleOf(file);
      if (!from) {
        items.push(`unowned: ${file}`);
        continue;
      }
      items.push(...fileItems(file, from, readText(repoRoot, file), tracked));
    }
    return [...new Set(items)].sort();
  },
};

export default gate;

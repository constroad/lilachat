import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * `ui/Modal` is an overlay: it is drawn by the chat's `OverlayHost`, higher in the tree than the screen that opens it,
 * so a context provided by the screen does not reach what the overlay draws (unlike a native `Modal`, a portal).
 * APK E2E 30/12: in «Recorrido» (the full map, an overlay) «Guardar aquí» did nothing — `MarkHereSheet` read no
 * `ServiceScopeContext` and returned in silence. Rule: an overlay of the work map that draws the map surface or the
 * mark sheet provides again, inside it, the two contexts those read.
 */
const SOURCE = join(__dirname, '..');
const WORK_MAP = join(SOURCE, 'spaces', 'clients', 'workMap');
const READERS = /^(WorkMapSurface|MarkHereSheet)$/;
const NEEDED = ['ServiceScopeContext.Provider', 'MapTramosContext.Provider'];

const sourceFiles = (dir: string): string[] => readdirSync(dir).filter((name) => /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)).map((name) => join(dir, name));
const overlayModalIn = (text: string): boolean => /import \{[^}]*\bModal\b[^}]*\} from '(\.\.\/)+ui\/Modal'/.test(text);

/** `file:line missing X` for each overlay `<Modal>` that draws a reader without re-providing a context. */
function overlaysLosingContexts(path: string): string[] {
  const text = readFileSync(path, 'utf8');
  if (!overlayModalIn(text)) return [];
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(file) === 'Modal') {
      const tags = new Set<string>();
      const collect = (inner: ts.Node) => {
        if (ts.isJsxOpeningElement(inner) || ts.isJsxSelfClosingElement(inner)) tags.add(inner.tagName.getText(file));
        ts.forEachChild(inner, collect);
      };
      collect(node);
      if ([...tags].some((tag) => READERS.test(tag))) {
        const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
        // `MapContexts` (workMap/mapContexts.tsx) gives both again.
        for (const provider of tags.has('MapContexts') ? [] : NEEDED.filter((one) => !tags.has(one))) found.push(`${path.replace(SOURCE, 'src')}:${line} missing ${provider}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe('overlays of the work map keep its contexts', () => {
  it('every ui/Modal that draws the map surface or the mark sheet re-provides the service scope and the tramos', () => {
    // Arrange
    const files = sourceFiles(WORK_MAP);
    // Act
    const missing = files.flatMap(overlaysLosingContexts);
    // Assert
    expect(files.some((path) => overlayModalIn(readFileSync(path, 'utf8')))).toBe(true);
    expect(missing).toEqual([]);
  });
});

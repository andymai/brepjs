/**
 * Collects the declarations that the exports of a built package reach. The type
 * checker resolves each name, so the result declares each type that it uses.
 */

import ts from 'typescript';
import { dirname } from 'node:path';

/** The content of the module, or of the namespace that keeps its own declarations. */
export interface TypeScope {
  /** Declaration text by the name that it declares. */
  declarations: Map<string, string>;
  /** Specifiers of the export list, such as `cut`, `type Edge` or `cutAll_1 as cutAll`. */
  exports: string[];
}

// These keys of the shape brands stay undeclared. With them, TypeScript rejects
// each example that casts a compound to a solid.
// TODO: remove this list when no example has such a cast.
const UNDECLARED = new Set(['__brand', '__dim']);

/**
 * @param entry - The `index.d.ts` of the package.
 * @param namespace - The barrel namespace whose declarations stay in it, because
 *   their names occur in the module too. Its files are in the folder of this name.
 */
export function bundleTypes(
  entry: string,
  namespace: string
): { module: TypeScope; namespace: TypeScope } {
  const program = ts.createProgram([entry], {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    types: [],
  });
  const checker = program.getTypeChecker();
  const entryFile = program.getSourceFile(entry);
  const root = entryFile && checker.getSymbolAtLocation(entryFile);
  if (!root) throw new Error(`Missing ${entry}. Build the package first.`);
  // On Windows, `entry` has backslashes, but TypeScript writes each file name with slashes.
  const dist = `${dirname(entryFile.fileName)}/`;
  const outer: TypeScope = { declarations: new Map(), exports: [] };
  const inner: TypeScope = { declarations: new Map(), exports: [] };
  const names = new Map<ts.Symbol, string>();
  const outerNamesInInner = new Set<string>();

  function follow(symbol: ts.Symbol): ts.Symbol {
    return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  }

  /** The top-level statements of the package that declare a symbol. */
  function statementsOf(symbol: ts.Symbol): ts.Statement[] {
    const statements = new Set<ts.Statement>();
    for (const declaration of symbol.declarations ?? []) {
      const node = ts.isVariableDeclaration(declaration) ? declaration.parent.parent : declaration;
      if (node.parent && ts.isSourceFile(node.parent) && node.parent.fileName.startsWith(dist))
        statements.add(node as ts.Statement);
    }
    return [...statements];
  }

  function scopeOf(symbol: ts.Symbol): TypeScope {
    const file = statementsOf(symbol)[0]?.getSourceFile().fileName;
    return file?.startsWith(`${dist}${namespace}/`) ? inner : outer;
  }

  /** The name of a symbol in the output. The first call for a symbol selects it. */
  function nameOf(symbol: ts.Symbol, wanted = symbol.name): string {
    const known = names.get(symbol);
    if (known !== undefined) return known;
    const { declarations } = scopeOf(symbol);
    if (wanted === 'default') throw new Error('A private default export needs a name.');
    let name = wanted;
    for (let i = 1; declarations.has(name); i++) name = `${wanted}_${i}`;
    names.set(symbol, name);
    declarations.set(name, '');
    return name;
  }

  function print(statement: ts.Statement, scope: TypeScope): string {
    const source = statement.getSourceFile().text;
    let text = '';
    let position = statement.getFullStart();

    function rename(start: number, end: number, reference: ts.Symbol | undefined): void {
      const symbol = reference && follow(reference);
      if (!symbol || UNDECLARED.has(symbol.name) || statementsOf(symbol).length === 0) return;
      const target = scopeOf(symbol);
      let name = nameOf(symbol);
      if (target === inner && scope === outer) name = `${namespace}.${name}`;
      if (target === outer && scope === inner) outerNamesInInner.add(name);
      text += source.slice(position, start) + name;
      position = end;
    }

    function visit(node: ts.Node): void {
      if (ts.isImportTypeNode(node) && node.qualifier) {
        rename(node.getStart(), node.qualifier.end, checker.getSymbolAtLocation(node.qualifier));
        node.typeArguments?.forEach(visit);
      } else if (ts.isQualifiedName(node)) {
        const left = checker.getSymbolAtLocation(node.left);
        if (left && follow(left).flags & ts.SymbolFlags.ValueModule)
          rename(node.getStart(), node.end, checker.getSymbolAtLocation(node.right));
        else visit(node.left);
      } else if (ts.isIdentifier(node)) {
        const symbol = checker.getSymbolAtLocation(node);
        if (symbol && follow(symbol).flags & ts.SymbolFlags.ValueModule)
          throw new Error(
            `Cannot resolve the prefix "${node.text}" in ${node.getSourceFile().fileName}.`
          );
        rename(node.getStart(), node.end, symbol);
      } else ts.forEachChild(node, visit);
    }
    visit(statement);
    return (text + source.slice(position, statement.end)).trim();
  }

  function isTypeOnly(symbol: ts.Symbol): boolean {
    for (let link = symbol; link.flags & ts.SymbolFlags.Alias;) {
      if (link.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)) return true;
      const next = checker.getImmediateAliasedSymbol(link);
      if (!next) break;
      link = next;
    }
    return !(follow(symbol).flags & ts.SymbolFlags.Value);
  }

  // Barrel namespaces (`export * as booleans from ...`) by name.
  const barrels = new Map<string, ts.Symbol>();

  function exportList(module: ts.Symbol): string[] {
    return checker.getExportsOfModule(module).map((symbol) => {
      const target = follow(symbol);
      if (target.flags & ts.SymbolFlags.ValueModule) {
        barrels.set(symbol.name, target);
        return symbol.name;
      }
      const name = nameOf(target, symbol.name);
      const specifier = name === symbol.name ? name : `${name} as ${symbol.name}`;
      return isTypeOnly(symbol) ? `type ${specifier}` : specifier;
    });
  }

  // The exports select their names first, so a private declaration gets the suffix.
  outer.exports.push(...exportList(root));
  const own = barrels.get(namespace);
  if (!own) throw new Error(`${entry} has no namespace "${namespace}".`);
  inner.exports.push(...exportList(own));
  barrels.delete(namespace);
  const barrelTexts = [...barrels].map(([name, module]): [string, string] => [
    name,
    `declare namespace ${name} {\n    export { ${exportList(module).join(', ')} };\n}`,
  ]);

  // `print` adds each declaration that the text needs, so the map grows in the loop.
  const printed: { name: string; scope: TypeScope; first: ts.Statement; text: string }[] = [];
  for (const [symbol, name] of names) {
    const scope = scopeOf(symbol);
    const statements = statementsOf(symbol);
    const [first] = statements;
    if (!first) throw new Error(`"${name}" has no declaration in the package.`);
    const text = statements.map((statement) => print(statement, scope)).join('\n');
    printed.push({ name, scope, first, text });
  }

  // The order of the source keeps a private declaration next to the ones that use it.
  const files = [...new Set(printed.map(({ first }) => first.getSourceFile()))];
  const rank = new Map(files.map((file, index) => [file, index]));
  const rankOf = (node: ts.Node): number => rank.get(node.getSourceFile()) ?? 0;
  printed.sort((a, b) => rankOf(a.first) - rankOf(b.first) || a.first.pos - b.first.pos);
  for (const { name, scope, text } of printed) {
    scope.declarations.delete(name);
    scope.declarations.set(name, text);
  }
  for (const [name, text] of barrelTexts) outer.declarations.set(name, text);
  for (const name of outerNamesInInner)
    if (inner.declarations.has(name)) throw new Error(`"${namespace}" hides the name "${name}".`);

  return { module: outer, namespace: inner };
}

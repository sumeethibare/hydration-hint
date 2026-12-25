import path from "node:path";
import ts from "typescript";
import type { HintLocation } from "../rules/types.js";

const EFFECT_HOOK_NAMES = new Set([
  "useEffect",
  "useLayoutEffect",
  "useInsertionEffect",
]);

const CALLBACK_HOOK_NAMES = new Set(["useCallback"]);

const BROWSER_GUARD_GLOBALS = new Set([
  "window",
  "document",
  "navigator",
  "location",
  "localStorage",
  "sessionStorage",
  "matchMedia",
  "globalThis",
]);

export interface ParsedSource {
  filePath: string;
  content: string;
  sourceFile: ts.SourceFile;
  hasUseClientDirective: boolean;
  hasJsxInSubtree(node: ts.Node): boolean;
  getLocation(node: ts.Node): HintLocation;
  getSnippet(node: ts.Node): string;
}

function getScriptKind(filePath: string): ts.ScriptKind {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".tsx":
      return ts.ScriptKind.TSX;
    case ".jsx":
      return ts.ScriptKind.JSX;
    case ".ts":
    case ".mts":
    case ".cts":
      return ts.ScriptKind.TS;
    case ".js":
    case ".mjs":
    case ".cjs":
      return ts.ScriptKind.JS;
    default:
      return ts.ScriptKind.TSX;
  }
}

export function hasUseClientDirective(sourceFile: ts.SourceFile): boolean {
  for (const statement of sourceFile.statements) {
    if (
      ts.isExpressionStatement(statement) &&
      ts.isStringLiteral(statement.expression)
    ) {
      if (statement.expression.text === "use client") {
        return true;
      }
      continue;
    }
    break;
  }
  return false;
}

export function parseSource(filePath: string, content: string): ParsedSource {
  const scriptKind = getScriptKind(filePath);
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );

  const jsxCache = new WeakMap<ts.Node, boolean>();

  function hasJsxInSubtree(root: ts.Node): boolean {
    const cached = jsxCache.get(root);
    if (cached !== undefined) {
      return cached;
    }

    let found = false;
    function visit(node: ts.Node): void {
      if (found) return;
      if (
        ts.isJsxElement(node) ||
        ts.isJsxSelfClosingElement(node) ||
        ts.isJsxFragment(node)
      ) {
        found = true;
        return;
      }
      // Do not peek into nested named component declarations when checking JSX ownership
      if (
        node !== root &&
        (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node))
      ) {
        return;
      }
      ts.forEachChild(node, visit);
    }

    visit(root);
    jsxCache.set(root, found);
    return found;
  }

  function getLocation(node: ts.Node): HintLocation {
    const start = node.getStart(sourceFile);
    const { line, character } = sourceFile.getLineAndCharacterOfPosition(start);
    return {
      file: filePath,
      line: line + 1,
      column: character + 1,
    };
  }

  function getSnippet(node: ts.Node): string {
    const text = node.getText(sourceFile).replace(/\s+/g, " ").trim();
    if (text.length <= 120) {
      return text;
    }
    return `${text.slice(0, 117)}...`;
  }

  return {
    filePath,
    content,
    sourceFile,
    hasUseClientDirective: hasUseClientDirective(sourceFile),
    hasJsxInSubtree,
    getLocation,
    getSnippet,
  };
}

function getCalleeName(expression: ts.Expression): string | undefined {
  if (ts.isIdentifier(expression)) {
    return expression.text;
  }
  if (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "React"
  ) {
    return expression.name.text;
  }
  return undefined;
}

function isFunctionLike(node: ts.Node): node is ts.FunctionLikeDeclarationBase {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node)
  );
}

function getFunctionName(fn: ts.FunctionLikeDeclarationBase): string | undefined {
  if (ts.isFunctionDeclaration(fn) || ts.isFunctionExpression(fn)) {
    if (fn.name && ts.isIdentifier(fn.name)) {
      return fn.name.text;
    }
  }
  if (ts.isMethodDeclaration(fn) && ts.isIdentifier(fn.name)) {
    return fn.name.text;
  }
  const parent = fn.parent;
  if (
    parent &&
    ts.isVariableDeclaration(parent) &&
    ts.isIdentifier(parent.name)
  ) {
    return parent.name.text;
  }
  if (
    parent &&
    ts.isPropertyAssignment(parent) &&
    ts.isIdentifier(parent.name)
  ) {
    return parent.name.text;
  }
  if (
    parent &&
    ts.isBinaryExpression(parent) &&
    parent.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    ts.isIdentifier(parent.left)
  ) {
    return parent.left.text;
  }
  return undefined;
}

function isReactWrapperCall(call: ts.CallExpression): boolean {
  const name = getCalleeName(call.expression);
  return name === "memo" || name === "forwardRef";
}

function isInsideHookCallback(node: ts.Node, hookNames: Set<string>): boolean {
  let current: ts.Node | undefined = node;
  while (current && current.parent) {
    const parent: ts.Node = current.parent;
    if (
      ts.isCallExpression(parent) &&
      parent.arguments.length > 0 &&
      parent.arguments[0] === current
    ) {
      const callee = getCalleeName(parent.expression);
      if (callee && hookNames.has(callee)) {
        return true;
      }
    }
    current = parent;
  }
  return false;
}

export function isInsideEffect(node: ts.Node): boolean {
  return isInsideHookCallback(node, EFFECT_HOOK_NAMES);
}

export function isInsideUseCallback(node: ts.Node): boolean {
  return isInsideHookCallback(node, CALLBACK_HOOK_NAMES);
}

export function isInsideEventHandler(node: ts.Node): boolean {
  let current: ts.Node | undefined = node;
  while (current) {
    if (isFunctionLike(current)) {
      const parent: ts.Node | undefined = current.parent;

      // JSX event attribute: onClick={() => ...}, onChange={function() { ... }}
      if (
        parent &&
        ts.isJsxExpression(parent) &&
        parent.parent &&
        ts.isJsxAttribute(parent.parent) &&
        ts.isIdentifier(parent.parent.name)
      ) {
        const attrName = parent.parent.name.text;
        if (/^on[A-Z]/.test(attrName) || attrName === "ref") {
          return true;
        }
      }

      // Named handler function: function handleClick() {}, const onSubmit = () => {}
      const fnName = getFunctionName(current);
      if (fnName && /^(handle|on)[A-Z]/.test(fnName)) {
        return true;
      }
    }
    current = current.parent;
  }
  return false;
}

export function isInTypePosition(node: ts.Node): boolean {
  let current: ts.Node | undefined = node;
  while (current) {
    if (
      ts.isTypeNode(current) ||
      ts.isTypeParameterDeclaration(current) ||
      ts.isInterfaceDeclaration(current) ||
      ts.isTypeAliasDeclaration(current) ||
      ts.isHeritageClause(current) ||
      ts.isTypeOnlyImportDeclaration(current)
    ) {
      return true;
    }
    if (
      current.parent &&
      ts.isTypeReferenceNode(current.parent)
    ) {
      return true;
    }
    current = current.parent;
  }
  return false;
}

function isClassRenderMethod(fn: ts.FunctionLikeDeclarationBase): boolean {
  if (!ts.isMethodDeclaration(fn) || !ts.isIdentifier(fn.name)) {
    return false;
  }
  if (fn.name.text !== "render") {
    return false;
  }
  const parent = fn.parent;
  return Boolean(parent && (ts.isClassDeclaration(parent) || ts.isClassExpression(parent)));
}

function isClassLifecycleMethod(fn: ts.FunctionLikeDeclarationBase): boolean {
  if (!ts.isMethodDeclaration(fn) || !ts.isIdentifier(fn.name)) {
    return false;
  }
  return (
    fn.name.text === "componentDidMount" ||
    fn.name.text === "componentDidUpdate" ||
    fn.name.text === "componentWillUnmount" ||
    fn.name.text === "componentDidCatch"
  );
}

function isComponentOrHookFunction(
  fn: ts.FunctionLikeDeclarationBase,
  source: ParsedSource,
): boolean {
  if (isClassRenderMethod(fn)) {
    return true;
  }
  if (isClassLifecycleMethod(fn)) {
    return false;
  }

  // Wrapped in React.memo(...) or React.forwardRef(...)
  let wrapper: ts.Node | undefined = fn.parent;
  while (wrapper && ts.isParenthesizedExpression(wrapper)) {
    wrapper = wrapper.parent;
  }
  if (wrapper && ts.isCallExpression(wrapper) && isReactWrapperCall(wrapper)) {
    return true;
  }

  const name = getFunctionName(fn);
  if (name) {
    if (/^[A-Z]/.test(name)) {
      return true;
    }
    if (/^use[A-Z]/.test(name)) {
      return true;
    }
  }

  // Contains JSX in its body (e.g. anonymous default export component or render helper)
  if (fn.body && source.hasJsxInSubtree(fn.body)) {
    return true;
  }

  return false;
}

function isInlineRenderCallback(fn: ts.FunctionLikeDeclarationBase): boolean {
  if (!ts.isArrowFunction(fn) && !ts.isFunctionExpression(fn)) {
    return false;
  }
  if (getFunctionName(fn)) {
    return false;
  }
  const parent = fn.parent;
  if (!parent) return false;
  // Direct callback to array/render helpers or useMemo inside a component
  if (ts.isCallExpression(parent)) {
    if (isReactWrapperCall(parent)) {
      return false;
    }
    const callee = getCalleeName(parent.expression);
    if (callee && (EFFECT_HOOK_NAMES.has(callee) || CALLBACK_HOOK_NAMES.has(callee))) {
      return false;
    }
    return true;
  }
  // Inline IIFE or parenthesized arrow
  if (ts.isParenthesizedExpression(parent)) {
    return true;
  }
  return false;
}

/**
 * Returns true if the given AST node executes in a React component/hook render path
 * (not inside effects, event handlers, ref callbacks, useCallback, or non-component helpers).
 */
export function isInsideRenderContext(
  node: ts.Node,
  source: ParsedSource,
): boolean {
  if (isInTypePosition(node)) {
    return false;
  }
  if (isInsideEffect(node) || isInsideUseCallback(node) || isInsideEventHandler(node)) {
    return false;
  }

  // Walk upward to find the owning named/top-level function
  let current: ts.Node | undefined = node;
  let foundAnyFunction = false;

  while (current) {
    if (isFunctionLike(current)) {
      foundAnyFunction = true;
      if (isClassLifecycleMethod(current)) {
        return false;
      }
      if (isComponentOrHookFunction(current, source)) {
        return true;
      }
      if (isInlineRenderCallback(current)) {
        // Keep walking up to see whether the enclosing function is a component/hook
        current = current.parent;
        continue;
      }
      // Reached a named non-component helper function (e.g., function formatDate() {})
      return false;
    }
    current = current.parent;
  }

  // Module-level code outside any component/hook function
  return !foundAnyFunction ? false : false;
}

export interface TypeofCheck {
  target: string;
  /** True when the condition means "is defined" (e.g. `typeof window !== "undefined"`). */
  isDefinedCheck: boolean;
}

function unwrapParens(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (ts.isParenthesizedExpression(current)) {
    current = current.expression;
  }
  return current;
}

/**
 * Recognizes `typeof window !== "undefined"`, `typeof document === "undefined"`,
 * `"undefined" !== typeof window`, and negated forms.
 */
export function parseTypeofUndefinedCheck(expr: ts.Expression): TypeofCheck | undefined {
  const inner = unwrapParens(expr);

  if (
    ts.isPrefixUnaryExpression(inner) &&
    inner.operator === ts.SyntaxKind.ExclamationToken
  ) {
    const nested = parseTypeofUndefinedCheck(inner.operand);
    if (!nested) return undefined;
    return {
      target: nested.target,
      isDefinedCheck: !nested.isDefinedCheck,
    };
  }

  if (!ts.isBinaryExpression(inner)) {
    return undefined;
  }

  const op = inner.operatorToken.kind;
  const isNotEq =
    op === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
    op === ts.SyntaxKind.ExclamationEqualsToken;
  const isEq =
    op === ts.SyntaxKind.EqualsEqualsEqualsToken ||
    op === ts.SyntaxKind.EqualsEqualsToken;

  if (!isNotEq && !isEq) {
    return undefined;
  }

  const left = unwrapParens(inner.left);
  const right = unwrapParens(inner.right);

  let typeofExpr: ts.TypeOfExpression | undefined;
  let strExpr: ts.StringLiteral | undefined;

  if (ts.isTypeOfExpression(left) && ts.isStringLiteral(right)) {
    typeofExpr = left;
    strExpr = right;
  } else if (ts.isStringLiteral(left) && ts.isTypeOfExpression(right)) {
    typeofExpr = right;
    strExpr = left;
  }

  if (!typeofExpr || !strExpr || strExpr.text !== "undefined") {
    return undefined;
  }

  const operand = unwrapParens(typeofExpr.expression);
  if (!ts.isIdentifier(operand)) {
    return undefined;
  }

  return {
    target: operand.text,
    isDefinedCheck: isNotEq,
  };
}

function conditionGuardsGlobal(expr: ts.Expression, globalName: string): boolean {
  const inner = unwrapParens(expr);
  const direct = parseTypeofUndefinedCheck(inner);
  if (direct && direct.isDefinedCheck) {
    return direct.target === globalName || BROWSER_GUARD_GLOBALS.has(direct.target);
  }
  if (
    ts.isBinaryExpression(inner) &&
    inner.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
  ) {
    return (
      conditionGuardsGlobal(inner.left, globalName) ||
      conditionGuardsGlobal(inner.right, globalName)
    );
  }
  return false;
}

function conditionMeansUndefined(expr: ts.Expression, globalName: string): boolean {
  const inner = unwrapParens(expr);
  const direct = parseTypeofUndefinedCheck(inner);
  if (direct && !direct.isDefinedCheck) {
    return direct.target === globalName || BROWSER_GUARD_GLOBALS.has(direct.target);
  }
  if (
    ts.isBinaryExpression(inner) &&
    inner.operatorToken.kind === ts.SyntaxKind.BarBarToken
  ) {
    return (
      conditionMeansUndefined(inner.left, globalName) ||
      conditionMeansUndefined(inner.right, globalName)
    );
  }
  return false;
}

function statementAlwaysExits(stmt: ts.Statement): boolean {
  if (ts.isReturnStatement(stmt) || ts.isThrowStatement(stmt)) {
    return true;
  }
  if (ts.isBlock(stmt)) {
    const last = stmt.statements[stmt.statements.length - 1];
    return Boolean(last && statementAlwaysExits(last));
  }
  return false;
}

/**
 * Returns true if `node` is guarded by a `typeof window !== "undefined"` (or matching)
 * check via `if`, ternary, logical `&&`/`||`, or early return.
 */
export function isGuardedByTypeof(node: ts.Node, globalName: string): boolean {
  let current: ts.Node | undefined = node;

  while (current && current.parent) {
    const parent: ts.Node = current.parent;

    // if (typeof window !== "undefined") { <here> } else { ... }
    if (ts.isIfStatement(parent)) {
      if (parent.thenStatement === current && conditionGuardsGlobal(parent.expression, globalName)) {
        return true;
      }
      if (parent.elseStatement === current && conditionMeansUndefined(parent.expression, globalName)) {
        return true;
      }
    }

    // typeof window !== "undefined" ? <here> : fallback
    // typeof window === "undefined" ? fallback : <here>
    if (ts.isConditionalExpression(parent)) {
      if (parent.whenTrue === current && conditionGuardsGlobal(parent.condition, globalName)) {
        return true;
      }
      if (parent.whenFalse === current && conditionMeansUndefined(parent.condition, globalName)) {
        return true;
      }
    }

    // typeof window !== "undefined" && <here>
    if (
      ts.isBinaryExpression(parent) &&
      parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
      parent.right === current &&
      conditionGuardsGlobal(parent.left, globalName)
    ) {
      return true;
    }

    // typeof window === "undefined" || <here>
    if (
      ts.isBinaryExpression(parent) &&
      parent.operatorToken.kind === ts.SyntaxKind.BarBarToken &&
      parent.right === current &&
      conditionMeansUndefined(parent.left, globalName)
    ) {
      return true;
    }

    // Early return guard in enclosing block:
    // if (typeof window === "undefined") return null;
    // return window.innerWidth;
    if (ts.isBlock(parent) || ts.isSourceFile(parent)) {
      const statements = parent.statements;
      const idx = statements.indexOf(current as ts.Statement);
      if (idx > 0) {
        for (let i = 0; i < idx; i++) {
          const prev = statements[i];
          if (
            prev &&
            ts.isIfStatement(prev) &&
            conditionMeansUndefined(prev.expression, globalName) &&
            statementAlwaysExits(prev.thenStatement)
          ) {
            return true;
          }
        }
      }
    }

    // Do not cross function boundaries when looking for guards
    if (isFunctionLike(current)) {
      break;
    }

    current = parent;
  }

  return false;
}

export function isPropertyOrKeyName(node: ts.Identifier): boolean {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
    return true;
  }
  if (ts.isPropertyAssignment(parent) && parent.name === node) {
    return true;
  }
  if (ts.isPropertySignature(parent) && parent.name === node) {
    return true;
  }
  if (ts.isMethodDeclaration(parent) && parent.name === node) {
    return true;
  }
  if (ts.isMethodSignature(parent) && parent.name === node) {
    return true;
  }
  if (ts.isParameter(parent) && parent.name === node) {
    return true;
  }
  if (ts.isVariableDeclaration(parent) && parent.name === node) {
    return true;
  }
  if (ts.isBindingElement(parent) && (parent.name === node || parent.propertyName === node)) {
    return true;
  }
  if (ts.isImportSpecifier(parent) || ts.isImportClause(parent) || ts.isNamespaceImport(parent)) {
    return true;
  }
  if (ts.isJsxAttribute(parent) && parent.name === node) {
    return true;
  }
  if (ts.isFunctionDeclaration(parent) && parent.name === node) {
    return true;
  }
  if (ts.isClassDeclaration(parent) && parent.name === node) {
    return true;
  }
  if (ts.isTypeOfExpression(parent) && parent.expression === node) {
    return true;
  }
  if (ts.isLabeledStatement(parent) && parent.label === node) {
    return true;
  }
  return false;
}

function bindingPatternContainsName(pattern: ts.BindingName, name: string): boolean {
  if (ts.isIdentifier(pattern)) {
    return pattern.text === name;
  }
  if (ts.isObjectBindingPattern(pattern)) {
    return pattern.elements.some((el) => bindingPatternContainsName(el.name, name));
  }
  if (ts.isArrayBindingPattern(pattern)) {
    return pattern.elements.some(
      (el) => ts.isBindingElement(el) && bindingPatternContainsName(el.name, name),
    );
  }
  return false;
}

export function isShadowedIdentifier(node: ts.Identifier, name: string): boolean {
  let current: ts.Node | undefined = node.parent;
  while (current) {
    if (isFunctionLike(current)) {
      if (current.parameters.some((p) => bindingPatternContainsName(p.name, name))) {
        return true;
      }
    }
    if (ts.isCatchClause(current) && current.variableDeclaration) {
      if (bindingPatternContainsName(current.variableDeclaration.name, name)) {
        return true;
      }
    }
    if (ts.isBlock(current) || ts.isSourceFile(current)) {
      for (const stmt of current.statements) {
        if (ts.isVariableStatement(stmt)) {
          for (const decl of stmt.declarationList.declarations) {
            if (bindingPatternContainsName(decl.name, name)) {
              return true;
            }
          }
        }
        if (ts.isImportDeclaration(stmt) && stmt.importClause) {
          if (stmt.importClause.name?.text === name) {
            return true;
          }
          const bindings = stmt.importClause.namedBindings;
          if (bindings) {
            if (ts.isNamespaceImport(bindings) && bindings.name.text === name) {
              return true;
            }
            if (
              ts.isNamedImports(bindings) &&
              bindings.elements.some((el) => el.name.text === name)
            ) {
              return true;
            }
          }
        }
        if (ts.isFunctionDeclaration(stmt) && stmt.name?.text === name) {
          return true;
        }
      }
    }
    current = current.parent;
  }
  return false;
}

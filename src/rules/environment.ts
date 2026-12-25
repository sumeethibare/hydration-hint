import ts from "typescript";
import {
  isInsideRenderContext,
  parseTypeofUndefinedCheck,
  type ParsedSource,
} from "../scanner/parse-source.js";
import type { HydrationHint, RuleContext, RuleDefinition } from "./types.js";

const ENV_TARGETS = new Set([
  "window",
  "document",
  "navigator",
  "location",
  "localStorage",
  "sessionStorage",
]);

const DOCS_URL = "https://react.dev/reference/react-dom/client/hydrateRoot";

function isBranchCondition(node: ts.Node): boolean {
  let current: ts.Node = node;
  while (current.parent && ts.isParenthesizedExpression(current.parent)) {
    current = current.parent;
  }
  const parent = current.parent;
  if (!parent) return false;

  if (ts.isConditionalExpression(parent) && parent.condition === current) {
    return true;
  }
  if (ts.isIfStatement(parent) && parent.expression === current) {
    return true;
  }
  if (
    ts.isBinaryExpression(parent) &&
    parent.left === current &&
    (parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
      parent.operatorToken.kind === ts.SyntaxKind.BarBarToken)
  ) {
    return true;
  }
  return false;
}

function isProcessBrowserAccess(node: ts.Node): boolean {
  return (
    ts.isPropertyAccessExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "process" &&
    node.name.text === "browser"
  );
}

export const environmentRule: RuleDefinition = {
  id: "environment",
  title: "Environment-dependent branching in render",
  description:
    'Flags environment checks like typeof window !== "undefined", typeof document !== "undefined", or process.browser branching during render.',
  defaultSeverity: "info",
  confidence: "medium",
  explanation:
    "Branching on the runtime environment during render produces different output on the server and on the client's first hydration pass, which is a classic source of hydration mismatches.",
  suggestions: [
    "Render the same initial markup on both server and client, then flip a mounted state flag inside useEffect if client-only UI is required.",
    "Use useSyncExternalStore with a deterministic getServerSnapshot for browser state subscriptions.",
  ],
  docsUrl: DOCS_URL,

  analyze(source: ParsedSource, context: RuleContext): HydrationHint[] {
    const hints: HydrationHint[] = [];
    const frameworkNote = context.getFrameworkNote?.("environment", source);

    function emit(node: ts.Node, message: string): void {
      hints.push({
        ruleId: "environment",
        title: environmentRule.title,
        message,
        severity: environmentRule.defaultSeverity,
        confidence: environmentRule.confidence,
        location: source.getLocation(node),
        snippet: source.getSnippet(node.parent ?? node),
        explanation: environmentRule.explanation,
        suggestions: environmentRule.suggestions,
        docsUrl: environmentRule.docsUrl,
        ...(frameworkNote ? { frameworkNote } : {}),
      });
    }

    function visit(node: ts.Node): void {
      if (isProcessBrowserAccess(node)) {
        if (isInsideRenderContext(node, source)) {
          emit(
            node,
            "Branching on process.browser during render can cause different server and client markup.",
          );
        }
        return;
      }

      if (ts.isBinaryExpression(node) && isBranchCondition(node)) {
        const check = parseTypeofUndefinedCheck(node);
        if (check && ENV_TARGETS.has(check.target)) {
          if (isInsideRenderContext(node, source)) {
            emit(
              node,
              `Environment check on "${check.target}" during render may cause server and client initial renders to diverge.`,
            );
          }
          // Skip recursing into the inner `typeof` expression
          return;
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(source.sourceFile);
    return hints;
  },
};

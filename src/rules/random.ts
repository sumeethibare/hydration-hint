import ts from "typescript";
import {
  isInsideRenderContext,
  type ParsedSource,
} from "../scanner/parse-source.js";
import type { HydrationHint, RuleContext, RuleDefinition } from "./types.js";

const DOCS_URL = "https://react.dev/reference/react/useId";

function isCryptoObject(expr: ts.Expression): boolean {
  if (ts.isIdentifier(expr) && expr.text === "crypto") {
    return true;
  }
  if (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    (expr.expression.text === "globalThis" || expr.expression.text === "window") &&
    expr.name.text === "crypto"
  ) {
    return true;
  }
  return false;
}

export const randomRule: RuleDefinition = {
  id: "random",
  title: "Non-deterministic random value in render",
  description:
    "Detects Math.random() and crypto.randomUUID() called during render.",
  defaultSeverity: "warning",
  confidence: "high",
  explanation:
    "Generating random values during render guarantees different output between server-side rendering and client hydration.",
  suggestions: [
    "Use React's useId() hook for stable unique DOM IDs across SSR and hydration.",
    "Or generate random values inside useEffect, in an event handler, or once on the server and pass them as props.",
  ],
  docsUrl: DOCS_URL,

  analyze(source: ParsedSource, context: RuleContext): HydrationHint[] {
    const hints: HydrationHint[] = [];
    const frameworkNote = context.getFrameworkNote?.("random", source);

    function emit(node: ts.Node, message: string): void {
      hints.push({
        ruleId: "random",
        title: randomRule.title,
        message,
        severity: randomRule.defaultSeverity,
        confidence: randomRule.confidence,
        location: source.getLocation(node),
        snippet: source.getSnippet(node),
        explanation: randomRule.explanation,
        suggestions: randomRule.suggestions,
        docsUrl: randomRule.docsUrl,
        ...(frameworkNote ? { frameworkNote } : {}),
      });
    }

    function visit(node: ts.Node): void {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression)
      ) {
        const { expression: target, name } = node.expression;

        if (
          ts.isIdentifier(target) &&
          target.text === "Math" &&
          name.text === "random"
        ) {
          if (isInsideRenderContext(node, source)) {
            emit(
              node,
              "Call to Math.random() during render produces different values on server and client.",
            );
          }
        } else if (name.text === "randomUUID" && isCryptoObject(target)) {
          if (isInsideRenderContext(node, source)) {
            emit(
              node,
              "Call to crypto.randomUUID() during render produces different IDs on server and client.",
            );
          }
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(source.sourceFile);
    return hints;
  },
};

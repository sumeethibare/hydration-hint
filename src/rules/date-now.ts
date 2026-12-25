import ts from "typescript";
import {
  isInsideRenderContext,
  type ParsedSource,
} from "../scanner/parse-source.js";
import type { HydrationHint, RuleContext, RuleDefinition } from "./types.js";

const LOCALE_METHODS = new Set([
  "toLocaleString",
  "toLocaleDateString",
  "toLocaleTimeString",
]);

const DOCS_URL = "https://react.dev/reference/react-dom/client/hydrateRoot#hydrating-an-entire-document";

function isZeroArgNewDate(node: ts.Node): node is ts.NewExpression {
  return (
    ts.isNewExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "Date" &&
    (!node.arguments || node.arguments.length === 0)
  );
}

function isNewDateExpr(node: ts.Node): node is ts.NewExpression {
  return (
    ts.isNewExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "Date"
  );
}

export const dateNowRule: RuleDefinition = {
  id: "date-now",
  title: "Render-time Date call",
  description:
    "Detects Date.now(), new Date(), and new Date().toLocale*() called during render.",
  defaultSeverity: "warning",
  confidence: "high",
  explanation:
    "Calling Date.now(), new Date(), or locale-dependent date formatting during render can produce different output on the server and client due to timing, timezone, or locale differences.",
  suggestions: [
    "Move time-dependent values into useEffect and update state after mount.",
    "Or compute the timestamp once on the server and pass it to the client as a prop with an explicit timeZone and locale.",
  ],
  docsUrl: DOCS_URL,

  analyze(source: ParsedSource, context: RuleContext): HydrationHint[] {
    const hints: HydrationHint[] = [];
    const reportedNodes = new Set<ts.Node>();
    const frameworkNote = context.getFrameworkNote?.("date-now", source);

    function emit(node: ts.Node, message: string): void {
      hints.push({
        ruleId: "date-now",
        title: dateNowRule.title,
        message,
        severity: dateNowRule.defaultSeverity,
        confidence: dateNowRule.confidence,
        location: source.getLocation(node),
        snippet: source.getSnippet(node),
        explanation: dateNowRule.explanation,
        suggestions: dateNowRule.suggestions,
        docsUrl: dateNowRule.docsUrl,
        ...(frameworkNote ? { frameworkNote } : {}),
      });
    }

    function visit(node: ts.Node): void {
      // Date.now()
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === "Date" &&
        node.expression.name.text === "now"
      ) {
        if (isInsideRenderContext(node, source)) {
          emit(
            node,
            "Call to Date.now() during render may produce different values on server and client.",
          );
        }
      }

      // new Date(...).toLocaleString() / toLocaleDateString() / toLocaleTimeString()
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        LOCALE_METHODS.has(node.expression.name.text) &&
        isNewDateExpr(node.expression.expression)
      ) {
        reportedNodes.add(node.expression.expression);
        if (isInsideRenderContext(node, source)) {
          const method = node.expression.name.text;
          emit(
            node,
            `Call to new Date().${method}() during render can differ between server and client timezones/locales.`,
          );
        }
      }

      // new Date() with no arguments (not already reported as part of .toLocale*())
      if (isZeroArgNewDate(node) && !reportedNodes.has(node)) {
        if (isInsideRenderContext(node, source)) {
          emit(
            node,
            "Call to new Date() during render may produce different timestamps on server and client.",
          );
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(source.sourceFile);
    return hints;
  },
};

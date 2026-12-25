import ts from "typescript";
import {
  isGuardedByTypeof,
  isInsideRenderContext,
  isPropertyOrKeyName,
  isShadowedIdentifier,
  type ParsedSource,
} from "../scanner/parse-source.js";
import type { HydrationHint, RuleContext, RuleDefinition } from "./types.js";

const BROWSER_GLOBALS = new Set([
  "window",
  "document",
  "localStorage",
  "sessionStorage",
  "navigator",
  "location",
  "matchMedia",
]);

const DOCS_URL = "https://react.dev/reference/react-dom/client/hydrateRoot";

export const browserGlobalRule: RuleDefinition = {
  id: "browser-global",
  title: "Browser global accessed during render",
  description:
    "Detects unguarded references to window, document, localStorage, sessionStorage, navigator, location, or matchMedia during render.",
  defaultSeverity: "warning",
  confidence: "medium",
  explanation:
    "Browser globals do not exist during server-side rendering (and their values may differ on the client). Accessing them directly during render can throw ReferenceError on the server or cause hydration mismatches.",
  suggestions: [
    "Move browser-only reads into useEffect so the initial server and client renders match.",
    "If you only need to avoid ReferenceError, guard with typeof window !== \"undefined\" (and still ensure server and initial client markup match).",
  ],
  docsUrl: DOCS_URL,

  analyze(source: ParsedSource, context: RuleContext): HydrationHint[] {
    const hints: HydrationHint[] = [];
    const baseNote = context.getFrameworkNote?.("browser-global", source);
    const useClientNote = source.hasUseClientDirective
      ? baseNote ??
        '"use client" does NOT exclude this component from server-side prerendering. Its initial render can still execute on the server.'
      : baseNote;

    function emit(node: ts.Node, name: string): void {
      hints.push({
        ruleId: "browser-global",
        title: browserGlobalRule.title,
        message: `Browser global "${name}" accessed during render without a typeof guard or effect.`,
        severity: browserGlobalRule.defaultSeverity,
        confidence: browserGlobalRule.confidence,
        location: source.getLocation(node),
        snippet: source.getSnippet(node.parent ?? node),
        explanation: browserGlobalRule.explanation,
        suggestions: browserGlobalRule.suggestions,
        docsUrl: browserGlobalRule.docsUrl,
        ...(useClientNote ? { frameworkNote: useClientNote } : {}),
      });
    }

    function visit(node: ts.Node): void {
      // Flag globalThis.window, globalThis.document, globalThis.localStorage, etc.
      if (
        ts.isPropertyAccessExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === "globalThis" &&
        BROWSER_GLOBALS.has(node.name.text)
      ) {
        const globalName = node.name.text;
        const isTypeofOperand =
          node.parent !== undefined &&
          ts.isTypeOfExpression(node.parent) &&
          node.parent.expression === node;
        if (
          !isTypeofOperand &&
          !isShadowedIdentifier(node.expression, "globalThis") &&
          isInsideRenderContext(node, source) &&
          !isGuardedByTypeof(node, globalName)
        ) {
          emit(node, `globalThis.${globalName}`);
        }
        return;
      }

      if (ts.isIdentifier(node) && BROWSER_GLOBALS.has(node.text)) {
        const name = node.text;
        if (
          !isPropertyOrKeyName(node) &&
          !isShadowedIdentifier(node, name) &&
          isInsideRenderContext(node, source) &&
          !isGuardedByTypeof(node, name)
        ) {
          emit(node, name);
        }
      }

      ts.forEachChild(node, visit);
    }

    visit(source.sourceFile);
    return hints;
  },
};

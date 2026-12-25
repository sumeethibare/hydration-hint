import ts from "typescript";
import type { ParsedSource } from "../scanner/parse-source.js";
import type { HydrationHint, RuleContext, RuleDefinition } from "./types.js";

const BLOCK_INSIDE_P = new Set([
  "div",
  "section",
  "article",
  "aside",
  "header",
  "footer",
  "main",
  "nav",
  "table",
  "ul",
  "ol",
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "form",
  "blockquote",
  "pre",
  "figure",
  "fieldset",
  "hr",
]);

const DOCS_URL = "https://react.dev/reference/react-dom/client/hydrateRoot";

function getIntrinsicTagName(
  node: ts.JsxOpeningElement | ts.JsxSelfClosingElement,
): string | undefined {
  if (!ts.isIdentifier(node.tagName)) {
    return undefined;
  }
  const name = node.tagName.text;
  // Ignore custom uppercase React components
  if (!/^[a-z]/.test(name)) {
    return undefined;
  }
  return name;
}

export const invalidNestingRule: RuleDefinition = {
  id: "invalid-nesting",
  title: "Invalid HTML nesting in JSX",
  description:
    "Detects invalid HTML element nesting in JSX that browsers auto-repair during HTML parsing.",
  defaultSeverity: "warning",
  confidence: "high",
  explanation:
    "Browsers automatically repair invalid HTML nesting (for example closing a <p> before a <div> or inserting a <tbody> inside a <table>). The repaired DOM no longer matches React's virtual DOM tree, triggering hydration mismatches.",
  suggestions: [
    "Replace <p> with <div> when wrapping block-level elements.",
    "Avoid nesting interactive elements (<a> inside <a>, <button> inside <button>, or <a> inside <button> / vice versa).",
    "Wrap <tr> rows inside <tbody>, <thead>, or <tfoot> within <table>.",
    "Avoid nesting <form> elements inside another <form>.",
  ],
  docsUrl: DOCS_URL,

  analyze(source: ParsedSource, context: RuleContext): HydrationHint[] {
    const hints: HydrationHint[] = [];
    const frameworkNote = context.getFrameworkNote?.("invalid-nesting", source);

    function emit(node: ts.Node, message: string, suggestion: string): void {
      hints.push({
        ruleId: "invalid-nesting",
        title: invalidNestingRule.title,
        message,
        severity: invalidNestingRule.defaultSeverity,
        confidence: invalidNestingRule.confidence,
        location: source.getLocation(node),
        snippet: source.getSnippet(node),
        explanation: invalidNestingRule.explanation,
        suggestions: [suggestion],
        docsUrl: invalidNestingRule.docsUrl,
        ...(frameworkNote ? { frameworkNote } : {}),
      });
    }

    function checkTag(
      tagNode: ts.JsxOpeningElement | ts.JsxSelfClosingElement,
      tag: string,
      stack: string[],
    ): void {
      const immediateParent = stack[stack.length - 1];

      if (tag === "tr" && immediateParent === "table") {
        emit(
          tagNode,
          "<tr> cannot be a direct child of <table> without <thead>, <tbody>, or <tfoot>.",
          "Wrap <tr> elements inside <tbody> (or <thead>/<tfoot>).",
        );
      }

      if (BLOCK_INSIDE_P.has(tag) && stack.includes("p")) {
        emit(
          tagNode,
          `<p> cannot contain block element <${tag}>.`,
          `Replace the enclosing <p> with a <div> or change <${tag}> to an inline element such as <span>.`,
        );
      }

      if (tag === "a" && stack.includes("a")) {
        emit(
          tagNode,
          "<a> cannot be nested inside another <a>.",
          "Flatten the links so each <a> element is a sibling rather than nested.",
        );
      }

      if (tag === "button" && stack.includes("button")) {
        emit(
          tagNode,
          "<button> cannot be nested inside another <button>.",
          "Replace the inner or outer <button> with a non-interactive element or place them as siblings.",
        );
      }

      if (tag === "a" && stack.includes("button")) {
        emit(
          tagNode,
          "<a> cannot be nested inside <button>.",
          "Use a single interactive element (either an <a> styled as a button or a <button>).",
        );
      }

      if (tag === "button" && stack.includes("a")) {
        emit(
          tagNode,
          "<button> cannot be nested inside <a>.",
          "Use a single interactive element (either a <button> or an <a> styled as a button).",
        );
      }

      if (tag === "form" && stack.includes("form")) {
        emit(
          tagNode,
          "<form> cannot be nested inside another <form>.",
          "Move the inner form outside the outer <form> or associate controls using the HTML form attribute.",
        );
      }
    }

    function walk(node: ts.Node, stack: string[]): void {
      if (ts.isJsxElement(node)) {
        const tag = getIntrinsicTagName(node.openingElement);
        if (tag) {
          checkTag(node.openingElement, tag, stack);
          const nextStack = [...stack, tag];
          // Check attributes with an empty stack so prop callbacks don't inherit outer tags
          for (const attr of node.openingElement.attributes.properties) {
            walk(attr, []);
          }
          for (const child of node.children) {
            walk(child, nextStack);
          }
          return;
        }
        // Custom React component resets direct-parent context for <table>/<tr>
        const nextStack = stack.length > 0 ? [...stack, "#component"] : stack;
        for (const attr of node.openingElement.attributes.properties) {
          walk(attr, []);
        }
        for (const child of node.children) {
          walk(child, nextStack);
        }
        return;
      }

      if (ts.isJsxSelfClosingElement(node)) {
        const tag = getIntrinsicTagName(node);
        if (tag) {
          checkTag(node, tag, stack);
        }
        for (const attr of node.attributes.properties) {
          walk(attr, []);
        }
        return;
      }

      // Reset nesting stack when entering nested named declarations
      if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) {
        ts.forEachChild(node, (child) => walk(child, []));
        return;
      }

      // In JSX expressions (conditionals, fragments, .map callbacks), preserve ancestor stack
      ts.forEachChild(node, (child) => walk(child, stack));
    }

    walk(source.sourceFile, []);
    return hints;
  },
};

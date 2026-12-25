import type { ParsedSource } from "../scanner/parse-source.js";

export type RuleId =
  | "date-now"
  | "random"
  | "browser-global"
  | "environment"
  | "invalid-nesting";

export type Severity = "warning" | "info";
export type Confidence = "high" | "medium" | "low";
export type FrameworkKind = "auto" | "next" | "vite" | "react";
export type DetectedFramework = "next" | "vite" | "react";

export interface HintLocation {
  file: string;
  line: number;
  column: number;
}

export interface HydrationHint {
  ruleId: RuleId;
  title: string;
  message: string;
  severity: Severity;
  confidence: Confidence;
  location: HintLocation;
  snippet: string;
  explanation: string;
  suggestions: string[];
  docsUrl: string;
  frameworkNote?: string;
}

export interface RuleContext {
  framework: DetectedFramework;
  getFrameworkNote?: (ruleId: RuleId, source: ParsedSource) => string | undefined;
}

export interface RuleDefinition {
  id: RuleId;
  title: string;
  description: string;
  defaultSeverity: Severity;
  confidence: Confidence;
  explanation: string;
  suggestions: string[];
  docsUrl: string;
  analyze(source: ParsedSource, context: RuleContext): HydrationHint[];
}

export interface RuleOverride {
  enabled?: boolean;
  severity?: Severity;
}

export interface HydrationHintConfig {
  framework?: FrameworkKind;
  ignore?: string[];
  rules?: Partial<Record<RuleId, boolean | RuleOverride>>;
}

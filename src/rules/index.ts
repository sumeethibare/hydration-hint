import { browserGlobalRule } from "./browser-global.js";
import { dateNowRule } from "./date-now.js";
import { environmentRule } from "./environment.js";
import { invalidNestingRule } from "./invalid-nesting.js";
import { randomRule } from "./random.js";
import type { RuleDefinition, RuleId } from "./types.js";

export const ALL_RULES: readonly RuleDefinition[] = [
  dateNowRule,
  randomRule,
  browserGlobalRule,
  environmentRule,
  invalidNestingRule,
];

export const RULES_BY_ID: Readonly<Record<RuleId, RuleDefinition>> = {
  "date-now": dateNowRule,
  random: randomRule,
  "browser-global": browserGlobalRule,
  environment: environmentRule,
  "invalid-nesting": invalidNestingRule,
};

export const ALL_RULE_IDS: readonly RuleId[] = ALL_RULES.map((r) => r.id);

export function isValidRuleId(value: string): value is RuleId {
  return value in RULES_BY_ID;
}

export {
  dateNowRule,
  randomRule,
  browserGlobalRule,
  environmentRule,
  invalidNestingRule,
};
export type {
  Confidence,
  DetectedFramework,
  FrameworkKind,
  HintLocation,
  HydrationHint,
  HydrationHintConfig,
  RuleContext,
  RuleDefinition,
  RuleId,
  RuleOverride,
  Severity,
} from "./types.js";

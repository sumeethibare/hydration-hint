export {
  ALL_RULES,
  ALL_RULE_IDS,
  RULES_BY_ID,
  browserGlobalRule,
  dateNowRule,
  environmentRule,
  invalidNestingRule,
  isValidRuleId,
  randomRule,
} from "./rules/index.js";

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
} from "./rules/types.js";

export { parseSource, type ParsedSource } from "./scanner/parse-source.js";
export { discoverFiles, globToRegExp, type DiscoverFilesOptions } from "./scanner/discover-files.js";
export {
  ConfigError,
  DEFAULT_CONFIG_FILENAME,
  loadConfig,
  scanProject,
  scanSource,
  type ScanProjectOptions,
  type ScanReport,
  type ScanSourceOptions,
} from "./scanner/scan-project.js";

export {
  detectNextProject,
  getNextFrameworkNote,
  type NextDetectionResult,
  type NextRouterType,
} from "./integrations/next.js";

export {
  detectViteProject,
  getViteFrameworkNote,
  type ViteDetectionResult,
} from "./integrations/vite.js";

export { formatTerminalReport, type TerminalReporterOptions } from "./reporter/terminal.js";
export { formatJsonReport } from "./reporter/json.js";

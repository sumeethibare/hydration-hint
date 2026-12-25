import fs from "node:fs";
import path from "node:path";
import { detectNextProject, getNextFrameworkNote, type NextDetectionResult } from "../integrations/next.js";
import { detectViteProject, getViteFrameworkNote, type ViteDetectionResult } from "../integrations/vite.js";
import { ALL_RULES, isValidRuleId } from "../rules/index.js";
import type {
  DetectedFramework,
  FrameworkKind,
  HydrationHint,
  HydrationHintConfig,
  RuleContext,
  RuleId,
  RuleOverride,
  Severity,
} from "../rules/types.js";
import { discoverFiles } from "./discover-files.js";
import { parseSource } from "./parse-source.js";

export const DEFAULT_CONFIG_FILENAME = "hydration-hint.config.json";

export interface ScanSourceOptions {
  framework?: DetectedFramework;
  rules?: RuleId[];
  ruleOverrides?: Partial<Record<RuleId, boolean | RuleOverride>>;
}

export interface ScanProjectOptions {
  cwd?: string;
  framework?: FrameworkKind;
  configPath?: string;
  rules?: RuleId[];
  ignore?: string[];
}

export interface ScanReport {
  cwd: string;
  framework: DetectedFramework;
  frameworkDetails: {
    next: NextDetectionResult;
    vite: ViteDetectionResult;
  };
  filesScanned: string[];
  hints: HydrationHint[];
  summary: {
    totalFiles: number;
    filesWithHints: number;
    totalHints: number;
    warnings: number;
    infos: number;
  };
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

function isValidSeverity(value: unknown): value is Severity {
  return value === "warning" || value === "info";
}

function isValidFrameworkKind(value: unknown): value is FrameworkKind {
  return value === "auto" || value === "next" || value === "vite" || value === "react";
}

export function loadConfig(
  cwd: string,
  explicitPath?: string,
): HydrationHintConfig {
  const configPath = explicitPath
    ? path.resolve(cwd, explicitPath)
    : path.join(cwd, DEFAULT_CONFIG_FILENAME);

  if (!fs.existsSync(configPath)) {
    if (explicitPath) {
      throw new ConfigError(`Config file not found: ${configPath}`);
    }
    return {};
  }

  let parsed: unknown;
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    parsed = JSON.parse(raw);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new ConfigError(`Failed to parse config file "${configPath}": ${message}`);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ConfigError(`Config file "${configPath}" must contain a JSON object.`);
  }

  const record = parsed as Record<string, unknown>;
  const config: HydrationHintConfig = {};

  if (record.framework !== undefined) {
    if (!isValidFrameworkKind(record.framework)) {
      throw new ConfigError(
        `Invalid "framework" in config: expected "auto", "next", "vite", or "react".`,
      );
    }
    config.framework = record.framework;
  }

  if (record.ignore !== undefined) {
    if (
      !Array.isArray(record.ignore) ||
      !record.ignore.every((item) => typeof item === "string")
    ) {
      throw new ConfigError(`Invalid "ignore" in config: expected an array of strings.`);
    }
    config.ignore = record.ignore;
  }

  if (record.rules !== undefined) {
    if (!record.rules || typeof record.rules !== "object" || Array.isArray(record.rules)) {
      throw new ConfigError(`Invalid "rules" in config: expected an object.`);
    }
    const rulesObj: Partial<Record<RuleId, boolean | RuleOverride>> = {};
    for (const [key, value] of Object.entries(record.rules as Record<string, unknown>)) {
      if (!isValidRuleId(key)) {
        throw new ConfigError(`Unknown rule "${key}" in config.`);
      }
      if (typeof value === "boolean") {
        rulesObj[key] = value;
      } else if (value && typeof value === "object" && !Array.isArray(value)) {
        const overrideRecord = value as Record<string, unknown>;
        const override: RuleOverride = {};
        if (overrideRecord.enabled !== undefined) {
          if (typeof overrideRecord.enabled !== "boolean") {
            throw new ConfigError(`Invalid "rules.${key}.enabled": expected boolean.`);
          }
          override.enabled = overrideRecord.enabled;
        }
        if (overrideRecord.severity !== undefined) {
          if (!isValidSeverity(overrideRecord.severity)) {
            throw new ConfigError(
              `Invalid "rules.${key}.severity": expected "warning" or "info".`,
            );
          }
          override.severity = overrideRecord.severity;
        }
        rulesObj[key] = override;
      } else {
        throw new ConfigError(
          `Invalid configuration for rule "${key}": expected boolean or { enabled?, severity? }.`,
        );
      }
    }
    config.rules = rulesObj;
  }

  return config;
}

function resolveFramework(
  requested: FrameworkKind,
  next: NextDetectionResult,
  vite: ViteDetectionResult,
): DetectedFramework {
  if (requested !== "auto") {
    return requested;
  }
  if (next.detected) {
    return "next";
  }
  if (vite.detected) {
    return "vite";
  }
  return "react";
}

function createRuleContext(framework: DetectedFramework): RuleContext {
  if (framework === "next") {
    return {
      framework,
      getFrameworkNote: getNextFrameworkNote,
    };
  }
  if (framework === "vite") {
    return {
      framework,
      getFrameworkNote: getViteFrameworkNote,
    };
  }
  return {
    framework,
  };
}

export function scanSource(
  filePath: string,
  content: string,
  options: ScanSourceOptions = {},
): HydrationHint[] {
  const framework = options.framework ?? "react";
  const parsed = parseSource(filePath, content);
  const context = createRuleContext(framework);
  const selectedIds = options.rules ? new Set<RuleId>(options.rules) : undefined;
  const overrides = options.ruleOverrides ?? {};
  const hints: HydrationHint[] = [];

  for (const rule of ALL_RULES) {
    if (selectedIds && !selectedIds.has(rule.id)) {
      continue;
    }
    const override = overrides[rule.id];
    if (override === false) {
      continue;
    }
    if (typeof override === "object" && override.enabled === false) {
      continue;
    }

    const ruleHints = rule.analyze(parsed, context);
    const severityOverride =
      typeof override === "object" ? override.severity : undefined;

    for (const hint of ruleHints) {
      hints.push(
        severityOverride ? { ...hint, severity: severityOverride } : hint,
      );
    }
  }

  hints.sort((a, b) => {
    if (a.location.file !== b.location.file) {
      return a.location.file.localeCompare(b.location.file);
    }
    if (a.location.line !== b.location.line) {
      return a.location.line - b.location.line;
    }
    return a.location.column - b.location.column;
  });

  return hints;
}

export function scanProject(options: ScanProjectOptions = {}): ScanReport {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const config = loadConfig(cwd, options.configPath);

  const next = detectNextProject(cwd);
  const vite = detectViteProject(cwd);
  const frameworkKind = options.framework ?? config.framework ?? "auto";
  const framework = resolveFramework(frameworkKind, next, vite);

  const ignore = [...(config.ignore ?? []), ...(options.ignore ?? [])];
  const files = discoverFiles({ cwd, ignore });
  const hints: HydrationHint[] = [];

  for (const file of files) {
    let content: string;
    try {
      content = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const fileHints = scanSource(file, content, {
      framework,
      rules: options.rules,
      ruleOverrides: config.rules,
    });
    hints.push(...fileHints);
  }

  const filesWithHints = new Set(hints.map((h) => h.location.file)).size;
  const warnings = hints.filter((h) => h.severity === "warning").length;
  const infos = hints.filter((h) => h.severity === "info").length;

  return {
    cwd,
    framework,
    frameworkDetails: { next, vite },
    filesScanned: files,
    hints,
    summary: {
      totalFiles: files.length,
      filesWithHints,
      totalHints: hints.length,
      warnings,
      infos,
    },
  };
}

import { isValidRuleId } from "../rules/index.js";
import type { FrameworkKind, RuleId } from "../rules/types.js";

export interface ParsedCliArgs {
  help: boolean;
  version: boolean;
  cwd: string;
  framework?: FrameworkKind;
  configPath?: string;
  json: boolean;
  rules: RuleId[];
  ignore: string[];
  noColor: boolean;
  verbose: boolean;
  strict: boolean;
}

export class CliArgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CliArgError";
  }
}

const VALID_FRAMEWORKS = new Set<FrameworkKind>(["auto", "next", "vite", "react"]);

function requireValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("-")) {
    throw new CliArgError(`Flag "${flag}" requires a value.`);
  }
  return value;
}

export function parseArgs(argv: string[]): ParsedCliArgs {
  const result: ParsedCliArgs = {
    help: false,
    version: false,
    cwd: process.cwd(),
    json: false,
    rules: [],
    ignore: [],
    noColor: false,
    verbose: false,
    strict: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) continue;

    if (arg === "--help" || arg === "-h") {
      result.help = true;
      continue;
    }
    if (arg === "--version" || arg === "-v") {
      result.version = true;
      continue;
    }
    if (arg === "--json") {
      result.json = true;
      continue;
    }
    if (arg === "--no-color") {
      result.noColor = true;
      continue;
    }
    if (arg === "--verbose") {
      result.verbose = true;
      continue;
    }
    if (arg === "--strict" || arg === "--fail-on-warning") {
      result.strict = true;
      continue;
    }

    if (arg === "--cwd") {
      result.cwd = requireValue(argv, i, "--cwd");
      i += 1;
      continue;
    }
    if (arg.startsWith("--cwd=")) {
      result.cwd = arg.slice("--cwd=".length);
      continue;
    }

    if (arg === "--framework" || arg.startsWith("--framework=")) {
      const value =
        arg === "--framework"
          ? requireValue(argv, i++, "--framework")
          : arg.slice("--framework=".length);
      if (!VALID_FRAMEWORKS.has(value as FrameworkKind)) {
        throw new CliArgError(
          `Invalid value "${value}" for --framework. Expected one of: auto, next, vite, react.`,
        );
      }
      result.framework = value as FrameworkKind;
      continue;
    }

    if (arg === "--config" || arg.startsWith("--config=")) {
      result.configPath =
        arg === "--config"
          ? requireValue(argv, i++, "--config")
          : arg.slice("--config=".length);
      continue;
    }

    if (arg === "--rule" || arg.startsWith("--rule=")) {
      const rawValue =
        arg === "--rule"
          ? requireValue(argv, i++, "--rule")
          : arg.slice("--rule=".length);
      const parts = rawValue
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 0) {
        throw new CliArgError(`Flag "--rule" requires at least one rule ID.`);
      }
      for (const id of parts) {
        if (!isValidRuleId(id)) {
          throw new CliArgError(
            `Unknown rule "${id}". Valid rules: date-now, random, browser-global, environment, invalid-nesting.`,
          );
        }
        if (!result.rules.includes(id)) {
          result.rules.push(id);
        }
      }
      continue;
    }

    if (arg === "--ignore" || arg.startsWith("--ignore=")) {
      const pattern =
        arg === "--ignore"
          ? requireValue(argv, i++, "--ignore")
          : arg.slice("--ignore=".length);
      result.ignore.push(pattern);
      continue;
    }

    throw new CliArgError(`Unknown option "${arg}". Run with --help for usage.`);
  }

  return result;
}

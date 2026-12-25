import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatJsonReport } from "../reporter/json.js";
import { formatTerminalReport } from "../reporter/terminal.js";
import { ConfigError, scanProject } from "../scanner/scan-project.js";
import { CliArgError, parseArgs } from "./parse-args.js";

function readPackageVersion(): string {
  try {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const candidates = [
      path.resolve(currentDir, "../../package.json"),
      path.resolve(currentDir, "../package.json"),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        const raw = fs.readFileSync(candidate, "utf8");
        const pkg = JSON.parse(raw) as { version?: string };
        if (pkg.version) return pkg.version;
      }
    }
  } catch {
    // Fallback below
  }
  return "0.1.0";
}

function getHelpText(): string {
  return [
    "hydration-hint — Make hydration problems easier to investigate.",
    "",
    "Usage:",
    "  hydration-hint [options]",
    "",
    "Options:",
    "  -h, --help                     Show this help message and exit",
    "  -v, --version                  Show version number and exit",
    "      --cwd <path>               Directory to scan (default: current directory)",
    "      --framework <name>         auto | next | vite | react (default: auto)",
    "      --config <path>            Path to hydration-hint.config.json",
    "      --json                     Output report as JSON",
    "      --rule <id>                Run only specified rule(s) (repeatable or comma-separated)",
    "      --ignore <glob>            Additional ignore glob pattern (repeatable)",
    "      --no-color                 Disable ANSI colors in terminal output",
    "      --verbose                  Show snippets, explanations, and scanned files",
    "      --strict, --fail-on-warning Exit with code 1 when hints are found",
    "",
    "Rules:",
    "  date-now         Render-time Date.now() / new Date() / toLocale*()",
    "  random           Render-time Math.random() / crypto.randomUUID()",
    "  browser-global   Unguarded browser globals during render",
    "  environment      Environment branching (typeof window, process.browser) in render",
    "  invalid-nesting  Invalid HTML nesting in JSX",
    "",
    "Note: Static analysis reports advisory hints and does not replace React warnings.",
  ].join("\n");
}

function main(): void {
  const argv = process.argv.slice(2);

  try {
    const args = parseArgs(argv);

    if (args.help) {
      process.stdout.write(`${getHelpText()}\n`);
      process.exitCode = 0;
      return;
    }

    if (args.version) {
      process.stdout.write(`${readPackageVersion()}\n`);
      process.exitCode = 0;
      return;
    }

    const report = scanProject({
      cwd: args.cwd,
      framework: args.framework,
      configPath: args.configPath,
      rules: args.rules.length > 0 ? args.rules : undefined,
      ignore: args.ignore.length > 0 ? args.ignore : undefined,
    });

    if (args.json) {
      process.stdout.write(`${formatJsonReport(report)}\n`);
    } else {
      const useColor =
        !args.noColor &&
        Boolean(process.stdout.isTTY) &&
        process.env.NO_COLOR === undefined;
      process.stdout.write(
        `${formatTerminalReport(report, { color: useColor, verbose: args.verbose })}\n`,
      );
    }

    if (args.strict && report.summary.totalHints > 0) {
      process.exitCode = 1;
    } else {
      process.exitCode = 0;
    }
  } catch (err) {
    if (err instanceof CliArgError || err instanceof ConfigError) {
      process.stderr.write(`hydration-hint: ${err.message}\n`);
      process.exitCode = 2;
      return;
    }
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`hydration-hint: Unexpected error: ${message}\n`);
    process.exitCode = 1;
  }
}

main();

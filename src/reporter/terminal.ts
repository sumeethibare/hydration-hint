import path from "node:path";
import type { HydrationHint } from "../rules/types.js";
import type { ScanReport } from "../scanner/scan-project.js";

export interface TerminalReporterOptions {
  color?: boolean;
  verbose?: boolean;
}

interface Palette {
  bold: (s: string) => string;
  dim: (s: string) => string;
  yellow: (s: string) => string;
  cyan: (s: string) => string;
  green: (s: string) => string;
  underline: (s: string) => string;
}

function createPalette(useColor: boolean): Palette {
  if (!useColor) {
    const id = (s: string) => s;
    return {
      bold: id,
      dim: id,
      yellow: id,
      cyan: id,
      green: id,
      underline: id,
    };
  }
  return {
    bold: (s) => `\x1b[1m${s}\x1b[22m`,
    dim: (s) => `\x1b[2m${s}\x1b[22m`,
    yellow: (s) => `\x1b[33m${s}\x1b[39m`,
    cyan: (s) => `\x1b[36m${s}\x1b[39m`,
    green: (s) => `\x1b[32m${s}\x1b[39m`,
    underline: (s) => `\x1b[4m${s}\x1b[24m`,
  };
}

function formatRelativePath(cwd: string, filePath: string): string {
  const rel = path.relative(cwd, filePath);
  return (rel || filePath).replace(/\\/g, "/");
}

export function formatTerminalReport(
  report: ScanReport,
  options: TerminalReporterOptions = {},
): string {
  const useColor = options.color ?? true;
  const verbose = options.verbose ?? false;
  const p = createPalette(useColor);
  const lines: string[] = [];

  if (report.summary.totalHints === 0) {
    lines.push(
      `${p.green("hydration-hint")} — No hydration hints found in ${report.summary.totalFiles} ${report.summary.totalFiles === 1 ? "file" : "files"} (framework: ${report.framework}).`,
    );
    if (verbose && report.filesScanned.length > 0) {
      lines.push("");
      lines.push(p.dim("Scanned files:"));
      for (const file of report.filesScanned) {
        lines.push(p.dim(`  - ${formatRelativePath(report.cwd, file)}`));
      }
    }
    return lines.join("\n");
  }

  const hintWord = report.summary.totalHints === 1 ? "hint" : "hints";
  const fileWord = report.summary.filesWithHints === 1 ? "file" : "files";
  lines.push(
    `${p.bold("hydration-hint")} — ${report.summary.totalHints} ${hintWord} found in ${report.summary.filesWithHints} ${fileWord} (framework: ${report.framework})`,
  );
  lines.push("");

  const grouped = new Map<string, HydrationHint[]>();
  for (const hint of report.hints) {
    const list = grouped.get(hint.location.file) ?? [];
    list.push(hint);
    grouped.set(hint.location.file, list);
  }

  for (const [file, hints] of grouped) {
    lines.push(p.underline(formatRelativePath(report.cwd, file)));
    for (const hint of hints) {
      const loc = p.dim(`${hint.location.line}:${hint.location.column}`);
      const severity =
        hint.severity === "warning" ? p.yellow("warning") : p.cyan("info");
      const ruleId = p.dim(hint.ruleId);

      lines.push(`  ${loc}  ${severity}  ${ruleId}  ${hint.message}`);
      if (hint.frameworkNote) {
        lines.push(`        ${p.cyan("↳")} ${hint.frameworkNote}`);
      }
      if (hint.suggestions[0]) {
        lines.push(`        ${p.dim("↳")} ${p.dim(hint.suggestions[0])}`);
      }
      if (verbose) {
        lines.push(`        ${p.dim("Snippet:")} ${hint.snippet}`);
        lines.push(`        ${p.dim("Why:")} ${hint.explanation}`);
        lines.push(`        ${p.dim("Confidence:")} ${hint.confidence}  ${p.dim("Docs:")} ${hint.docsUrl}`);
      }
      lines.push("");
    }
  }

  lines.push(
    p.dim(
      `Summary: ${report.summary.warnings} warning(s), ${report.summary.infos} info(s) across ${report.summary.totalFiles} scanned file(s). Static hints are advisory — verify mismatches in the browser.`,
    ),
  );

  if (verbose && report.filesScanned.length > 0) {
    lines.push("");
    lines.push(p.dim("Scanned files:"));
    for (const file of report.filesScanned) {
      lines.push(p.dim(`  - ${formatRelativePath(report.cwd, file)}`));
    }
  }

  return lines.join("\n");
}

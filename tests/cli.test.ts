import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const CLI_BIN = path.resolve(import.meta.dirname, "../dist/cli/index.js");
const tempDirs: string[] = [];

function makeTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hydration-hint-cli-"));
  tempDirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
  return dir;
}

function runCli(args: string[]) {
  return spawnSync(process.execPath, [CLI_BIN, ...args], {
    encoding: "utf8",
  });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("CLI", () => {
  it("prints help and exits 0 with --help", () => {
    const res = runCli(["--help"]);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain("hydration-hint");
    expect(res.stdout).toContain("--strict");
    expect(res.stdout).toContain("--json");
  });

  it("prints version and exits 0 with --version", () => {
    const res = runCli(["--version"]);
    expect(res.status).toBe(0);
    expect(res.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("emits valid JSON with --json and exits 0 by default even with hints", () => {
    const dir = makeTempProject({
      "Clock.tsx": "export function Clock() { return <span>{Date.now()}</span>; }\n",
    });
    const res = runCli(["--cwd", dir, "--json"]);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout) as {
      framework: string;
      summary: { totalHints: number };
      hints: Array<{ ruleId: string }>;
    };
    expect(parsed.framework).toBe("react");
    expect(parsed.summary.totalHints).toBe(1);
    expect(parsed.hints[0]?.ruleId).toBe("date-now");
  });

  it("exits 1 when --strict is set and hints are found", () => {
    const dir = makeTempProject({
      "Rand.tsx": "export function Rand() { return <span>{Math.random()}</span>; }\n",
    });
    const res = runCli(["--cwd", dir, "--strict", "--no-color"]);
    expect(res.status).toBe(1);
    expect(res.stdout).toContain("random");
  });

  it("respects --framework flag", () => {
    const dir = makeTempProject({
      "Widget.tsx": `"use client";\nexport function Widget() { return <span>{window.innerWidth}</span>; }\n`,
    });
    const res = runCli(["--cwd", dir, "--framework", "next", "--json"]);
    expect(res.status).toBe(0);
    const parsed = JSON.parse(res.stdout) as {
      framework: string;
      hints: Array<{ frameworkNote?: string }>;
    };
    expect(parsed.framework).toBe("next");
    expect(parsed.hints[0]?.frameworkNote).toContain("prerender");
  });

  it("exits 2 on invalid arguments", () => {
    const res = runCli(["--framework", "unknown"]);
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("Invalid value");
  });

  it("exits 2 on unknown --rule flag", () => {
    const res = runCli(["--rule", "nonexistent-rule"]);
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("Unknown rule");
  });

  it("exits 2 on invalid JSON config file", () => {
    const dir = makeTempProject({
      "hydration-hint.config.json": "{ invalid json",
    });
    const res = runCli(["--cwd", dir]);
    expect(res.status).toBe(2);
    expect(res.stderr).toContain("Failed to parse config");
  });

  it("exits 2 on unknown rule ID or invalid severity in config file", () => {
    const unknownRuleDir = makeTempProject({
      "hydration-hint.config.json": JSON.stringify({
        rules: { "does-not-exist": false },
      }),
    });
    const res1 = runCli(["--cwd", unknownRuleDir]);
    expect(res1.status).toBe(2);
    expect(res1.stderr).toContain("Unknown rule");

    const badSeverityDir = makeTempProject({
      "hydration-hint.config.json": JSON.stringify({
        rules: { "date-now": { severity: "error" } },
      }),
    });
    const res2 = runCli(["--cwd", badSeverityDir]);
    expect(res2.status).toBe(2);
    expect(res2.stderr).toContain("severity");
  });
});

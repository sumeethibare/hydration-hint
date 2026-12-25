import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  detectNextProject,
  detectViteProject,
  scanProject,
  scanSource,
} from "../src/index.js";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hydration-hint-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Next.js integration", () => {
  it("adds a Next.js prerendering note for 'use client' files", () => {
    const code = `"use client";
      export function ClientWidget() {
        return <div>{window.innerWidth}</div>;
      }
    `;
    const hints = scanSource("ClientWidget.tsx", code, { framework: "next" });
    expect(hints).toHaveLength(1);
    expect(hints[0]?.frameworkNote).toContain('"use client"');
    expect(hints[0]?.frameworkNote).toMatch(/prerender/i);
  });

  it("detects Next.js App Router and Pages Router", () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, "next.config.mjs"), "export default {};\n");
    fs.mkdirSync(path.join(dir, "app"), { recursive: true });
    fs.mkdirSync(path.join(dir, "pages"), { recursive: true });

    const detected = detectNextProject(dir);
    expect(detected.detected).toBe(true);
    expect(detected.router).toBe("both");
    expect(detected.configFile).toBe("next.config.mjs");
  });

  it("auto-detects Next.js during scanProject", () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ dependencies: { next: "15.0.0", react: "19.0.0" } }),
    );
    fs.mkdirSync(path.join(dir, "src", "app"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "src", "app", "Clock.tsx"),
      `"use client";\nexport default function Clock() { return <div>{localStorage.getItem("k")}</div>; }\n`,
    );

    const report = scanProject({ cwd: dir });
    expect(report.framework).toBe("next");
    expect(report.frameworkDetails.next.router).toBe("app");
    expect(report.hints).toHaveLength(1);
    expect(report.hints[0]?.frameworkNote).toContain("prerender");
  });
});

describe("Vite SSR integration", () => {
  it("detects Vite SSR configuration via entry-server file", () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, "vite.config.ts"),
      "export default { ssr: { noExternal: [] } };\n",
    );
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "src", "entry-server.tsx"),
      "export function render() { return '<div />'; }\n",
    );

    const detected = detectViteProject(dir);
    expect(detected.detected).toBe(true);
    expect(detected.ssr).toBe(true);
    expect(detected.configFile).toBe("vite.config.ts");
    expect(detected.serverEntry).toBe("src/entry-server.tsx");
  });

  it("attaches Vite SSR guidance in scanProject", () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, "vite.config.js"), "export default {};\n");
    fs.writeFileSync(path.join(dir, "entry-server.jsx"), "export function render() {}\n");
    fs.writeFileSync(
      path.join(dir, "App.tsx"),
      "export function App() { return <div>{Math.random()}</div>; }\n",
    );

    const report = scanProject({ cwd: dir });
    expect(report.framework).toBe("vite");
    expect(report.hints).toHaveLength(1);
    expect(report.hints[0]?.frameworkNote).toContain("Vite SSR");
  });
});

describe("config file support", () => {
  it("respects hydration-hint.config.json rule disables, severity overrides, and ignore globs", () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, "hydration-hint.config.json"),
      JSON.stringify({
        ignore: ["ignored/**"],
        rules: {
          "date-now": false,
          random: { enabled: true, severity: "info" },
        },
      }),
    );
    fs.writeFileSync(
      path.join(dir, "App.tsx"),
      "export function App() { return <div>{Date.now()}{Math.random()}</div>; }\n",
    );
    fs.mkdirSync(path.join(dir, "ignored"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "ignored", "Skip.tsx"),
      "export function Skip() { return <div>{window.innerWidth}</div>; }\n",
    );

    const report = scanProject({ cwd: dir });
    expect(report.hints).toHaveLength(1);
    expect(report.hints[0]?.ruleId).toBe("random");
    expect(report.hints[0]?.severity).toBe("info");
  });
});

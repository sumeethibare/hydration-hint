import fs from "node:fs";
import path from "node:path";
import type { RuleId } from "../rules/types.js";
import type { ParsedSource } from "../scanner/parse-source.js";

export type NextRouterType = "app" | "pages" | "both" | "unknown";

export interface NextDetectionResult {
  detected: boolean;
  router: NextRouterType;
  configFile?: string;
}

const NEXT_CONFIG_CANDIDATES = [
  "next.config.js",
  "next.config.mjs",
  "next.config.ts",
  "next.config.cjs",
];

function hasDir(baseDir: string, rel: string): boolean {
  try {
    return fs.statSync(path.join(baseDir, rel)).isDirectory();
  } catch {
    return false;
  }
}

function hasNextDependency(cwd: string): boolean {
  const pkgPath = path.join(cwd, "package.json");
  try {
    const raw = fs.readFileSync(pkgPath, "utf8");
    const pkg = JSON.parse(raw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    return Boolean(pkg.dependencies?.next || pkg.devDependencies?.next);
  } catch {
    return false;
  }
}

export function detectNextProject(cwd: string): NextDetectionResult {
  let configFile: string | undefined;
  for (const candidate of NEXT_CONFIG_CANDIDATES) {
    const fullPath = path.join(cwd, candidate);
    if (fs.existsSync(fullPath)) {
      configFile = candidate;
      break;
    }
  }

  const hasNextDep = hasNextDependency(cwd);
  const detected = Boolean(configFile || hasNextDep);

  if (!detected) {
    return { detected: false, router: "unknown" };
  }

  const hasAppRouter = hasDir(cwd, "app") || hasDir(cwd, path.join("src", "app"));
  const hasPagesRouter = hasDir(cwd, "pages") || hasDir(cwd, path.join("src", "pages"));

  let router: NextRouterType = "unknown";
  if (hasAppRouter && hasPagesRouter) {
    router = "both";
  } else if (hasAppRouter) {
    router = "app";
  } else if (hasPagesRouter) {
    router = "pages";
  }

  return {
    detected: true,
    router,
    configFile,
  };
}

export function getNextFrameworkNote(
  ruleId: RuleId,
  source: ParsedSource,
): string | undefined {
  if (source.hasUseClientDirective) {
    if (ruleId === "invalid-nesting") {
      return 'Next.js note: "use client" components still prerender on the server; fix invalid HTML nesting so the browser DOM matches React SSR output.';
    }
    return 'Next.js note: "use client" does NOT exclude this component from server-side prerendering. Its initial render still runs on the server and must match the client.';
  }

  if (ruleId === "browser-global" || ruleId === "environment") {
    return "Next.js note: Move browser-only reads into useEffect or dynamically import with next/dynamic({ ssr: false }).";
  }

  if (ruleId === "date-now" || ruleId === "random") {
    return "Next.js note: Compute dynamic values on the server and pass them as props, or update them inside useEffect after hydration.";
  }

  return undefined;
}

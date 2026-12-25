import fs from "node:fs";
import path from "node:path";
import type { RuleId } from "../rules/types.js";
import type { ParsedSource } from "../scanner/parse-source.js";

export interface ViteDetectionResult {
  detected: boolean;
  ssr: boolean;
  configFile?: string;
  serverEntry?: string;
}

const VITE_CONFIG_CANDIDATES = [
  "vite.config.ts",
  "vite.config.js",
  "vite.config.mts",
  "vite.config.mjs",
  "vite.config.cts",
  "vite.config.cjs",
];

const SERVER_ENTRY_CANDIDATES = [
  "entry-server.tsx",
  "entry-server.ts",
  "entry-server.jsx",
  "entry-server.js",
  path.join("src", "entry-server.tsx"),
  path.join("src", "entry-server.ts"),
  path.join("src", "entry-server.jsx"),
  path.join("src", "entry-server.js"),
];

function hasViteDependency(cwd: string): boolean {
  const pkgPath = path.join(cwd, "package.json");
  try {
    const raw = fs.readFileSync(pkgPath, "utf8");
    const pkg = JSON.parse(raw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    return Boolean(pkg.dependencies?.vite || pkg.devDependencies?.vite);
  } catch {
    return false;
  }
}

export function detectViteProject(cwd: string): ViteDetectionResult {
  let configFile: string | undefined;
  let configMentionsSsr = false;

  for (const candidate of VITE_CONFIG_CANDIDATES) {
    const fullPath = path.join(cwd, candidate);
    if (fs.existsSync(fullPath)) {
      configFile = candidate;
      try {
        const text = fs.readFileSync(fullPath, "utf8");
        if (/\bssr\s*:/.test(text) || /--ssr\b/.test(text)) {
          configMentionsSsr = true;
        }
      } catch {
        // Ignore unreadable config content
      }
      break;
    }
  }

  let serverEntry: string | undefined;
  for (const candidate of SERVER_ENTRY_CANDIDATES) {
    const fullPath = path.join(cwd, candidate);
    if (fs.existsSync(fullPath)) {
      serverEntry = candidate.replace(/\\/g, "/");
      break;
    }
  }

  const hasViteDep = hasViteDependency(cwd);
  const detected = Boolean(configFile || serverEntry || hasViteDep);

  if (!detected) {
    return { detected: false, ssr: false };
  }

  return {
    detected: true,
    ssr: Boolean(serverEntry || configMentionsSsr),
    configFile,
    serverEntry,
  };
}

export function getViteFrameworkNote(
  ruleId: RuleId,
  _source: ParsedSource,
): string | undefined {
  if (ruleId === "browser-global" || ruleId === "environment") {
    return "Vite SSR note: Ensure your entry-server and entry-client render identical initial markup; defer browser-only logic to useEffect or guard it consistently.";
  }
  if (ruleId === "date-now" || ruleId === "random") {
    return "Vite SSR note: Pass deterministic values from your server render context/loader into the client hydration payload.";
  }
  if (ruleId === "invalid-nesting") {
    return "Vite SSR note: Invalid HTML nesting causes browsers to reshape SSR output before React hydrates in entry-client.";
  }
  return undefined;
}

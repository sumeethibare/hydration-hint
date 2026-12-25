import fs from "node:fs";
import path from "node:path";

const SCANNABLE_EXTENSIONS = new Set([
  ".tsx",
  ".jsx",
  ".ts",
  ".js",
  ".mts",
  ".mjs",
  ".cts",
  ".cjs",
]);

const DEFAULT_IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".output",
  ".turbo",
  ".vercel",
  "dist",
  "build",
  "out",
  "coverage",
]);

export function globToRegExp(glob: string): RegExp {
  const normalized = glob.replace(/\\/g, "/");
  let regex = "^";
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === "*") {
      if (normalized[i + 1] === "*") {
        if (normalized[i + 2] === "/") {
          regex += "(?:.*/)?";
          i += 3;
          continue;
        }
        regex += ".*";
        i += 2;
        continue;
      }
      regex += "[^/]*";
      i += 1;
      continue;
    }
    if (ch === "?") {
      regex += "[^/]";
      i += 1;
      continue;
    }
    if (".+^${}()|[]\\".includes(ch ?? "")) {
      regex += `\\${ch}`;
    } else {
      regex += ch ?? "";
    }
    i += 1;
  }

  regex += "$";
  return new RegExp(regex);
}

function isIgnoredByGlobs(relativePath: string, patterns: RegExp[]): boolean {
  const normalized = relativePath.replace(/\\/g, "/");
  return patterns.some((re) => re.test(normalized));
}

function isDeclarationOrConfigFile(fileName: string): boolean {
  return fileName.endsWith(".d.ts") || fileName.endsWith(".d.mts") || fileName.endsWith(".d.cts");
}

export interface DiscoverFilesOptions {
  cwd: string;
  ignore?: string[];
}

export function discoverFiles(options: DiscoverFilesOptions): string[] {
  const cwd = path.resolve(options.cwd);
  const extraIgnore = (options.ignore ?? []).map(globToRegExp);
  const results: string[] = [];

  function walk(dir: string): void {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relPath = path.relative(cwd, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        if (DEFAULT_IGNORED_DIRS.has(entry.name)) {
          continue;
        }
        if (
          extraIgnore.length > 0 &&
          (isIgnoredByGlobs(relPath, extraIgnore) ||
            isIgnoredByGlobs(`${relPath}/`, extraIgnore))
        ) {
          continue;
        }
        walk(fullPath);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const ext = path.extname(entry.name).toLowerCase();
      if (!SCANNABLE_EXTENSIONS.has(ext) || isDeclarationOrConfigFile(entry.name)) {
        continue;
      }

      if (extraIgnore.length > 0 && isIgnoredByGlobs(relPath, extraIgnore)) {
        continue;
      }

      results.push(fullPath);
    }
  }

  walk(cwd);
  results.sort();
  return results;
}

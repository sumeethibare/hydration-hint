# hydration-hint

[![npm version](https://img.shields.io/npm/v/hydration-hint.svg)](https://www.npmjs.com/package/hydration-hint)
[![CI](https://img.shields.io/github/actions/workflow/status/sumeethibare/hydration-hint/ci.yml?branch=main&label=CI)](https://github.com/sumeethibare/hydration-hint/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

> Make hydration problems easier to investigate.

A package by **isuh & co** — *Small packages. Useful solutions.*

## 1. Short Description

`hydration-hint` is a lightweight, read-only CLI and optional React development helper that uses TypeScript AST analysis to highlight common code patterns that can cause server/client hydration mismatches in React, Next.js, and Vite SSR applications.

## 2. Why This Package Exists

Hydration mismatches are often tedious to track down because React reports the DOM discrepancy rather than the exact render expression that diverged between server and client. `hydration-hint` scans your source files locally and points out high-signal patterns—render-time timestamps, random values, unguarded browser globals, environment branching, and invalid HTML nesting—with concrete explanations and fix suggestions.

Design principles:

- **Read-only investigation:** Never rewrites your source files.
- **No runtime interference:** Never monkey-patches React internals or overrides `console.error` to suppress warnings.
- **Context-aware AST analysis:** Powered by the TypeScript compiler API, skipping comments, string literals, effects, event handlers, and non-component helper functions.
- **Honest confidence:** Hints are advisory (`warning` or `info`). Exit code is `0` by default unless `--strict` / `--fail-on-warning` is passed.

## 3. Installation

Run directly without installing:

```bash
npx hydration-hint
```

Or install as a dev dependency:

```bash
npm install -D hydration-hint
```

The optional `hydration-hint/react` entry point declares `react >=18.0.0` as an optional peer dependency.

## 4. Quick Start

Scan the current project:

```bash
npx hydration-hint
```

Scan a specific directory and output JSON:

```bash
npx hydration-hint --cwd ./apps/web --json
```

Fail CI if any hints are found:

```bash
npx hydration-hint --strict
```

## 5. API Reference, CLI Flags & Rules

### Rules

| Rule ID | Severity | Confidence | What it detects |
| --- | --- | --- | --- |
| `date-now` | `warning` | `high` | `Date.now()`, `new Date()` (no args), and `new Date(...).toLocaleString()` / `toLocaleDateString()` / `toLocaleTimeString()` called during render |
| `random` | `warning` | `high` | `Math.random()` and `crypto.randomUUID()` (including `globalThis.crypto.randomUUID()` and `window.crypto.randomUUID()`) called during render |
| `browser-global` | `warning` | `medium` | Unguarded references to `window`, `document`, `localStorage`, `sessionStorage`, `navigator`, `location`, or `matchMedia` (including `globalThis.<name>`) during render |
| `environment` | `info` | `medium` | Environment-dependent branching during render (`typeof <target> !== "undefined"` / `=== "undefined"` for `window`, `document`, `navigator`, `location`, `localStorage`, `sessionStorage`, or `process.browser`) |
| `invalid-nesting` | `warning` | `high` | Invalid HTML nesting in JSX (`<p>` containing block elements, `<a>` in `<a>`, `<button>` in `<button>`, `<a>` in `<button>` / `<button>` in `<a>`, `<tr>` directly inside `<table>`, `<form>` in `<form>`) |

Automatically skipped:

- Comments and string literals (e.g., `"// Date.now()"`, `"Math.random()"`)
- `useEffect`, `useLayoutEffect`, and `useInsertionEffect` callbacks
- `useCallback` callbacks and `ref` callbacks
- Event handlers (`onClick`, `onChange`, `onSubmit`, `handleClick`, etc.)
- Lowercase non-component helper functions that do not render JSX or match `use[A-Z]`
- Properly `typeof`-guarded browser global reads (for the `browser-global` rule; branching directly in render may still emit an `environment` hint)
- Shadowed local variables, object keys, and member property names (e.g., `obj.location`)
- Uppercase custom React components for `invalid-nesting` (e.g., `<Button><Link /></Button>`)

### CLI Flags

| Flag | Description |
| --- | --- |
| `-h`, `--help` | Show help message and exit `0` |
| `-v`, `--version` | Show version number and exit `0` |
| `--cwd <path>` | Directory to scan (default: current directory) |
| `--framework <auto\|next\|vite\|react>` | Override framework detection (default: `auto`) |
| `--config <path>` | Path to config file (default: `<cwd>/hydration-hint.config.json`) |
| `--json` | Output structured JSON report instead of terminal text |
| `--rule <id>` | Run only specified rule(s) (repeatable or comma-separated) |
| `--ignore <glob>` | Additional glob pattern to ignore (repeatable) |
| `--no-color` | Disable ANSI colors in terminal output |
| `--verbose` | Show snippets, explanations, and scanned files |
| `--strict`, `--fail-on-warning` | Exit with code `1` when hints are found |

All value flags also accept `--flag=<value>` syntax (e.g., `--framework=next`).

### Exit Codes

- `0` — Scan completed (default even when hints are reported)
- `1` — Hints were found with `--strict` / `--fail-on-warning`, or an unexpected runtime error occurred
- `2` — Invalid CLI arguments or invalid configuration

### Configuration (`hydration-hint.config.json`)

Place `hydration-hint.config.json` in your project root (or pass `--config <path>`):

```json
{
  "framework": "auto",
  "ignore": ["**/generated/**", "**/stories/**"],
  "rules": {
    "date-now": { "enabled": true, "severity": "warning" },
    "random": { "enabled": true, "severity": "warning" },
    "browser-global": { "enabled": true, "severity": "warning" },
    "environment": false,
    "invalid-nesting": { "enabled": true, "severity": "warning" }
  }
}
```

### Programmatic API (`hydration-hint`)

Primary entry point exports (ESM):

- **Scanning & config:** `scanProject(options?)`, `scanSource(filePath, content, options?)`, `loadConfig(cwd, explicitPath?)`, `parseSource(filePath, content)`, `discoverFiles(options)`, `globToRegExp(glob)`, `DEFAULT_CONFIG_FILENAME`, `ConfigError`
- **Rules:** `ALL_RULES`, `ALL_RULE_IDS`, `RULES_BY_ID`, `isValidRuleId(value)`, `dateNowRule`, `randomRule`, `browserGlobalRule`, `environmentRule`, `invalidNestingRule`
- **Framework detection:** `detectNextProject`, `getNextFrameworkNote`, `detectViteProject`, `getViteFrameworkNote`
- **Reporters:** `formatTerminalReport(report, options?)`, `formatJsonReport(report)`
- **Types:** `Confidence`, `DetectedFramework`, `DiscoverFilesOptions`, `FrameworkKind`, `HintLocation`, `HydrationHint`, `HydrationHintConfig`, `NextDetectionResult`, `NextRouterType`, `ParsedSource`, `RuleContext`, `RuleDefinition`, `RuleId`, `RuleOverride`, `ScanProjectOptions`, `ScanReport`, `ScanSourceOptions`, `Severity`, `TerminalReporterOptions`, `ViteDetectionResult`

### Optional React Integration (`hydration-hint/react`)

Dual ESM/CJS entry point exporting:

- `HydrationBoundary({ label?, children })` — Returns `children` directly with **zero wrapper DOM nodes**.
- `withHydrationLabel(Component, label?)` — Forwards props and attaches a `HydrationLabel(...)` display name without changing rendered DOM output.
- `useHydrationHint(label, enabled?)` — Calls `console.debug("[hydration-hint] mounted: <label>")` inside `useEffect` in non-production environments only.

## 6. Practical Examples

### Terminal output

```text
hydration-hint — 2 hints found in 1 file (framework: next)

src/app/Clock.tsx
  1:39  warning  date-now  Call to Date.now() during render may produce different values on server and client.
        ↳ Next.js note: "use client" does NOT exclude this component from server-side prerendering.
        ↳ Move time-dependent values into useEffect and update state after mount.

  2:12  warning  invalid-nesting  <p> cannot contain block element <div>.
        ↳ Replace the enclosing <p> with a <div> or change <div> to an inline element such as <span>.
```

### Filter specific rules and ignore generated files

```bash
npx hydration-hint --rule date-now,invalid-nesting --ignore "**/__generated__/**" --verbose
```

### Programmatic scan

```ts
import { scanProject, scanSource, formatJsonReport } from "hydration-hint";

const report = scanProject({
  cwd: process.cwd(),
  framework: "auto",
});

console.log(formatJsonReport(report));

const singleFileHints = scanSource(
  "src/Clock.tsx",
  "export function Clock() { return <span>{Date.now()}</span>; }",
  { framework: "react" },
);
```

### React dev helper

```tsx
import {
  HydrationBoundary,
  withHydrationLabel,
  useHydrationHint,
} from "hydration-hint/react";

export function ClockCard() {
  useHydrationHint("ClockCard");
  return (
    <HydrationBoundary label="ClockCard">
      <div />
    </HydrationBoundary>
  );
}

export const LabeledClock = withHydrationLabel(ClockCard, "LabeledClock");
```

## 7. Framework Compatibility

| Framework / Runtime | Support | Notes |
| --- | --- | --- |
| **Next.js** | Auto-detected | Detects `next.config.*` or `next` in `package.json`, App Router (`app/`), Pages Router (`pages/`), and `"use client"` directives. Reminds you that Client Components are still prerendered on the server. |
| **Vite SSR** | Auto-detected | Detects `vite.config.*`, server entry files (e.g., `entry-server.*`), or `ssr` config keys and attaches Vite SSR guidance. |
| **React** | Supported | Fallback/explicit `--framework react` mode. Optional `hydration-hint/react` helpers require `react >=18.0.0`. |
| **Node.js** | `>=18.0.0` | Declared in `engines`. CI verifies against Node.js `22`, `24`, and `26` on Linux, macOS, and Windows. |

## 8. Limitations

- **Static analysis reports *hints*, not proofs.** A flagged expression might never trigger a mismatch in your app (for example, inside a purely client-rendered subtree).
- **It cannot catch every mismatch.** Runtime mismatches caused by third-party libraries, CSS-in-JS state, browser extensions mutating the DOM, server/client data skew, or dynamic HTML strings (`dangerouslySetInnerHTML`) may not be detected statically.
- **It does not replace React's own warnings.** Always verify hydration behavior in the browser and against your SSR output.
- **Heuristic component detection.** Unusual component naming or dynamic wrapper patterns can still cause false positives or false negatives.

## 9. Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and our [Code of Conduct](./CODE_OF_CONDUCT.md) before opening a pull request.

- Repository: [github.com/sumeethibare/hydration-hint](https://github.com/sumeethibare/hydration-hint)
- Issues: [github.com/sumeethibare/hydration-hint/issues](https://github.com/sumeethibare/hydration-hint/issues)
- Security reports: Please follow [SECURITY.md](./SECURITY.md) and report privately via [GitHub Security Advisories](https://github.com/sumeethibare/hydration-hint/security/advisories/new).

## 10. License

[MIT](./LICENSE) © 2026 isuh & co

---

Built by isuh & co — Small packages. Useful solutions.

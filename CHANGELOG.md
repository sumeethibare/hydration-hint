# Changelog

All notable changes to `hydration-hint` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-25

### Added

- Standalone CLI (`hydration-hint` / `npx hydration-hint`) with TypeScript AST analysis.
- Five context-aware static analysis rules:
  - `date-now`
  - `random`
  - `browser-global`
  - `environment`
  - `invalid-nesting`
- Framework detection and guidance for Next.js (App Router / Pages Router / `"use client"`), Vite SSR, and generic React.
- Configuration support via `hydration-hint.config.json`.
- Terminal and JSON reporters with `--no-color`, `--verbose`, `--strict` / `--fail-on-warning`, `--rule`, `--ignore`, `--framework`, `--cwd`, and `--config`.
- Optional lightweight React development integration (`hydration-hint/react`) exporting `HydrationBoundary`, `withHydrationLabel`, and `useHydrationHint` without patching React or suppressing warnings.

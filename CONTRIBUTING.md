# Contributing to hydration-hint

Thank you for helping make hydration problems easier to investigate. `hydration-hint` is maintained by **isuh & co** at [sumeethibare/hydration-hint](https://github.com/sumeethibare/hydration-hint).

## Development Environment

- **Node.js:** CI verifies against Node.js `22`, `24`, and `26` (see `.github/workflows/ci.yml`). Please use one of those versions for local development.
- **Package manager:** `npm` (uses `package-lock.json` and `npm ci` in CI).
- **Runtime compatibility:** Keep runtime code compatible with the package's declared `engines` range (`>=18.0.0`).

## Getting Started

1. Fork [sumeethibare/hydration-hint](https://github.com/sumeethibare/hydration-hint) and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/hydration-hint.git
   cd hydration-hint
   ```
2. Install dependencies:
   ```bash
   npm ci
   ```
3. Run verification checks:
   ```bash
   npm run typecheck
   npm run build
   npm test
   ```

## Design Principles

- **Hints, not false certainty.** Static analysis cannot prove every hydration mismatch. Explanations should be clear and honest about confidence.
- **No monkey-patching or suppression.** Never override `console.error`, patch React internals, or suppress React hydration warnings.
- **No source rewriting.** `hydration-hint` investigates code; it does not mutate user source files.
- **Low false positives.** Prefer context-aware AST checks (skipping effects, event handlers, comments, strings, and non-component helpers) over brittle regex matching.

## Adding or Updating Rules

1. Add or update the rule module under `src/rules/`.
2. Register the rule in `src/rules/index.ts`.
3. Add positive and negative (false-positive) test cases under `tests/`.
4. Update `README.md` with the rule ID, severity, confidence, and rationale.

## Reporting Bugs & Requesting Features

- Open an issue in [sumeethibare/hydration-hint/issues](https://github.com/sumeethibare/hydration-hint/issues) using the appropriate issue template.
- For security vulnerabilities, **do not** open a public issue. Use [GitHub Security Advisories](https://github.com/sumeethibare/hydration-hint/security/advisories/new) as described in [SECURITY.md](./SECURITY.md).

## Pull Requests

- Keep changes focused and small.
- Fill out the pull request template with what changed, why, and how it was verified.
- Ensure `npm run typecheck`, `npm run build`, and `npm test` pass cleanly.
- Contributions are licensed under the repository's [MIT License](./LICENSE).

---

Built by **isuh & co** — Small packages. Useful solutions.

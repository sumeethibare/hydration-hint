# Release Checklist — `hydration-hint`

Maintainer checklist for publishing `hydration-hint` (unscoped npm package, **isuh & co**) from [sumeethibare/hydration-hint](https://github.com/sumeethibare/hydration-hint).

> Do not publish until every pre-release gate below passes.

## 1. Pre-Release Validation

- [ ] Confirm you are on the intended release branch (`main`) with a clean working tree (`git status`).
- [ ] Pull the latest commits and confirm GitHub Actions CI is green across Node.js `22`, `24`, and `26` on Ubuntu, macOS, and Windows:
  `https://github.com/sumeethibare/hydration-hint/actions/workflows/ci.yml`
- [ ] Verify `package.json` metadata:
  - `name` is `"hydration-hint"` (unscoped)
  - `author` is `"isuh & co"`
  - `license` is `"MIT"`
  - `repository.url` is `"git+https://github.com/sumeethibare/hydration-hint.git"`
  - `homepage` is `"https://github.com/sumeethibare/hydration-hint#readme"`
  - `bugs.url` is `"https://github.com/sumeethibare/hydration-hint/issues"`
  - `version` matches the target release
- [ ] Verify `LICENSE` says `Copyright (c) 2026 isuh & co`.
- [ ] Verify `CHANGELOG.md` documents the release date and changes.
- [ ] Run local verification suite:
  ```bash
  npm ci
  npm run typecheck
  npm run build
  npm test
  npm pack --dry-run
  ```
- [ ] Confirm `npm pack --dry-run` includes **only**:
  - `dist/`
  - `README.md`
  - `LICENSE`
  - `package.json`
- [ ] Verify npm login and publish access:
  ```bash
  npm whoami
  ```
- [ ] Verify the unscoped package name `hydration-hint` is still available (or already owned by you) before the initial publish:
  ```bash
  npm view hydration-hint
  ```

## 2. Beta Pre-Release (`0.1.0-beta.0`)

Before cutting the first stable `0.1.0`, publish a beta dist-tag to test installation and CLI execution from the real registry:

- [ ] Bump version to `0.1.0-beta.0` (without pushing yet):
  ```bash
  npm version 0.1.0-beta.0 --no-git-tag-version
  ```
- [ ] Re-run `npm run typecheck && npm run build && npm test && npm pack --dry-run`.
- [ ] Publish under the `beta` dist-tag (never `latest` for a pre-release):
  ```bash
  npm publish --tag beta
  ```
- [ ] Smoke-test from a temporary directory outside this repository:
  ```bash
  npx hydration-hint@beta --version
  npx hydration-hint@beta --help
  ```
- [ ] Test installing in a sample React/Next.js or Vite SSR project:
  ```bash
  npm install -D hydration-hint@beta
  npx hydration-hint --json
  ```
- [ ] Confirm `dist-tags` are accurate:
  ```bash
  npm dist-tag ls hydration-hint
  ```

## 3. Stable Release (`0.1.0` or next semver)

- [ ] Update `package.json` / `package-lock.json` to the stable version (e.g., `0.1.0`):
  ```bash
  npm version 0.1.0 --no-git-tag-version
  ```
- [ ] Update `CHANGELOG.md` heading and release date.
- [ ] Commit the version bump and changelog update.
- [ ] Run `npm run typecheck && npm run build && npm test && npm pack --dry-run`.
- [ ] Publish to npm (`prepublishOnly` will automatically re-run typecheck, build, and test):
  ```bash
  npm publish
  ```
- [ ] Verify `latest` dist-tag points to the new version:
  ```bash
  npm dist-tag ls hydration-hint
  ```

## 4. GitHub Release (`sumeethibare/hydration-hint`)

- [ ] Create and push an annotated Git tag matching the published version:
  ```bash
  git tag -a v0.1.0 -m "v0.1.0"
  git push origin main --tags
  ```
- [ ] Draft a new GitHub Release at:
  `https://github.com/sumeethibare/hydration-hint/releases/new`
- [ ] Select tag `v0.1.0` (mark as *pre-release* for beta versions like `v0.1.0-beta.0`).
- [ ] Fill out the release notes using `.github/RELEASE_NOTES_TEMPLATE.md`.
- [ ] Publish the GitHub Release.

## 5. Post-Release Verification

- [ ] Check the npm package page: `https://www.npmjs.com/package/hydration-hint`
- [ ] Verify README rendering, badges, repository link, homepage link, and issue tracker link on npm.
- [ ] Run a fresh CLI check from the registry:
  ```bash
  npx hydration-hint@0.1.0 --version
  npx hydration-hint@0.1.0 --help
  ```
- [ ] Confirm `hydration-hint/react` resolves cleanly in an ESM and CJS smoke test if changed.
- [ ] Verify the GitHub Release page and CI badge on `README.md`.

## 6. Rollback & Deprecation

npm strongly restricts unpublishing packages after 72 hours (and unpublishing can break downstream installs). Prefer forward fixes and deprecation:

1. **Mark a broken version as deprecated:**
   ```bash
   npm deprecate hydration-hint@<bad-version> "Known issue: <brief reason>. Upgrade to <safe-version>."
   ```
2. **Repoint `latest` to the previous known-good version (if needed):**
   ```bash
   npm dist-tag add hydration-hint@<last-good-version> latest
   ```
3. **Ship a patch release** (`0.1.1`) with a regression test, updated `CHANGELOG.md`, and a GitHub Release explaining the fix.
4. **Security issues:** Follow [SECURITY.md](./SECURITY.md) and publish a GitHub Security Advisory at `https://github.com/sumeethibare/hydration-hint/security/advisories` once a patched version is available.

---

Built by **isuh & co** — Small packages. Useful solutions.

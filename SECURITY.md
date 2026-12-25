# Security Policy

## Supported Versions

Only the latest minor release line receives security fixes.

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |

## Reporting a Vulnerability

If you discover a security vulnerability in `hydration-hint`, please do **not** open a public issue with exploit details.

Instead, please report it privately through GitHub Security Advisories at:

https://github.com/sumeethibare/hydration-hint/security/advisories/new

Include:

- A description of the issue and potential impact
- Steps to reproduce or a minimal proof of concept
- Any suggested remediation

`hydration-hint` performs read-only local AST analysis and does not execute scanned user code, make network requests, or rewrite source files.

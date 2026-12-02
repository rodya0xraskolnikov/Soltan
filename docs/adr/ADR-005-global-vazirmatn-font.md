# ADR-005 — Global Vazirmatn Variable Typeface

- **Status:** Accepted
- **Date:** 2026-10-18
- **Scope:** Next.js web application

## Context

The UI is Persian-first and RTL, but the original stylesheet assigned Tahoma/Arial to multiple independent selectors and the chart canvas used a separate font. Changing only `body` therefore could not guarantee consistent typography. Pulling the font from Google Fonts at runtime would also add an external browser dependency.

## Decision

- Pin `@fontsource-variable/vazirmatn` to `5.3.0` in `apps/web/package.json`.
- Import it once from the root App Router layout so the font assets are bundled and self-hosted by the app.
- Use `--font-ui` as the central UI family and expose the same family as Tailwind's `--font-sans` token.
- Use the same explicit family in Lightweight Charts, whose labels are rendered on canvas.
- Keep monospace only for actual code and hash/technical payloads.
- Publish font attribution and the SIL Open Font License 1.1 notice both in the repository notices and the in-app `/open-source` page.
- Enforce the policy with `scripts/quality/check_typography.py` in CI.

## Consequences

- UI text, controls, tables, badges and chart labels have one consistent font contract.
- Font delivery no longer depends on a runtime Google Fonts request.
- The npm package must be installed during setup/build; the project lockfile and full frontend build remain required release gates.
- Typography may slightly change the width of text; visual responsive checks are required after the frontend can be run in a browser.

## References

- Package: https://www.npmjs.com/package/@fontsource-variable/vazirmatn
- Typeface project: https://github.com/rastikerdar/vazirmatn
- License: https://openfontlicense.org/

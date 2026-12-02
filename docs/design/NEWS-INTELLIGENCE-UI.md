# News Intelligence — UI Implementation

**Module:** 12 — News Intelligence  
**Milestone:** UI-first / deterministic local fixtures  
**State:** Frontend screen integrated; live news ingestion is not enabled.

## 1. Purpose

The News Intelligence workspace provides a single place to inspect market-related news, categorize macro and geopolitical narratives, inspect a selected story, view a synthetic XAUUSD post-event reaction, and see related economic events and cross-asset context.

It is an analytical interface, not a news publisher and not a trade-signal engine. Current data are explicitly marked `DEMO · SYNTHETIC`.

## 2. Layout

The page reuses the existing QuantumTrade application shell and keeps the RTL terminal navigation at the right. The page-specific layout is:

1. Module toolbar with title, search, export and filter reset.
2. Four KPI cards for article count, high-impact items, aggregate sentiment and reaction intensity.
3. Category chips and a high-impact filter.
4. Four-column analytical workspace (desktop):
   - News feed and search results (left).
   - Selected story and explainable evidence (center-left).
   - XAUUSD post-publication reaction plot (center-right).
   - Economic events (right).
5. Four lower analytics panels: sentiment trend, historical impact distribution, cross-asset correlation and source mix.
6. Persistent synthetic-data disclosure.

The grid uses a local LTR placement context so the information sequence remains aligned with the design reference while each panel retains RTL content. At narrower breakpoints, the workspace collapses into two columns and then one column.

## 3. Source files

- `apps/web/components/terminal/NewsIntelligencePage.tsx`
- `apps/web/components/terminal/NewsIntelligencePage.css`
- `apps/web/components/QuantWorkbench.tsx` — active page union, route handling, page composition and suppression of the generic chart toolbar.
- `apps/web/app/layout.tsx` — module stylesheet import.
- `scripts/quality/news-intelligence-ui-contract-smoke.cjs`
- `docs/preview/news-intelligence-browser-preview.html` — dependency-free Chromium visual/interaction harness.
- `docs/preview/news-intelligence-browser-local.png` — local Chromium render.
- `docs/preview/news-intelligence-design-reference.png` — generated visual design reference.

## 4. Interaction contract

- Search filters title, source, summary and related symbols.
- Category selection filters the feed.
- High-impact-only and macro-only filters can be combined with search/category filters.
- Selecting a feed row updates the detail panel, direction label, score and scenario evidence.
- Horizon tabs switch the synthetic reaction series.
- Economic calendar visibility is toggleable.
- CSV export exports the currently filtered fixture rows.
- Watchlist/chart actions provide local UI feedback only; they do not persist server-side or create a trade signal.

## 5. Data model and provenance boundary

`NewsItem` includes an identifier, local fixture time, source label, category, impact class, directional bias, normalized display score, headline, summary, related assets, supporting evidence and conflicting evidence.

Current content is a deterministic local fixture. Source labels are demonstration labels, not connected publisher feeds. Sentiment, impact score, historical response, correlation and economic event values are not live values and must not be used as a market forecast or a trading recommendation.

The UI deliberately distinguishes:

- `DEMO / SYNTHETIC`: all values currently displayed by this module.
- `HISTORICAL`: should only be used after importing timestamped source data with provenance.
- `LIVE`: must remain unavailable until a licensed provider, publication timestamp, update timestamp, source URL and freshness policy are integrated.

## 6. Future backend contracts

The API family is reserved in the master specification; the UI does not call it yet. Expected integration points include:

- `GET /api/v1/news`
- `GET /api/v1/news/sentiment`
- `GET /api/v1/news/calendar`
- `GET /api/v1/news/impact`

Before connecting a provider, add source licensing/terms, publisher identity, article URL, `published_at`, `updated_at`, `received_at`, instrument mapping, category taxonomy, importance methodology, sentiment methodology/version, confidence, duplicate detection, language handling and stale-feed behavior to the data contract.

## 7. Clean-code decisions

- Discriminated unions for news category, impact, bias and horizon.
- Immutable fixture arrays; derived filtering uses `useMemo`.
- Small rendering helpers for icons, badges, sparklines and charts.
- Explicit callbacks for search, export, category, filter and horizon interactions.
- No data provider, server mutation or broker behavior is simulated as real.
- CSS is module-prefixed with `news-` classes to avoid leaking rules into other terminal pages.
- Responsive behavior, visible focus states and reduced-motion preference are included.

## 8. Acceptance status

### Passed in this environment

- Module-specific static contract checks.
- Isolated strict TypeScript check of `NewsIntelligencePage.tsx` against the React hook/JSX surface.
- Chromium local-preview render at 1648×928.
- Browser interaction checks for search, clear filters, category/high-impact filtering, selected story details, horizon changes and calendar visibility.
- No browser page errors in the local preview harness.
- Screenshot captured and visually compared with the generated design reference.

### Not run / not accepted

- Complete Next.js development or production server.
- Full repository TypeScript check, ESLint or Next.js production build.
- Playwright E2E against the actual React/Next.js application.
- Real external news API or licensed calendar ingestion.
- Live market/news correlation, historical event study or AI inference.

The npm registry DNS failure (`EAI_AGAIN registry.npmjs.org`) prevented a clean `npm ci` in this environment. The dependency-free local browser harness reuses the module CSS and mirrors the module composition/interactions, but it is not represented as a running Next.js application.

## 9. Local visual review

- Desktop browser preview: Chromium, 1648×928 CSS pixels; document width/height stayed exactly 1648×928 with no horizontal or vertical page overflow.
- Mobile browser preview: Chromium, 390px viewport width; document width stayed at 390px and the module collapsed to a single-column layout without horizontal overflow.
- Browser interactions verified: search match, clear filters, high-impact filter, macro-only filter, selected-story detail, 4-hour/1-day horizon updates, calendar hide/show. No page JavaScript errors were observed.
- The local browser capture was visually compared side-by-side with the generated mockup. Header/sidebar placement, KPI order, category row, four desktop workspace columns, and lower analytics sequence are aligned. The candlestick reaction chart is rendered with synthetic OHLC bars.
- The static browser preview uses a system Persian font fallback. The real Next.js app uses the repository's Vazirmatn font dependency and may differ slightly in text metrics after installation.
- Environment limitation: navigation to localhost/file URLs was blocked by the browser policy. The preview HTML was therefore injected into the local Chromium page with the real module stylesheet embedded for render/interactions. This validates the browser layout/CSS and mirrored interaction harness, not React hydration or the running Next.js server.

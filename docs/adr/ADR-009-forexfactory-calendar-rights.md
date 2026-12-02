# ADR-009 — Forex Factory calendar display and data-use boundary

**Status:** Accepted  
**Date:** 2026-10-31

## Context

The product request names Forex Factory as the preferred economic-calendar source. Its official notices state that calendar schedules, specs, news content and its assembled Fair Economy Economic Database (FEED) may not be copied, republished or redistributed without prior written consent. The terms also restrict accessing Services through methods other than the interface and instructions FEI provides.

## Decision

- The application may link the user to the official Forex Factory calendar.
- The UI may attempt to display the official calendar page directly from Forex Factory in an iframe (`calendar?embed=true`). Whether the remote page permits framing is controlled by Forex Factory and browser security headers; this is not guaranteed by this application.
- The application does not scrape, parse, cache, store, proxy, transform or redistribute Forex Factory calendar data.
- The application does not use Forex Factory event values in strategy, news filters, risk gates, alerts or backtests.
- `FOREX_FACTORY_EVENT_INGESTION` is reported as `DISABLED_LICENSE_REQUIRED`.
- Enabling machine-readable event ingestion requires written permission and an authorized data delivery method/API that covers the intended local storage, transformation and use in automated strategy/risk logic. A user account or an accessible weekly export does not by itself establish those rights.

## Consequences

The calendar is an external reference, not an application-owned data feed. A licensed adapter can be added later behind a provider interface with provenance, timestamps, timezone, impact, actual/forecast/previous fields, retention rules and replayable event snapshots. Until then, any news-dependent strategy condition must return `DATA_UNAVAILABLE` / `WAIT`, not silently assume there is no event.

## References

- https://www.forexfactory.com/notices
- https://www.forexfactory.com/calendar

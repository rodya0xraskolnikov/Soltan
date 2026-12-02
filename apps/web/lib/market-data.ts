import type { LiveQuote, MarketBar } from "@/lib/types";

/**
 * Convert the numeric values emitted by the read-only MT5 quote stream into
 * the decimal-string shape used by the canonical BarResponse contract.
 * It only serializes provider values; it never rescales or estimates volume
 * and it preserves missing fields as null.
 */
export function toLiveMarketBar(bar: NonNullable<LiveQuote["current_bar"]>): MarketBar {
  return {
    timestamp_utc: bar.timestamp_utc,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    tick_volume: bar.tick_volume == null ? null : String(bar.tick_volume),
    real_volume: bar.real_volume == null ? null : String(bar.real_volume),
    spread: bar.spread == null ? null : String(bar.spread),
    is_closed: false,
  };
}

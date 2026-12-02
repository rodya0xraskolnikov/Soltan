import { NextResponse } from "next/server";
import { getCandles } from "@mathieuc/tradingview/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type WatchItemConfig = {
  symbol: string;
  sourceSymbol: string;
  label: string;
  market: "کالاها" | "فارکس" | "کریپتو";
  icon: string;
  decimals: number;
};

const WATCHLIST: WatchItemConfig[] = [
  { symbol: "XAUUSD", sourceSymbol: "OANDA:XAUUSD", label: "Gold / US Dollar", market: "کالاها", icon: "🥇", decimals: 2 },
  { symbol: "EURUSD", sourceSymbol: "FX:EURUSD", label: "Euro / US Dollar", market: "فارکس", icon: "🇪🇺", decimals: 5 },
  { symbol: "GBPUSD", sourceSymbol: "FX:GBPUSD", label: "British Pound / US Dollar", market: "فارکس", icon: "🇬🇧", decimals: 5 },
  { symbol: "USDJPY", sourceSymbol: "FX:USDJPY", label: "US Dollar / Japanese Yen", market: "فارکس", icon: "🇯🇵", decimals: 3 },
  { symbol: "BTCUSD", sourceSymbol: "COINBASE:BTCUSD", label: "Bitcoin / US Dollar", market: "کریپتو", icon: "₿", decimals: 2 },
];

export async function GET() {
  const items = await Promise.all(WATCHLIST.map(async (item) => {
    try {
      const candles = await getCandles({ symbol: item.sourceSymbol, timeframe: "15", count: 32, timeoutMs: 16_000 });
      const previous = candles.at(-2);
      const latest = candles.at(-1);
      if (!latest || !previous || !Number.isFinite(latest.close) || !Number.isFinite(previous.close) || previous.close === 0) {
        throw new Error("دادهٔ کافی برای محاسبهٔ تغییر آخرین کندل در دسترس نیست.");
      }
      const changePct = ((latest.close - previous.close) / Math.abs(previous.close)) * 100;
      return {
        ...item,
        status: "available" as const,
        price: latest.close,
        changePct,
        lastBarTime: new Date(latest.time * 1000).toISOString(),
        closes: candles.map((candle) => candle.close).filter(Number.isFinite),
        notice: "تغییر نسبت به کلوز کندل ۱۵ دقیقه‌ای قبلی است، نه تغییر روزانه. منبع مستقل و غیررسمی است.",
      };
    } catch (error) {
      return {
        ...item,
        status: "unavailable" as const,
        price: null,
        changePct: null,
        lastBarTime: null,
        closes: [] as number[],
        error: error instanceof Error ? error.message.slice(0, 180) : "منبع داده در دسترس نیست.",
      };
    }
  }));

  const available = items.filter((item) => item.status === "available").length;
  return NextResponse.json({
    source: "@mathieuc/tradingview · community/unofficial · 15-minute candles",
    asOf: new Date().toISOString(),
    status: available === items.length ? "available" : available > 0 ? "partial" : "unavailable",
    available,
    total: items.length,
    items,
    notice: "این داده‌خوانی تضمین فید زنده، قیمت قابل‌معامله یا مجوز بازتوزیع نیست. تاخیر و پوشش را از روی زمان آخرین کندل بررسی کنید.",
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}

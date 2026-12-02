import { NextRequest, NextResponse } from "next/server";
import { getCandles } from "@mathieuc/tradingview/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ALLOWED_TIMEFRAMES = new Set(["1", "5", "15", "30", "60", "240", "D"]);
const SYMBOL_PATTERN = /^[A-Z0-9_]{2,24}:[A-Z0-9_.-]{1,32}$/;

export async function GET(request: NextRequest) {
  const symbol = (request.nextUrl.searchParams.get("symbol") ?? "OANDA:XAUUSD").trim().toUpperCase();
  const timeframe = (request.nextUrl.searchParams.get("timeframe") ?? "15").trim().toUpperCase();
  const rawCount = Number(request.nextUrl.searchParams.get("count") ?? "600");
  const count = Number.isFinite(rawCount) ? Math.round(rawCount) : 600;

  if (!SYMBOL_PATTERN.test(symbol)) {
    return NextResponse.json({ error: "نماد باید با قالب Exchange:SYMBOL ارسال شود؛ مانند OANDA:XAUUSD یا FX_IDC:XAUUSD." }, { status: 400 });
  }
  if (!ALLOWED_TIMEFRAMES.has(timeframe)) {
    return NextResponse.json({ error: "تایم‌فریم پشتیبانی‌شده نیست. مقادیر مجاز: 1, 5, 15, 30, 60, 240, D." }, { status: 400 });
  }
  if (!Number.isInteger(count) || count < 100 || count > 2000) {
    return NextResponse.json({ error: "تعداد کندل باید بین 100 و 2000 باشد." }, { status: 400 });
  }

  try {
    const candles = await getCandles({ symbol, timeframe, count, timeoutMs: 18000 });
    if (!candles.length) return NextResponse.json({ error: "منبع داده برای این نماد و تایم‌فریم کندلی برنگرداند." }, { status: 502 });
    return NextResponse.json({
      source: "@mathieuc/tradingview · Mathieu2301/TradingView-API (community, unofficial)",
      symbol,
      timeframe,
      count: candles.length,
      candles: candles.map((candle) => ({
        time: candle.time,
        timestamp_utc: new Date(candle.time * 1000).toISOString(),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume ?? null,
      })),
      dataNotice: "این اتصال، رابط رسمی نمودار TradingView یا تضمین دادهٔ بلادرنگ نیست. تازگی، تاخیر، پوشش و مجوز استفاده از فید باید مستقل بررسی شود.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "TradingView-API درخواست را ناموفق برگرداند.";
    return NextResponse.json({ error: message, source: "@mathieuc/tradingview" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

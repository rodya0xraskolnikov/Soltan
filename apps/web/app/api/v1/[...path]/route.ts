import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  computeMarketIndicators,
  createDatasetRecord,
  evaluateSignals,
  executeBacktest,
  getInstruments,
  getMt5Status,
  getQuantStore,
  getSystemStatus,
  normalizeStrategySpec,
  parseCsvBars,
  strategyHash,
  validateStrategySpec,
} from "@/lib/server/quant-store";
import type {
  ExecutionModel,
  SavedStrategyDefinition,
  SavedStrategyVersion,
  StrategySpec,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function apiError(status: number, code: string, message: string) {
  return NextResponse.json({ code, message }, { status });
}

function cookieOptions(request: NextRequest) {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const isHttps = forwardedProto === "https" || request.nextUrl.protocol === "https:";
  return {
    path: "/",
    sameSite: isHttps ? ("none" as const) : ("lax" as const),
    secure: isHttps,
  };
}

function getSessionUser(request: NextRequest) {
  const loggedOut = request.cookies.get("xq_logged_out")?.value === "1";
  if (loggedOut) return null;
  const username = request.cookies.get("xq_user")?.value || "researcher";
  return {
    id: "local-research-owner",
    username,
    role: "owner" as const,
  };
}

export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const route = "/" + path.join("/");
  const store = getQuantStore();
  const sp = request.nextUrl.searchParams;

  if (route === "/health" || route === "/ready") {
    return NextResponse.json({ status: "ok", service: "api", mode: "local-research", database: "connected" });
  }

  if (route === "/auth/me") {
    const user = getSessionUser(request);
    if (!user) {
      return apiError(401, "UNAUTHORIZED", "نشست معتبر نیست. دوباره وارد شوید.");
    }
    const res = NextResponse.json({
      authenticated: true,
      user,
      expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    });
    if (!request.cookies.get("xq_csrf")) {
      res.cookies.set("xq_csrf", "local-research-csrf", cookieOptions(request));
    }
    return res;
  }

  if (route === "/status") {
    return NextResponse.json(getSystemStatus());
  }

  if (route === "/instruments") {
    return NextResponse.json(getInstruments());
  }

  if (route === "/mt5/status") {
    return NextResponse.json(getMt5Status());
  }

  if (route === "/mt5/quotes/stream") {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(": connected\n\n"));
      },
    });
    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  if (route === "/datasets") {
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? 50)));
    const items = store.datasetOrder
      .map((id) => store.datasets.get(id)?.summary)
      .filter((d): d is NonNullable<typeof d> => Boolean(d))
      .slice(0, limit);
    return NextResponse.json({ items, total: store.datasetOrder.length });
  }

  if (path[0] === "datasets" && path.length === 2) {
    const rec = store.datasets.get(path[1]);
    if (!rec) return apiError(404, "DATASET_NOT_FOUND", "Dataset پیدا نشد.");
    return NextResponse.json(rec.summary);
  }

  if (route === "/market/bars") {
    const datasetId = sp.get("dataset_id") ?? "";
    const rec = store.datasets.get(datasetId);
    if (!rec) return apiError(404, "DATASET_NOT_FOUND", "Dataset پیدا نشد.");
    const limit = Math.min(10000, Math.max(1, Number(sp.get("limit") ?? 3000)));
    const before = sp.get("before");
    let filtered = rec.bars;
    if (before) {
      const beforeMs = Date.parse(before);
      if (Number.isNaN(beforeMs)) return apiError(422, "INVALID_CURSOR_TIMESTAMP", "Cursor نامعتبر است.");
      filtered = rec.bars.filter((b) => Date.parse(b.timestamp_utc) < beforeMs);
    }
    const hasMore = filtered.length > limit;
    const slice = filtered.slice(-limit);
    return NextResponse.json({
      dataset_id: rec.summary.id,
      symbol: rec.summary.symbol,
      timeframe: rec.summary.timeframe,
      volume_source: rec.volume_source,
      total_bars: rec.bars.length,
      returned_bars: slice.length,
      has_more: hasMore,
      next_before_utc: hasMore && slice.length > 0 ? slice[0].timestamp_utc : null,
      bars: slice,
    });
  }

  if (route === "/market/indicators") {
    const datasetId = sp.get("dataset_id") ?? "";
    const rec = store.datasets.get(datasetId);
    if (!rec) return apiError(404, "DATASET_NOT_FOUND", "Dataset پیدا نشد.");
    const indicatorsRaw = sp.get("indicators") ?? "EMA_9,EMA_21,VWAP";
    const requested = indicatorsRaw.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10);
    const limit = Math.min(10000, Math.max(1, Number(sp.get("limit") ?? 3000)));
    const vwapReset = sp.get("vwap_reset") === "UTC_DAY" ? "UTC_DAY" : "SESSION";
    return NextResponse.json(computeMarketIndicators(rec, requested, limit, vwapReset));
  }

  if (route === "/strategies") {
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? 50)));
    const items = store.strategyOrder
      .map((id) => store.strategies.get(id)?.definition)
      .filter((s): s is SavedStrategyDefinition => Boolean(s))
      .slice(0, limit);
    return NextResponse.json({ items, total: store.strategyOrder.length });
  }

  if (path[0] === "strategies" && path.length === 3 && path[2] === "versions") {
    const st = store.strategies.get(path[1]);
    if (!st) return apiError(404, "STRATEGY_NOT_FOUND", "استراتژی ذخیره‌شده پیدا نشد.");
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? 50)));
    return NextResponse.json({
      strategy_id: path[1],
      items: st.versions.slice(0, limit),
      total: st.versions.length,
    });
  }

  if (route === "/backtests") {
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? 30)));
    const items = store.backtestOrder
      .map((id) => store.backtests.get(id)?.run)
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .slice(0, limit);
    return NextResponse.json({ items, total: store.backtestOrder.length });
  }

  if (path[0] === "backtests" && path.length === 2) {
    const bt = store.backtests.get(path[1]);
    if (!bt) return apiError(404, "BACKTEST_NOT_FOUND", "اجرای بک‌تست پیدا نشد.");
    return NextResponse.json(bt.run);
  }

  if (path[0] === "backtests" && path.length === 3 && path[2] === "trades") {
    const bt = store.backtests.get(path[1]);
    if (!bt) return apiError(404, "BACKTEST_NOT_FOUND", "اجرای بک‌تست پیدا نشد.");
    const offset = Math.max(0, Number(sp.get("offset") ?? 0));
    const limit = Math.min(500, Math.max(1, Number(sp.get("limit") ?? 100)));
    return NextResponse.json({
      run_id: path[1],
      offset,
      limit,
      total: bt.trades.length,
      items: bt.trades.slice(offset, offset + limit),
    });
  }

  if (path[0] === "backtests" && path.length === 3 && path[2] === "equity") {
    const bt = store.backtests.get(path[1]);
    if (!bt) return apiError(404, "BACKTEST_NOT_FOUND", "اجرای بک‌تست پیدا نشد.");
    const limit = Math.min(5000, Math.max(2, Number(sp.get("limit") ?? 1500)));
    let items = bt.equity;
    if (items.length > limit) {
      const step = (items.length - 1) / (limit - 1);
      const picked = new Set<number>();
      for (let i = 0; i < limit; i++) picked.add(Math.round(i * step));
      items = [...picked].sort((a, b) => a - b).map((idx) => bt.equity[idx]);
    }
    return NextResponse.json({
      run_id: path[1],
      total_points: bt.equity.length,
      returned_points: items.length,
      items,
    });
  }

  if (route === "/live-backtests") {
    const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? 10)));
    const items = store.liveSessionOrder
      .map((id) => store.liveSessions.get(id)?.session)
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .slice(0, limit);
    return NextResponse.json({ items, total: store.liveSessionOrder.length });
  }

  if (path[0] === "live-backtests" && path.length === 2) {
    const ls = store.liveSessions.get(path[1]);
    if (!ls) return apiError(404, "LIVE_BACKTEST_NOT_FOUND", "جلسه یافت نشد.");
    return NextResponse.json(ls.session);
  }

  if (path[0] === "live-backtests" && path.length === 3 && path[2] === "trades") {
    const ls = store.liveSessions.get(path[1]);
    if (!ls) return apiError(404, "LIVE_BACKTEST_NOT_FOUND", "جلسه یافت نشد.");
    const offset = Math.max(0, Number(sp.get("offset") ?? 0));
    const limit = Math.min(500, Math.max(1, Number(sp.get("limit") ?? 100)));
    return NextResponse.json({
      session_id: path[1],
      offset,
      limit,
      total: ls.trades.length,
      items: ls.trades.slice(offset, offset + limit),
    });
  }

  return apiError(404, "NOT_FOUND", `مسیر ${route} در سرویس محلی پشتیبانی نمی‌شود.`);
}

export async function POST(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const route = "/" + path.join("/");
  const store = getQuantStore();

  if (route === "/auth/login") {
    const body = (await request.json().catch(() => ({}))) as { username?: string };
    const username = (body.username ?? "researcher").trim() || "researcher";
    const user = { id: "local-research-owner", username, role: "owner" as const };
    const res = NextResponse.json({
      authenticated: true,
      user,
      expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    });
    const opts = cookieOptions(request);
    res.cookies.set("xq_logged_out", "", { ...opts, maxAge: 0 });
    res.cookies.set("xq_user", username, opts);
    res.cookies.set("xq_csrf", "local-research-csrf", opts);
    return res;
  }

  if (route === "/auth/logout") {
    const res = new NextResponse(null, { status: 204 });
    res.cookies.set("xq_logged_out", "1", cookieOptions(request));
    return res;
  }

  if (route === "/datasets/demo") {
    const demo = store.datasets.get("demo-xauusd-m1-synthetic");
    if (demo) return NextResponse.json(demo.summary, { status: 201 });
    return apiError(404, "DEMO_NOT_FOUND", "Fixture مصنوعی یافت نشد.");
  }

  if (route === "/datasets/import") {
    try {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return apiError(422, "MISSING_FILE", "فایل CSV ارسال نشده است.");
      }
      const csvText = await file.text();
      const parsed = parseCsvBars(csvText);
      const name = String(form.get("name") || file.name || "Imported XAUUSD CSV");
      const symbol = String(form.get("symbol") || "XAUUSD");
      const timeframe = String(form.get("timeframe") || "M1");
      const sourceTimezone = String(form.get("source_timezone") || "UTC");
      const classification = form.get("classification") === "SYNTHETIC" ? "SYNTHETIC" : "USER_SUPPLIED";
      const sourceLabel = String(form.get("source_label") || "User-supplied CSV; source not independently verified");

      const record = createDatasetRecord({
        name,
        symbol,
        timeframe,
        classification,
        sourceLabel,
        sourceTimezone,
        bars: parsed.bars,
        rawHash: parsed.rawHash,
        canonicalHash: parsed.canonicalHash,
      });
      store.datasets.set(record.summary.id, record);
      store.datasetOrder.unshift(record.summary.id);
      return NextResponse.json(record.summary, { status: 201 });
    } catch (error) {
      const message = error instanceof Error ? error.message : "پردازش فایل CSV ناموفق بود.";
      return apiError(422, "CSV_PARSE_FAILED", message);
    }
  }

  if (route === "/strategies/validate") {
    try {
      const body = (await request.json()) as Partial<StrategySpec>;
      return NextResponse.json(validateStrategySpec(body));
    } catch (error) {
      return apiError(422, "STRATEGY_INVALID", error instanceof Error ? error.message : "استراتژی معتبر نیست.");
    }
  }

  if (route === "/strategies") {
    try {
      const body = (await request.json()) as Partial<StrategySpec>;
      const spec = normalizeStrategySpec(body);
      const hash = strategyHash(spec);
      const now = new Date().toISOString();
      const id = randomUUID();
      const definition: SavedStrategyDefinition = {
        id,
        name: spec.name,
        created_by_user_id: "local-research-owner",
        created_at: now,
        updated_at: now,
        latest_version: 1,
        latest_strategy_hash: hash,
        latest_strategy_spec: spec,
      };
      const version: SavedStrategyVersion = {
        id: randomUUID(),
        strategy_id: id,
        version_number: 1,
        strategy_hash: hash,
        strategy_spec: spec,
        created_by_user_id: "local-research-owner",
        created_at: now,
      };
      store.strategies.set(id, { definition, versions: [version] });
      store.strategyOrder.unshift(id);
      return NextResponse.json(definition, { status: 201 });
    } catch (error) {
      return apiError(422, "STRATEGY_SAVE_FAILED", error instanceof Error ? error.message : "ذخیره استراتژی ناموفق بود.");
    }
  }

  if (path[0] === "strategies" && path.length === 3 && path[2] === "versions") {
    const existing = store.strategies.get(path[1]);
    if (!existing) return apiError(404, "STRATEGY_NOT_FOUND", "استراتژی ذخیره‌شده پیدا نشد.");
    const body = (await request.json()) as Partial<StrategySpec>;
    const spec = normalizeStrategySpec(body);
    const hash = strategyHash(spec);
    const now = new Date().toISOString();
    const nextVersionNumber = existing.definition.latest_version + 1;
    const version: SavedStrategyVersion = {
      id: randomUUID(),
      strategy_id: path[1],
      version_number: nextVersionNumber,
      strategy_hash: hash,
      strategy_spec: spec,
      created_by_user_id: "local-research-owner",
      created_at: now,
    };
    existing.definition = {
      ...existing.definition,
      name: spec.name,
      updated_at: now,
      latest_version: nextVersionNumber,
      latest_strategy_hash: hash,
      latest_strategy_spec: spec,
    };
    existing.versions.unshift(version);
    return NextResponse.json(version, { status: 201 });
  }

  if (route === "/market/signals") {
    try {
      const body = (await request.json()) as { dataset_id?: string; strategy?: Partial<StrategySpec> };
      const rec = store.datasets.get(body.dataset_id ?? "");
      if (!rec) return apiError(404, "DATASET_NOT_FOUND", "Dataset انتخاب‌شده وجود ندارد.");
      return NextResponse.json(evaluateSignals(rec, body.strategy ?? {}));
    } catch (error) {
      return apiError(422, "SIGNAL_EVALUATION_FAILED", error instanceof Error ? error.message : "محاسبه سیگنال ناموفق بود.");
    }
  }

  if (route === "/backtests") {
    try {
      const body = (await request.json()) as {
        dataset_id?: string;
        strategy?: Partial<StrategySpec>;
        execution?: Partial<ExecutionModel>;
      };
      const rec = store.datasets.get(body.dataset_id ?? "");
      if (!rec) return apiError(404, "DATASET_NOT_FOUND", "Dataset انتخاب‌شده وجود ندارد.");
      const result = executeBacktest(rec, body.strategy ?? {}, body.execution ?? {});
      store.backtests.set(result.run.id, result);
      store.backtestOrder.unshift(result.run.id);
      return NextResponse.json(result.run, { status: 201 });
    } catch (error) {
      return apiError(422, "BACKTEST_FAILED", error instanceof Error ? error.message : "اجرای بک‌تست ناموفق بود.");
    }
  }

  if (path[0] === "live-backtests" && path.length === 3 && path[2] === "stop") {
    const ls = store.liveSessions.get(path[1]);
    if (!ls) return apiError(404, "LIVE_BACKTEST_NOT_FOUND", "جلسه یافت نشد.");
    ls.session = {
      ...ls.session,
      status: "STOPPED",
      stopped_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    return NextResponse.json(ls.session);
  }

  if (route === "/live-backtests") {
    return apiError(422, "MT5_SNAPSHOT_REQUIRED", "Forward Test فقط با Snapshot زنده از MT5 Agent در محیط متصل پشتیبانی می‌شود.");
  }

  return apiError(404, "NOT_FOUND", `مسیر ${route} در سرویس محلی پشتیبانی نمی‌شود.`);
}

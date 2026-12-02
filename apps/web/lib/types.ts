import type { components } from "./api-schema";

type ApiDataset = components["schemas"]["DatasetSummary"];
type ApiStrategySpecInput = components["schemas"]["StrategySpec-Input"];
type ApiStrategySpecOutput = components["schemas"]["StrategySpec-Output"];
type ApiExecutionModel = components["schemas"]["ExecutionModel-Output"];
type ApiBacktestRun = components["schemas"]["BacktestRunResponse"];

/** API response contracts are generated from FastAPI's committed OpenAPI snapshot. */
export type Dataset = Omit<ApiDataset, "quality_summary"> & {
  quality_summary: ApiDataset["quality_summary"] & {
    status?: string;
    issue_counts?: Record<string, number>;
    issues?: Array<{ code: string; severity?: string; count?: number; row?: number }>;
    gap_count?: number;
    closed_bars?: number;
    open_bars?: number;
    unknown_closed_state_bars?: number;
  };
};

export type DatasetListResponse = components["schemas"]["DatasetListResponse"];
export type MarketBar = components["schemas"]["BarResponse"];
export type MarketBarsResponse = components["schemas"]["MarketBarsResponse"];
export type StrategySpec = Required<ApiStrategySpecInput>;
export type StrategySpecOutput = Required<ApiStrategySpecOutput>;
export type ExecutionModel = Required<ApiExecutionModel>;
export type StrategyValidation = components["schemas"]["StrategyValidationResponse"];
export type SavedStrategyVersion = {
  id: string;
  strategy_id: string;
  version_number: number;
  strategy_hash: string;
  strategy_spec: StrategySpecOutput;
  created_by_user_id: string;
  created_at: string;
};
export type SavedStrategyDefinition = {
  id: string;
  name: string;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
  latest_version: number;
  latest_strategy_hash: string;
  latest_strategy_spec: StrategySpecOutput;
};
export type SavedStrategyListResponse = { items: SavedStrategyDefinition[]; total: number };
export type SavedStrategyVersionListResponse = { strategy_id: string; items: SavedStrategyVersion[]; total: number };
export type BacktestRun = Omit<ApiBacktestRun, "execution_model"> & {
  execution_model: ExecutionModel;
};
export type BacktestRunListResponse = Omit<components["schemas"]["BacktestRunListResponse"], "items"> & { items: BacktestRun[] };
export type BacktestTrade = components["schemas"]["TradeResponse"];
export type TradeListResponse = components["schemas"]["TradeListResponse"];
export type EquityPoint = components["schemas"]["EquityPointResponse"];
export type EquityCurveResponse = components["schemas"]["EquityCurveResponse"];
export type SystemStatus = components["schemas"]["SystemStatusResponse"];
export type InstrumentStatus = components["schemas"]["InstrumentStatusResponse"];
export type Mt5SnapshotStatus = components["schemas"]["Mt5SnapshotStatusResponse"];

export type IndicatorPoint = { timestamp_utc: string; value: string | number | null };
export type IndicatorSeries = {
  name: string;
  label: string;
  kind: "overlay" | "oscillator";
  values: IndicatorPoint[];
};
export type MarketIndicators = {
  dataset_id: string;
  symbol: string;
  timeframe: string;
  returned_bars: number;
  volume_available: boolean;
  volume_source: "real_volume" | "tick_volume" | null;
  series: IndicatorSeries[];
  notes: string[];
};
export type StrategySignalMarker = {
  signal_time_utc: string;
  execution_time_utc: string;
  execution_price: string | number;
  direction: -1 | 0 | 1;
  code: string;
  reason: string;
};
export type StrategySignals = {
  dataset_id: string;
  dataset_hash: string;
  strategy_hash: string;
  returned_bars: number;
  marker_count: number;
  markers: StrategySignalMarker[];
  notes: string[];
};
export type LiveForwardSession = {
  id: string;
  symbol: string;
  timeframe: string;
  status: "RUNNING" | "STOPPED" | "NEEDS_RECONCILIATION" | "ERROR";
  strategy_name: string;
  strategy_hash: string;
  strategy_spec: StrategySpecOutput;
  execution_model: ExecutionModel;
  base_dataset_id: string;
  latest_dataset_id: string;
  dataset_hash_at_start: string;
  last_processed_bar_utc: string;
  last_processed_bar_age_seconds: number;
  last_snapshot_at: string;
  snapshot_age_seconds: number;
  error_message: string | null;
  state: Record<string, unknown>;
  trade_count: number;
  created_at: string;
  updated_at: string;
  stopped_at: string | null;
};
export type LiveForwardSessionList = { items: LiveForwardSession[]; total: number };

export type LiveForwardTradeList = {
  session_id: string;
  offset: number;
  limit: number;
  total: number;
  items: BacktestTrade[];
};


export type LiveQuote = {
  symbol: string;
  broker_symbol: string;
  timeframe: string;
  terminal_version: string | null;
  state: "QUOTE_AVAILABLE" | "STALE" | "NO_VALID_QUOTE";
  timestamp_utc: string | null;
  received_at: string;
  bid: string | null;
  ask: string | null;
  last: string | null;
  spread_price: string | null;
  age_seconds: number | null;
  current_bar: {
    timestamp_utc: string;
    open: string;
    high: string;
    low: string;
    close: string;
    tick_volume: number | null;
    real_volume: number | null;
    spread: number | null;
    is_closed: false;
  } | null;
  source: "META_TRADER_5_TERMINAL";
  order_execution: "NOT_IMPLEMENTED_READ_ONLY_AGENT";
};

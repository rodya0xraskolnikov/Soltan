"use client";

import {
  formatFixedInputPrice,
  formatLivePrice,
  type OrderType,
  type StructureLevelsSummary,
} from "@/lib/live-trading-logic";
import { TerminalIcon } from "../TerminalIcon";

type LiveKeyLevelsRibbonProps = {
  structure: StructureLevelsSummary | null;
  digits: number;
  orderType: OrderType;
  onApplyPrice: (target: "entry" | "stopLoss" | "takeProfit", value: string) => void;
};

type LevelItem = {
  id: string;
  label: string;
  persianLabel: string;
  value: number | null;
};

export function LiveKeyLevelsRibbon({
  structure,
  digits,
  orderType,
  onApplyPrice,
}: LiveKeyLevelsRibbonProps) {
  if (!structure) return null;

  const levels: LevelItem[] = [
    { id: "sessionHigh", label: "Session H", persianLabel: "سقف نشست", value: structure.sessionHigh },
    { id: "sessionLow", label: "Session L", persianLabel: "کف نشست", value: structure.sessionLow },
    { id: "prevHigh", label: "Prev H", persianLabel: "سقف قبلی", value: structure.prevHigh },
    { id: "prevLow", label: "Prev L", persianLabel: "کف قبلی", value: structure.prevLow },
  ];

  const canFillEntry = orderType === "limit" || orderType === "stop" || orderType === "stop_limit";

  return (
    <section className="live-structure-ribbon" aria-label="سطوح کلیدی ساختار قیمت OHLC">
      <div className="live-structure-ribbon-title">
        <TerminalIcon name="activity" size={14} />
        <div>
          <strong>سطوح ساختار قیمت (OHLC)</strong>
          <span>محاسبه‌شده از کندل‌های بسته‌شده · کلیک برای اعمال در فرم سفارش</span>
        </div>
      </div>

      <div className="live-structure-levels-list">
        {levels.map((level) => (
          <div key={level.id} className="live-structure-level-cell">
            <div className="live-structure-level-head">
              <span>{level.persianLabel}</span>
              <small>{level.label}</small>
            </div>
            <strong>{formatLivePrice(level.value, digits)}</strong>
            {level.value !== null ? (
              <div className="live-structure-level-actions">
                {canFillEntry ? (
                  <button
                    type="button"
                    onClick={() => onApplyPrice("entry", formatFixedInputPrice(level.value!, digits))}
                    title="اعمال به عنوان قیمت ورود"
                  >
                    Entry
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => onApplyPrice("stopLoss", formatFixedInputPrice(level.value!, digits))}
                  title="اعمال به عنوان حد ضرر"
                >
                  SL
                </button>
                <button
                  type="button"
                  onClick={() => onApplyPrice("takeProfit", formatFixedInputPrice(level.value!, digits))}
                  title="اعمال به عنوان حد سود"
                >
                  TP
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="live-structure-volatility">
        <div>
          <span>نوسان میانگین ATR(14)</span>
          <strong>{formatLivePrice(structure.atr14, digits)}</strong>
        </div>
        {structure.rangePositionPct !== null ? (
          <div className="live-range-meter">
            <div className="live-range-meter-head">
              <span>موقعیت در دامنه نشست</span>
              <b>{Math.round(structure.rangePositionPct)}%</b>
            </div>
            <div className="live-range-meter-track" aria-hidden="true">
              <div
                className="live-range-meter-fill"
                style={{ width: `${Math.round(structure.rangePositionPct)}%` }}
              />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

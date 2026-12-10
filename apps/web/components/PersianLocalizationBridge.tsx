"use client";

import { useLayoutEffect, type ReactNode } from "react";
import { faLabel } from "@/lib/i18n-fa";

type Props = { children: ReactNode };

const EXCLUDED_SELECTOR = [
  "svg",
  "canvas",
  "pre",
  "code",
  "[data-no-fa-translate]",
  ".qt-executive-dashboard",
  ".qt-exec-system-footer",
  ".reference-chart-toolbar",
  ".terminal-market-header",
  ".terminal-instrument-block",
  ".terminal-price-block",
  ".terminal-session-block",
  ".terminal-quote-group",
  ".terminal-user-chip",
  ".ict-chart-panel",
  ".reference-chart-panel",
  ".reference-chart-shell",
  ".ma-chart",
  ".ma-mini-chart",
  ".ma-sparkline",
  ".ma-profile-plot",
  ".qd-candles-svg",
  ".qd-chart-svg-wrap",
  ".chart-shell",
  ".market-chart",
  ".tradingview-chart-container",
  ".chart-canvas",
  ".chart-drawing-toolbar",
  ".chart-axis",
  ".price-axis",
  ".time-axis",
].join(",");

const TRANSLATABLE_ATTRIBUTES = ["placeholder", "title", "aria-label", "aria-description", "alt"] as const;

// MutationObserver also sees the changes made by this bridge. Remember the
// translated value so it is not translated a second time (e.g. "Bid" ->
// "خرید (Bid)" must never become "خرید (خرید (Bid))").
const translatedTextValues = new WeakMap<Text, string>();
const translatedAttributeValues = new WeakMap<Element, Map<string, string>>();

function isExcluded(element: Element | null): boolean {
  return Boolean(element?.closest(EXCLUDED_SELECTOR));
}

function translateTextNode(node: Text): void {
  const parent = node.parentElement;
  const value = node.nodeValue;
  if (!parent || !value || isExcluded(parent)) return;
  if (translatedTextValues.get(node) === value) return;
  if (["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT"].includes(parent.tagName)) return;

  const leading = value.match(/^\s*/)?.[0] ?? "";
  const trailing = value.match(/\s*$/)?.[0] ?? "";
  const content = value.slice(leading.length, value.length - trailing.length);
  if (!content || !/[A-Za-z]{2}/.test(content)) return;

  const translated = faLabel(content);
  if (translated !== content) {
    const nextValue = `${leading}${translated}${trailing}`;
    translatedTextValues.set(node, nextValue);
    node.nodeValue = nextValue;
  }
}

function translateElement(element: Element): void {
  if (isExcluded(element)) return;
  for (const attribute of TRANSLATABLE_ATTRIBUTES) {
    const current = element.getAttribute(attribute);
    if (!current || !/[A-Za-z]{2}/.test(current)) continue;
    let processed = translatedAttributeValues.get(element);
    if (processed?.get(attribute) === current) continue;
    const translated = faLabel(current);
    if (translated !== current) {
      if (!processed) {
        processed = new Map<string, string>();
        translatedAttributeValues.set(element, processed);
      }
      processed.set(attribute, translated);
      element.setAttribute(attribute, translated);
    }
  }
}

function translateSubtree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text);
    return;
  }
  if (!(root instanceof Element) && root !== document.body) return;

  const element = root instanceof Element ? root : document.body;
  if (isExcluded(element)) return;
  translateElement(element);

  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || isExcluded(parent)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let current: Node | null;
  while ((current = walker.nextNode())) translateTextNode(current as Text);
  element.querySelectorAll("*").forEach(translateElement);
}

/**
 * Localizes user-facing DOM text that is emitted by legacy and data-driven UI
 * components. Chart plots/canvases/SVGs are excluded so symbol codes, axes,
 * OHLC values, and chart annotations keep their original trading convention.
 * The canonical labels still live in lib/i18n-fa.ts and are shared by React UI.
 */
export function PersianLocalizationBridge({ children }: Props) {
  useLayoutEffect(() => {
    if (document.documentElement.lang !== "fa") document.documentElement.lang = "fa";
    document.documentElement.dir = "rtl";
    translateSubtree(document.body);

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData" && record.target.nodeType === Node.TEXT_NODE) {
          translateTextNode(record.target as Text);
          continue;
        }
        if (record.type === "attributes" && record.target instanceof Element) {
          translateElement(record.target);
          continue;
        }
        record.addedNodes.forEach(translateSubtree);
      }
    });

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRIBUTES],
    });

    return () => observer.disconnect();
  }, []);

  return <>{children}</>;
}

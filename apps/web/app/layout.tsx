import type { Metadata, Viewport } from "next";
import "@fontsource-variable/vazirmatn";
import type { ReactNode } from "react";
import "./globals.css";
import "../components/terminal/FootprintPage.css";
import "../components/terminal/LiquidityHeatmapPage.css";
import "../components/terminal/NewsIntelligencePage.css";
import "../components/terminal/MarketAnalysisPage.css";
import "../components/terminal/TerminalGlassTheme.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { PersianLocalizationBridge } from "@/components/PersianLocalizationBridge";

export const metadata: Metadata = {
  title: "QuantumTrade — پایانه هوشمند تحلیل XAUUSD",
  description: "پایانه حرفه‌ای تحلیل بازار XAUUSD، ارزیابی استراتژی و هوشمندی معاملات.",
  applicationName: "QuantumTrade",
  openGraph: {
    title: "QuantumTrade — پایانه هوشمند تحلیل XAUUSD",
    description: "پایانه حرفه‌ای تحلیل بازار XAUUSD، ارزیابی استراتژی و هوشمندی معاملات.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#070B12",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body><ThemeProvider><PersianLocalizationBridge>{children}</PersianLocalizationBridge></ThemeProvider></body>
    </html>
  );
}

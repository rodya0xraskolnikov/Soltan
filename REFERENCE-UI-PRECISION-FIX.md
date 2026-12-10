# QuantumTrade — Reference UI precision correction

## Scope
Dashboard only, scoped to `.reference-terminal[data-active-page="dashboard"]` at desktop viewport 1376×768. Other analytical pages and mobile/tablet breakpoints are not targeted by this final layer.

## What was corrected
- Replaced conflicting legacy blue/purple/flat card surfaces with a unified smoked-glass material: translucent layered navy/teal gradients, top-edge specular highlight, fine cool borders, restrained shadows, and `backdrop-filter: blur(17px) saturate(142%)`.
- Gave the left intelligence rail a teal-tinted glass surface and preserved separate visual treatments for signal cards, news card, and system status.
- Reworked analytical cards, positions panel, account panel, and right navigation to use the same glass material language without making every surface identical.
- Restored the champagne-gold active navigation treatment.
- Calibrated the 1376×768 desktop geometry against the supplied screenshot.

## Browser layout probe (Chromium, 1376×768)
The CSS was loaded into Chromium with a representative dashboard DOM matching the project component class structure. Computed rectangles:

| Element | x | y | width | height |
|---|---:|---:|---:|---:|
| Market header | 20 | 18 | 1174 | 50 |
| Chart toolbar | 20 | 91 | 1174 | 43 |
| Dashboard content | 20 | 144 | 1174 | 612 |
| Intelligence rail | 20 | 144 | 245 | 612 |
| Central workspace | 276 | 144 | 918 | 612 |
| Main chart | 276 | 144 | 918 | 302 |
| Volume Profile card | 276 | 457.5 | 303 | 154 |
| Footprint card | 591 | 457.5 | 296 | 154 |
| Order Book card | 899 | 457.5 | 295 | 154 |
| Positions panel | 276 | 623 | 611 | 133 |
| Account Summary | 899 | 623 | 295 | 133 |
| Persian navigation | 1205 | 91 | 151 | 665 |

The half-pixel y-coordinate on the analytical row is intentional; it rasterizes at approximately y=458.

## Validation
- Chromium CSSOM parsing: no unknown CSS rules reported.
- Computed glass styles verified on the probe: translucent multi-layer gradients, 17px backdrop blur, saturate(142%), fine borders and multi-layer shadows.
- Geometry verified at 1376×768 against the reference's measured regions.
- Full Next.js build and screenshot comparison against the running app were not performed because npm dependencies are not installed in this environment. The probe verifies CSS behavior and geometry, not the full React runtime.

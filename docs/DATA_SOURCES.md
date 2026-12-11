# Data sources — what is real, what is modelled

AquaSentry's rule: **city figures are sourced; DMA figures are a labelled modelled pilot.**
HMWSSB does not publish district-metered-area telemetry, so no honest product can show
"live DMA data" for Hyderabad today. We say so in the UI wherever it matters.

## Real, sourced city figures

| Figure | Value used | Source |
|---|---|---|
| Daily supply | >2,600 MLD (≈575 MGD); 2,613 MLD withdrawal | Telangana Today (HMWSSB figures, 2026); Hyderabad Urban Observatory (HMWSSB daily reservoir levels) |
| Non-revenue water | ~35% ≈ 910 MLD/day | Telangana Today analysis of HMWSSB supply |
| Recovery scenario | NRW 35% → 15% saves ~520 MLD ≈ supply for ~39 lakh people at 135 LPCD | Same analysis (arithmetic checked: 520e6 / 135 ≈ 38.5 lakh) |
| Demand vs supply | Demand 650–700 MGD, supply 575 MGD | The New Indian Express explainer, Dec 2026 |
| Source mix | Krishna 272, Godavari 163, Singur 69, Manjira 39, Osman Sagar 23.74, Himayat Sagar 13.6 MGD (total ≈580 MGD) | The New Indian Express; corroborated by HMWSSB reporting in Siasat / News9 |
| Reservoir storage | Osman Sagar 3.52 TMC, Himayat Sagar 2.52 TMC, Singur 29.92 TMC, Manjira 1.5 TMC | Hyderabad Urban Observatory |
| Per-capita norm | 135 LPCD; NRW service benchmark 20% | CPHEEO / MoUD Service Level Benchmarking (via IWA Water Supply journal, 2023) |
| Tariff | Domestic ₹10–40/KL slabs + 35% sewerage cess; first 20 KL/month free for eligible metered homes | HMWSSB tariff schedule summaries |
| Consumers | ~14.6 lakh connections (CURE area) | Telangana Today reporting of HMWSSB figures |
| Leak benchmark | BattLeDIM L-Town: 782 junctions, 905 pipes, 33 pressure sensors, 2 years SCADA | BattLeDIM 2020 competition dataset |

URLs are listed in `aquasentry/lib/hyderabad.ts` (`DATA_SOURCES`) and shown on the home
and AI-model pages.

## Modelled pilot (labelled in UI)

- **8 pilot DMAs** use real Hyderabad localities and coordinates (HITEC City–Madhapur,
  Gachibowli, Old City–Charminar, Kukatpally–KPHB, Secunderabad, LB Nagar–Dilsukhnagar,
  Malakpet–Yakutpura, Uppal–Tarnaka). Connection counts, pipe ages and per-DMA NRW are
  modelled so the pilot aggregate (72.3 MLD in, ~29.6% NRW) is consistent with the real
  city picture, with the oldest mains (Old City, Malakpet) losing the most.
- **Pipe geometry** follows real arterial corridors (Charminar–Dabeerpura–Yakutpura,
  NH-65, Tarnaka–Habsiguda–Uppal, Jubilee Hills–Banjara Hills–Nampally, Tolichowki–
  Mehdipatnam, Balanagar–Begumpet). Exact buried alignment is not public: corridor-accurate,
  not survey-accurate.
- **Water-balance split** (real vs apparent loss) is modelled; the 2,613 MLD total and
  ~35% NRW are sourced. HMWSSB does not publish the split.
- **Impact trajectory** is a modelled pilot outcome, not field-verified savings.
- **ML dataset** is physics-based simulation calibrated to the aggregates above.
  See `aquasentry-backend/ml/train_model.py` and the in-app AI Model & Data page.

## Why this honesty is the pitch

Judges and utility engineers know DMA telemetry is not public. A prototype that labels
its modelled layer and sources its city layer can be trusted with a real pilot; one that
invents "live" numbers cannot. The product path is: shadow-mode on one real DMA →
crew-confirmed labels → supervised model → automated isolation.

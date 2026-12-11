# AquaSentry — Hyderabad Water-Loss Intelligence

**Hyderabad already gets 2,613 million litres a day. About 910 of them never reach a tap.**
AquaSentry is a district-metered-area (DMA) intelligence layer for HMWSSB that finds
invisible leaks, ranks repairs by water saved and community need, and rehearses the
response — detect, isolate, reroute — before a crew is dispatched.

> City figures are **sourced**; DMA-level telemetry is a **labelled modelled pilot**
> (HMWSSB does not publish DMA data). See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).
> Demo walkthrough: [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## The problem, in real numbers

- HMWSSB supplies **>2,600 MLD** (575 MGD) from Krishna (272 MGD), Godavari (163),
  Singur (69), Manjira (39), Osman Sagar (23.7) and Himayat Sagar (13.6), against
  demand of **650–700 MGD**.
- **~35% is non-revenue water** — roughly **910 MLD lost daily** to leaks, meter
  error and unauthorised use.
- Cutting NRW to 15% would recover **~520 MLD**, enough for **~39 lakh people** at the
  CPHEEO 135 LPCD norm — without a new reservoir.
- The oldest mains (Old City–Charminar, Malakpet–Yakutpura) lose the most, in the
  communities least able to buy tanker water. Repair ranking is equity-weighted for
  exactly this reason.

## What is in the prototype

| Module | Route | What it does |
|---|---|---|
| Operations | `/dashboard` | City KPIs (2,613 MLD, 910 MLD NRW), 8 pilot DMAs, alerts |
| Pipeline map | `/map` | Real Hyderabad streets/satellite, Musi + Hussain Sagar, source trunks, corridor-accurate mains, DMA areas |
| **Leak simulation** | `/simulation` | Type "burst in Old City" — leak injects, pressure/flow react, AI detects, valves isolate, supply reroutes via the real alternate graph path |
| **AI suite** | `/ai` | 7 AIs built from scratch, no APIs: demand forecast, burst-risk, loss-type classifier, pressure + repair optimisers, Ask AquaSentry |
| **Daily AI audit** | `/report` | Report-generating AI: audits all DMAs, writes summary/findings/recommendations, share/copy/download |
| **Login** | `/login` | One-click demo login (operator / supervisor / field lead) |
| Anomaly detection | `/anomalies` | Night-flow + pressure-residual signals per DMA |
| Water balance | `/water-balance` | IWA audit at city scale (2,613 MLD, 35% NRW) |
| Repair priority | `/priority` | 100-point equity-weighted ranking |
| Field dispatch | `/field-dispatch` | Crew verification loop that creates training labels |
| Digital twin | `/digital-twin` | Pipe cross-section, corrosion, acoustic spectrum |
| Impact | `/impact` | Modelled pilot recovery trajectory |
| Data quality | `/data-quality` | Meter telemetry health |

## AI, measured honestly

Dataset: 23,040 hourly records, 8 DMAs, 120 days, physics-based
(diurnal demand, minimum night flow, FAVAD Q=C·P^1.15, meter faults as hard negatives).
Strict time split — train days 0–83, validation 84–101, test 102–119. Threshold chosen
on validation, applied unchanged to test.

| Model | Role | Test precision | Test recall | Test F1 |
|---|---|---|---|---|
| Isolation Forest | Unsupervised cold start, zero labels | 0.558 | 0.556 | 0.557 |
| Random Forest | Supervised, after field-confirmed labels | 0.974 | 0.865 | 0.916 |
| Logistic regression | Baseline | 0.696 | 0.952 | 0.805 |

These are measurements on simulated telemetry, **not** field performance. Reproduce:
`cd aquasentry-backend && python ml/train_model.py && python ml/train_ai_suite.py`. Technical-round Q&A: [docs/TECHNICAL_ROUND_PREP.md](docs/TECHNICAL_ROUND_PREP.md). Next validation: BattLeDIM L-Town
public benchmark, then 90-day shadow mode on one HMWSSB DMA.

## Run it

### One-Click Launch (Windows)
Double-click **`start.bat`** (or run `start.bat` from Command Prompt) in the repository root. It automatically checks/installs any missing Python and Node.js dependencies, starts the FastAPI backend on `http://localhost:8000`, starts the Next.js frontend on `http://localhost:3000`, and opens the portal in your browser.

### Manual Startup
Frontend only (all pages work standalone):
```bash
cd aquasentry
npm install
npm run dev        # http://localhost:3000
```

Backend (optional, same numbers via API):
```bash
cd aquasentry-backend
python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn main:app --port 8000
# http://localhost:8000/docs · /api/dashboard/kpis · /api/model/metrics · POST /api/simulate/leak
```

Production build check: `cd aquasentry && npm run build`.

## Stack

Next.js 16 + TypeScript + Tailwind v4 · Leaflet (CARTO/OSM + Esri satellite tiles,
canvas renderer) · Recharts · FastAPI · scikit-learn (Isolation Forest, Random Forest).

## Branch note

`main` is the original submission. Hyderabad rework lives on `branch-1`.

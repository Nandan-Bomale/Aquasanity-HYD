# AquaSentry — Technical Round Preparation (simple words)

Read this twice before the round. Every answer is 2–4 lines. If they go deeper,
the "one level deeper" line is there. **Golden rule: never fake.** If you don't
know, say: *"We haven't done that yet; here's how we would."* Judges forgive
gaps, they don't forgive invented numbers.

---

## 1. The 30-second explanation (start every answer from here)

"Hyderabad gets 2,613 MLD but loses ~35%, about 910 MLD, as non-revenue water.
AquaSentry divides the city into DMAs — small metered zones. For each zone we
watch inflow, pressure, night flow and billing. AI detects leaks, predicts
bursts, forecasts demand, separates meter loss from pipe loss, and generates a
daily audit report. All models are built by us from scratch, no external APIs."

**DMA** = District Metered Area. Think: one neighbourhood with one inlet meter.
If water entering ≠ water billed, something is lost inside that box. Small box =
easy to find the leak. This is standard worldwide practice (IWA).

**NRW** = Non-Revenue Water = water supplied but not billed. Two types:
- **Real loss** — physical leaks. Water leaves the pipe.
- **Apparent loss** — meter error, theft/unauthorised use. Water reaches people
  but nobody pays. Different problem, different crew. Our classifier separates them.

---

## 2. How does AI detect a leak? On what parameters?

Four parameters, always together:
1. **Minimum night flow (2–4 am)** — honest demand is near zero at night. If a
   DMA still pulls lots of water at 3 am, it's leaking. *This is our strongest signal.*
2. **Flow residual** — inflow minus billed consumption. Gap grows = loss grows.
3. **Pressure drop** — a leak is a new hole; pressure downstream sags.
4. **Billed ratio** — billed ÷ supplied. Falls when loss rises.

Supporting: hour, day of week, pipe age, pressure change in last hour.

Simple analogy: *"Like checking your home tank at 3 am — if the motor keeps
running when every tap is closed, there's a leak somewhere."*

## 3. How do you separate leak loss from meter loss?

By signature:
- **Leak:** night flow ↑, residual ↑, **pressure ↓** (water physically escaping).
- **Meter fault:** billed ratio ↓, **pressure normal** (water arrives, meter under-reads).
- **Unauthorised use:** billed ↓, night flow slightly ↑, consumption variance ↑.

Our **loss-type classifier** (multinomial logistic regression) learns these
signatures. Test accuracy **96.8%** on simulated data. Practical value: leak →
send excavation crew; meter fault → send meter crew. Digging for a meter fault
wastes lakhs.

## 4. Which models, and why those? Why not others?

| Job | Model | Why this one |
|---|---|---|
| Leak detection, day 1 (no labels) | **Isolation Forest** | Unsupervised — needs zero labelled leaks. It learns "normal" and flags whatever doesn't fit. Perfect cold start for a utility with no leak history. |
| Leak detection, after field confirmation | **Random Forest** | Once crews confirm real leaks, we have labels. RF handles non-linear patterns (night flow × pressure × age) and gives feature importance we can explain to engineers. F1 jumps 55.7% → **91.6%**. |
| Baseline | Logistic regression | Simple, fast, explainable. Every model must beat it, else it's not earning its complexity. F1 80.5%. |
| Demand forecast | **Ridge + Fourier features** | Demand is periodic (daily/weekly). Sine/cosine features capture peaks with few parameters; ridge prevents overfitting. MAPE **8.4%**, R² 0.92. |
| Burst-risk prediction | **Logistic regression** | Risk is mostly additive (age + brittleness + pressure…). It actually **beat Random Forest** (AUC 0.829 vs 0.803) — simpler model generalised better. Output is a clean probability engineers trust. |
| Loss-type (leak/meter/theft) | **Multinomial logistic** | 4 classes, clear signatures, probabilities per class. 96.8% accuracy. |
| Pressure optimisation | **FAVAD search** | Physics, not ML: leak flow ∝ pressure^1.15. Search lowest PRV setpoint keeping ≥1.2 bar at critical point. |
| Repair planning | **Genetic algorithm** | Choosing best repair set under crew budget is combinatorial (knapsack-like). Evolution (selection/crossover/mutation) finds near-optimal plan live, with equity bonus. |
| Daily audit report | **Statistical audit + template NLG** | Deterministic, auditable, no hallucination risk. A report a utility signs must never invent numbers — that's why NOT an LLM API. |

**Why not deep learning / LSTM / transformers?**
"Our data is tabular and modest (23k rows). Deep nets need far more data, are
harder to explain to a utility engineer, and would overfit. When we have years
of real SCADA time-series, LSTM/temporal models become worth it. Right model
for the data size is an engineering decision, not a fashion decision."

**Why no APIs (no OpenAI etc.)?**
"Three reasons: cost per call at city scale, data privacy (utility infrastructure
data shouldn't leave), and offline reliability — our whole app, including map
tiles, works without internet. Also the hackathon allows building from scratch,
so we did."

## 5. How did you train? Dataset?

Honest answer first: **"HMWSSB does not publish DMA-level telemetry, so no
public labelled Hyderabad leak dataset exists. We built a physics-based
digital-twin dataset calibrated to real city totals."**

- 8 pilot DMAs (real localities/coords), 120 days, hourly = **23,040 rows**.
- Physics inside: diurnal demand curve, minimum night flow, FAVAD
  (leak ∝ pressure^1.15), pressure head loss, meter faults as "hard negatives"
  (they look like loss but aren't leaks — model must not confuse them).
- 8.75% leak hours, meter-fault hours included.
- City numbers (2,613 MLD, 35% NRW, source mix) are **sourced real data**;
  DMA telemetry is **labelled modelled** everywhere in the UI.

**Train/validation/test:** strict **time split** — train days 0–83, validation
84–101, test 102–119. *Why time split, not random shuffle?* "Random shuffle
leaks future into training — the model would memorise patterns and test scores
would lie. Time split mimics real deployment: train on past, predict future."
Threshold chosen on validation, applied unchanged to test.

## 6. Accuracy — say it correctly

Don't say "accuracy" for leak detection (data is imbalanced — a model saying
"no leak always" is 91% accurate and useless). Say **precision, recall, F1**:

- **Precision** = of all alerts, how many were real. (False alarms waste crew trips.)
- **Recall** = of all real leaks, how many we caught. (Missed leaks waste water.)
- **F1** = balance of the two. **ROC-AUC** = overall ranking quality.

Our test results (simulated telemetry, held-out time):
- Isolation Forest: precision 55.8%, recall 55.6%, **F1 55.7%**, AUC 0.861.
  *"Cold start with zero labels — that's the honest starting point."*
- Random Forest: precision 97.4%, recall 86.5%, **F1 91.6%**, AUC 0.993.
  *"After field crews confirm leaks and we get labels. This is why the field
  dispatch / verification loop exists — it manufactures training labels."*
- Logistic baseline F1 80.5%. Demand forecast MAPE 8.4%. Burst-risk AUC 0.829.
  Loss classifier 96.8% accuracy (balanced classes, so accuracy is fair there).

**Feature importance (RF):** night-flow ratio 33%, flow residual 26%, pressure
14%, inflow 12%, billed ratio 5%, pipe age 4%. *"Exactly what leakage science
predicts — the model learned the right physics, not noise."*

## 7. How does rerouting work?

Network = graph. DMAs are nodes, pipes are edges. When a segment is isolated,
we remove that edge and run **breadth-first search (shortest path)** between its
two DMAs through neighbouring zones. That's the alternate route shown in green.
Supply restored % drops with route length (more friction/head loss). Production
version: weighted Dijkstra with head-loss + capacity constraints, validated by
hydraulic simulation (EPANET).

## 8. Simulation logic (they will ask)

Pressure surge (+34%) → burst-risk AI warns → burst → anomaly score rises →
detection delay depends on leak size vs pipe flow (bigger leak = bigger
residual = faster detection; slow seeps are the hard case) → alert + dispatch →
valves isolate → supply to affected DMA deliberately reduced → graph-search
reroute → restored %. Water saved compared against 24-hour complaint-led
baseline. All assumptions are printed in the UI.

## 9. Hard questions — ready answers

**"Your data is simulated. Why should we trust it?"**
"City totals are real and sourced. DMA telemetry doesn't exist publicly, so
simulated-but-physics-based is the correct prototype stage. We never present
simulated metrics as field performance. Next validation: BattLeDIM L-Town
public benchmark (782 junctions, 905 pipes, 33 pressure sensors, real leak
labels), then 90-day shadow mode on one real DMA — model predicts, humans
decide, we measure."

**"What sensors do you need in real life?"**
"DMA inlet flow meter + 2–3 pressure loggers per DMA + existing consumer
meters. That's it to start. Acoustic sensors only for pinpointing excavation."

**"Hyderabad supply is intermittent, not 24×7. Night flow?"**
"Correct, and that's our hardest real-world issue. With intermittent supply,
night-flow analysis applies during supply hours and we add supply-window
normalisation + pressure-transient features. We state this limitation openly."

**"How is this different from SCADA / existing systems?"**
"SCADA shows values; it doesn't decide. We add the decision layer: detect,
classify loss type, predict burst, rank repairs by water + equity, optimise
pressure, auto-write the daily audit. And it runs offline with no API cost."

**"Business model?"**
"Per-DMA SaaS + sensor retrofit. Economics: 1 MLD recovered ≈ ₹58 lakh/year
at ₹16/KL blended value. Recovering even 1% of 910 MLD pays for the system
many times over. Pilot ask: one DMA, 90 days shadow mode."

**"What if AI is wrong?"**
"Human-in-the-loop. AI alerts and ranks; operator approves dispatch. Every
field verification becomes a label that retrains the model — false alarms
literally make it smarter."

**"Scalability?"**
"Models are tiny (coefficients, not GPUs). Inference runs in the browser.
Adding a DMA = adding its inlet meter feed. City scale is a data-integration
problem, not a compute problem."

## 10. Words you must use correctly

- **Overfitting** — memorising training data, failing on new data. We fight it
  with time split, ridge regularisation, simple models.
- **Cold start** — no labelled data on day 1 → unsupervised Isolation Forest.
- **Hard negative** — meter fault: looks like loss, isn't a leak.
- **FAVAD** — leak flow grows with pressure to power ~1.15. Basis of PRV savings.
- **Equity-weighted** — repair ranking counts community vulnerability, so Old
  City (44.6% NRW, oldest pipes, poorest) ranks above rich areas. Water justice.
- **Shadow mode** — AI runs silently beside humans, predictions logged, no
  actions taken, accuracy measured safely before go-live.

## 11. Demo order for technical round

Login (one click) → AI Suite (show 7 AIs, run loss classifier presets, repair
optimiser) → Simulation "burst in Old City" (let captions run, don't rush) →
Daily AI Audit (generate + share) → Map (satellite layer) → close with pilot ask.

**One line to close:** "We didn't fake a single number. Real city data,
labelled simulation, measured models, built from scratch — ready for one real
DMA to prove it."

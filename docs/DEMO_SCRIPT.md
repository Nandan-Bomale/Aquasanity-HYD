# AquaSentry — 4-minute demo script (Hyderabad)

**Opening line (home page):**
"Hyderabad already gets 2,613 million litres a day from the Krishna, Godavari, Singur,
Manjira and the twin reservoirs. About 910 million litres — 35% — never reach a billed tap.
That's not a water-scarcity problem, it's a visibility problem. AquaSentry is the
visibility layer." Point at the source mix and the sourced figures. Say the honesty line
before they ask: "City numbers are sourced; DMA telemetry isn't published by HMWSSB, so
our pilot DMAs are modelled and labelled — here's exactly how."

**1. Map (45 s)** — `/map`
Real Hyderabad streets, Musi river, Hussain Sagar, source trunks entering from Osman
Sagar, Krishna and Godavari. Switch the layer control to Satellite to prove it's real
geography. Click P-103 Charminar–Malakpet: 62-year-old pit cast iron, 1.8 bar, active
leak signal. "The oldest mains lose the most water, in the neighbourhoods least able to
buy tanker water. That pattern drives our repair ranking."

**2. Simulation (90 s) — the centrepiece** — `/simulation`
Type **"burst in Old City"** and hit Inject leak. Narrate the stages as they fire:
pressure sags, flow residual climbs, anomaly score crosses threshold, AI localises to
P-103, isolation valves close, supply reroutes via the alternate path, 90%+ restored.
Read the outcome: kilolitres lost vs the 24-hour complaint-led baseline.
Then run **"slow leak in HITEC City 220 L/min"** — detection takes longer. "Big bursts
are easy. Slow seeps are the real enemy, and that's what minimum-night-flow analysis is
for." Toggle PRV modulation to show FAVAD pressure management cutting leak flow ~25%.

**3. AI suite (60 s)** — `/ai` (then Daily AI Audit `/report`)
"We trained on 23,040 hourly records across 8 DMAs, 120 days, strict time split — no
shuffling, no leakage. Isolation Forest cold-start: F1 55.7%, because a utility on day
one has no labels. After field crews confirm alerts, Random Forest: F1 91.6%, precision
97.4%. Night flow is the top feature, exactly as leakage science predicts. And here's
what we don't claim: these are simulated-telemetry metrics. Next validation is the public
BattLeDIM benchmark, then shadow mode on one real DMA."

**4. Close (30 s)** — `/priority` then home
Repair ranking is equity-weighted: Old City and Malakpet first, not the richest ward.
"If Hyderabad cut NRW from 35% to 15%, that's 520 MLD back — drinking water for 39 lakh
people, without a single new reservoir. AquaSentry is how you find it, prove it, and fix
it in the right order."

## Judge Q&A — short answers

- **"Is this real data?"** City totals, source mix, tariff, norms: sourced, links in-app.
  DMA telemetry: modelled pilot, labelled. HMWSSB doesn't publish it; nobody has it.
- **"Why not deep learning?"** Hourly tabular features, no field labels yet. Trees are
  more accurate here, train in seconds, and a utility engineer can interrogate them before
  digging up a road. Deep learning earns its place with acoustic waveforms later.
- **"How do you localise to a pipe?"** DMA inlet flow + pressure residual localises to a
  segment; acoustic correlation pinpoints within it. We validate DMA-level detection now
  and say so.
- **"Intermittent supply breaks night-flow, doesn't it?"** It makes it noisier — listed
  in our limits. Supply-window-aware baselines per DMA are the mitigation; Hyderabad's
  alternate-day supply actually creates a repeatable fill signature to learn from.
- **"Business model?"** Per-DMA SaaS + sensor retrofit for utilities; paid from recovered
  water value. At ₹16/KL blended, 1 MLD recovered ≈ ₹58 lakh/year.
- **"What do you need from HMWSSB?"** One DMA, inlet flow + pressure loggers, 90 days
  shadow mode. No operational risk, scored against crew-confirmed leaks.

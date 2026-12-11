// AquaSentry AI suite — every model here runs locally in the browser.
// No external APIs, no API keys. Trained models were built from scratch in
// aquasentry-backend/ml/ (train_model.py, train_ai_suite.py) on
// physics-informed simulated telemetry and exported as coefficients.
import models from './ai-models.json';
import { CITY, DMAS, PIPES, PILOT, type Dma, type Pipe } from './hyderabad';

export const AI_MODELS = models;
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

// ── 1. Demand forecast AI (Ridge, Fourier features) ─────────────────────────
export function forecastDemandRatio(hour: number, dow: number): number {
  const f = [1];
  for (const k of [1, 2, 3]) {
    f.push(Math.sin((2 * Math.PI * k * hour) / 24), Math.cos((2 * Math.PI * k * hour) / 24));
  }
  f.push(Math.sin((2 * Math.PI * dow) / 7), Math.cos((2 * Math.PI * dow) / 7), dow >= 5 ? 1 : 0);
  const m = models.demand_forecast;
  return m.intercept + f.reduce((s, v, i) => s + v * (m.coef[i] ?? 0), 0);
}
export function forecastNext24(dma: Dma, fromHour = 5, dow = 4) {
  const avgHourlyML = dma.supplyMLD / 24;
  return Array.from({ length: 24 }, (_, i) => {
    const hour = (fromHour + i) % 24;
    const ratio = forecastDemandRatio(hour, (dow + Math.floor((fromHour + i) / 24)) % 7);
    return { hour: `${String(hour).padStart(2, '0')}:00`, demandML: +(avgHourlyML * ratio * 1.55).toFixed(3), ratio: +ratio.toFixed(2) };
  });
}

// ── 2. Pipe burst-risk AI (logistic regression, exported coefficients) ──────
const BRITTLE: Record<string, number> = {
  'Pit Cast Iron': 1, 'Pit Cast Iron / AC': 1, 'Cast Iron': 0.7, 'Cast Iron / DI': 0.4,
  'Ductile Iron': 0, 'HDPE / DI': 0, 'Mild Steel / DI': 0.2, 'Mild Steel': 0.2,
};
export function burstRisk(pipe: Pipe): { pct: number; band: string; drivers: string[] } {
  const dma = DMAS.find((z) => z.id === pipe.from);
  const x = [pipe.age, BRITTLE[pipe.material] ?? 0.4, pipe.diameter, pipe.pressureBar,
             pipe.risk === 'CRITICAL' ? 7 : pipe.risk === 'HIGH' ? 5 : 3,
             pipe.age > 40 ? 0.8 : 0.4, pipe.hasLeak ? 4 : 1, dma?.nrw ?? 30];
  const m = models.burst_risk;
  const z = x.map((v, i) => (v - m.scaler_mean[i]) / m.scaler_scale[i]);
  const pct = Math.round(sigmoid(m.intercept + z.reduce((s, v, i) => s + v * m.coef[i], 0)) * 100);
  const drivers: string[] = [];
  if (pipe.age > 40) drivers.push(`${pipe.age}-year-old pipe`);
  if ((BRITTLE[pipe.material] ?? 0) >= 0.7) drivers.push(`brittle ${pipe.material}`);
  if (pipe.hasLeak) drivers.push('active leak history');
  if (pipe.pressureBar > 3.5) drivers.push(`high pressure ${pipe.pressureBar} bar`);
  if ((dma?.nrw ?? 0) > 35) drivers.push(`DMA NRW ${dma!.nrw}%`);
  return { pct, band: pct >= 55 ? 'CRITICAL' : pct >= 35 ? 'HIGH' : pct >= 18 ? 'MEDIUM' : 'LOW', drivers };
}

// ── 3. Loss-type classifier AI: leak vs meter fault vs unauthorised ────────
export type LossInput = { nightFlow: number; residual: number; pressureDrop: number; billedRatio: number; variance: number };
export function classifyLoss(input: LossInput) {
  const m = models.loss_classifier;
  const x = [input.nightFlow, input.residual, input.pressureDrop, input.billedRatio, input.variance];
  const z = x.map((v, i) => (v - m.scaler_mean[i]) / m.scaler_scale[i]);
  const scores = m.coef.map((row, c) => m.intercept[c] + row.reduce((s, v, i) => s + v * z[i], 0));
  const exps = scores.map((s) => Math.exp(s - Math.max(...scores)));
  const probs = exps.map((e) => e / exps.reduce((a, b) => a + b, 0));
  const labels: Record<string, string> = {
    normal: 'Normal — no loss signature', leak: 'Physical leak (real loss)',
    meter_fault: 'Meter fault / under-registration (apparent loss)',
    unauthorised: 'Unauthorised use suspected (apparent loss)',
  };
  const actions: Record<string, string> = {
    normal: 'Keep monitoring. No crew needed.',
    leak: 'Dispatch leak crew — dig here. Pressure is dropping, so water is physically escaping.',
    meter_fault: 'Do NOT dig. Replace / recalibrate meters — pressure is normal, billing is missing.',
    unauthorised: 'Send inspection team — consumption pattern does not match billing.',
  };
  return m.classes.map((c, i) => ({ id: c, label: labels[c], action: actions[c], prob: Math.round(probs[i] * 100) }))
    .sort((a, b) => b.prob - a.prob);
}

// ── 4. Pressure optimisation AI (FAVAD search) ──────────────────────────────
// Searches PRV setpoints: minimise leakage Q=C·P^1.15 subject to keeping
// minimum service pressure at the critical (highest / farthest) point.
export function optimisePressure(currentBar: number, leakLpm: number, minServiceBar = 1.2) {
  const headLoss = 0.55; // bar lost to friction/elevation to critical point
  let best = { setpoint: currentBar, leak: leakLpm, critical: currentBar - headLoss, savedPct: 0 };
  for (let p = currentBar; p >= 1.4; p -= 0.05) {
    const critical = p - headLoss;
    if (critical < minServiceBar) break;
    const leak = leakLpm * Math.pow(p / currentBar, 1.15);
    if (leak < best.leak) best = { setpoint: +p.toFixed(2), leak: Math.round(leak), critical: +critical.toFixed(2), savedPct: Math.round((1 - leak / leakLpm) * 100) };
  }
  return best;
}

// ── 5. Repair-plan optimiser AI (genetic algorithm, runs live) ─────────────
// Chooses which repairs to do this week under a crew-days budget, maximising
// water saved + equity weight (vulnerable areas count extra).
export type RepairJob = { id: string; name: string; dma: string; savedKLDay: number; crewDays: number; equity: number };
export const REPAIR_JOBS: RepairJob[] = [
  { id: 'R-01', name: 'P-103 Charminar–Malakpet main renewal (phase 1)', dma: 'Old City–Charminar', savedKLDay: 922, crewDays: 6, equity: 0.85 },
  { id: 'R-02', name: 'P-104 Malakpet–LB Nagar leak repair', dma: 'Malakpet–Yakutpura', savedKLDay: 547, crewDays: 3, equity: 0.75 },
  { id: 'R-03', name: 'Old City meter replacement (2,400 meters)', dma: 'Old City–Charminar', savedKLDay: 310, crewDays: 4, equity: 0.85 },
  { id: 'R-04', name: 'Secunderabad PRV installation + tuning', dma: 'Secunderabad', savedKLDay: 280, crewDays: 2, equity: 0.5 },
  { id: 'R-05', name: 'Kukatpally DMA inlet meter + night-flow audit', dma: 'Kukatpally–KPHB', savedKLDay: 190, crewDays: 2, equity: 0.4 },
  { id: 'R-06', name: 'Uppal–Tarnaka joint resealing', dma: 'Uppal–Tarnaka', savedKLDay: 165, crewDays: 3, equity: 0.35 },
  { id: 'R-07', name: 'HITEC City pressure modulation (night)', dma: 'HITEC City–Madhapur', savedKLDay: 140, crewDays: 1, equity: 0.25 },
  { id: 'R-08', name: 'LB Nagar unauthorised-use inspection drive', dma: 'LB Nagar–Dilsukhnagar', savedKLDay: 230, crewDays: 3, equity: 0.45 },
  { id: 'R-09', name: 'Gachibowli smart-meter rollout (phase 1)', dma: 'Gachibowli–Financial District', savedKLDay: 120, crewDays: 4, equity: 0.15 },
  { id: 'R-10', name: 'Malakpet service-line renewal (800 lines)', dma: 'Malakpet–Yakutpura', savedKLDay: 260, crewDays: 5, equity: 0.75 },
];
export function optimiseRepairPlan(budgetDays: number) {
  // Seeded RNG: same budget → same plan, reproducible in demos and audits.
  let seed = 1234567 + budgetDays * 7919;
  const rand = () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519); return ((seed ^= seed >>> 13) >>> 0) / 4294967296; };
  const fitness = (genes: boolean[]) => {
    const days = genes.reduce((s, g, i) => s + (g ? REPAIR_JOBS[i].crewDays : 0), 0);
    if (days > budgetDays) return -1;
    return genes.reduce((s, g, i) => s + (g ? REPAIR_JOBS[i].savedKLDay * (1 + REPAIR_JOBS[i].equity) : 0), 0);
  };
  let pop = Array.from({ length: 60 }, () => REPAIR_JOBS.map(() => rand() < 0.4));
  for (let gen = 0; gen < 120; gen++) {
    pop.sort((a, b) => fitness(b) - fitness(a));
    const parents = pop.slice(0, 20);
    pop = [...parents];
    while (pop.length < 60) {
      const a = parents[Math.floor(rand() * parents.length)];
      const b = parents[Math.floor(rand() * parents.length)];
      pop.push(a.map((g, i) => {
        const child = rand() < 0.5 ? g : b[i];
        return rand() < 0.06 ? !child : child;   // mutation
      }));
    }
  }
  pop.sort((a, b) => fitness(b) - fitness(a));
  const chosen = REPAIR_JOBS.filter((_, i) => pop[0][i]);
  return {
    chosen,
    crewDays: chosen.reduce((s, j) => s + j.crewDays, 0),
    savedKLDay: chosen.reduce((s, j) => s + j.savedKLDay, 0),
    savedLakhPerYear: Math.round((chosen.reduce((s, j) => s + j.savedKLDay, 0) * 365 * 16) / 100000),
  };
}

// ── 6. Daily AI audit report generator ──────────────────────────────────────
// Statistical audit + template-based natural-language generation, all local.
// Deterministic per date (seeded) so the same day always gives the same report.
function seeded(seedStr: string) {
  let h = 2166136261;
  for (const c of seedStr) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^= h >>> 13) >>> 0) / 4294967296; };
}
export type AuditFinding = { severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'GOOD'; dma: string; title: string; detail: string; action: string };
export function generateDailyAudit(dateStr: string) {
  const rnd = seeded(dateStr);
  const rows = DMAS.map((z) => {
    const jitter = (rnd() - 0.5) * 3.2;
    const nrwToday = +(z.nrw + jitter).toFixed(1);
    const supply = +(z.supplyMLD * (0.97 + rnd() * 0.06)).toFixed(2);
    const lossMLD = +(supply * nrwToday / 100).toFixed(2);
    const nightFlow = +(0.14 + nrwToday / 220 + (rnd() - 0.5) * 0.03).toFixed(3);
    const anomalies = Math.max(0, Math.round((nrwToday - 18) / 6 + (rnd() - 0.4) * 3));
    return { dma: z, nrwToday, supply, lossMLD, nightFlow, anomalies,
             revenueLossLakh: +(lossMLD * 1000 * 16 / 100000).toFixed(2) };
  }).sort((a, b) => b.nrwToday - a.nrwToday);

  const totalSupply = rows.reduce((s, r) => s + r.supply, 0);
  const totalLoss = rows.reduce((s, r) => s + r.lossMLD, 0);
  const pilotNRW = totalLoss / totalSupply * 100;
  const worst = rows[0], best = rows[rows.length - 1];

  const findings: AuditFinding[] = [];
  for (const r of rows) {
    if (r.nrwToday >= 40) findings.push({ severity: 'CRITICAL', dma: r.dma.name,
      title: `NRW ${r.nrwToday}% — ${r.lossMLD} MLD lost today`,
      detail: `Night-flow ratio ${r.nightFlow} indicates continuous leakage when demand should be near zero. Revenue loss ≈ ₹${r.revenueLossLakh} lakh/day at ₹16/KL blended value.`,
      action: 'Dispatch leak-localisation crew within 24 h; check oldest mains first.' });
    else if (r.nrwToday >= 32) findings.push({ severity: 'HIGH', dma: r.dma.name,
      title: `NRW ${r.nrwToday}% — above pilot average`,
      detail: `${r.anomalies} anomaly hours flagged. Loss ${r.lossMLD} MLD (≈ ₹${r.revenueLossLakh} lakh/day).`,
      action: 'Night-flow step test this week; verify DMA inlet meter calibration.' });
    else if (r.nrwToday >= 26) findings.push({ severity: 'MEDIUM', dma: r.dma.name,
      title: `NRW ${r.nrwToday}% — watch list`,
      detail: `Loss ${r.lossMLD} MLD. Within tolerance but drifting up if night flow rises.`,
      action: 'Continue monitoring; include in next pressure-modulation cycle.' });
  }
  findings.push({ severity: 'GOOD', dma: best.dma.name,
    title: `Best performer — NRW ${best.nrwToday}%`,
    detail: `Newer ${best.dma.dominantMaterial} network (avg age ${best.dma.pipeAge} yrs) shows what renewal achieves.`,
    action: 'Use as benchmark DMA for the shadow-mode pilot.' });

  const summary =
    `On ${dateStr}, the 8 pilot DMAs received ${totalSupply.toFixed(1)} MLD and lost an estimated ` +
    `${totalLoss.toFixed(1)} MLD (${pilotNRW.toFixed(1)}% NRW) — about ₹${(totalLoss * 1000 * 16 / 100000).toFixed(1)} lakh of water in one day. ` +
    `${worst.dma.name} remains the critical zone at ${worst.nrwToday}% NRW; its ${worst.dma.pipeAge}-year-old ` +
    `${worst.dma.dominantMaterial} mains are the single largest recoverable loss in the pilot. ` +
    `City context: Hyderabad receives ${CITY.supplyMLD.toLocaleString('en-IN')} MLD with ~${CITY.nrwPct}% NRW ` +
    `(~${CITY.nrwMLD} MLD/day). Bringing the pilot to the 15% target would recover ` +
    `${(totalLoss - totalSupply * 0.15).toFixed(1)} MLD/day in these 8 DMAs alone.`;

  const recommendations = [
    `1. Leak crew to ${worst.dma.name} first — highest loss, highest vulnerability (${worst.dma.vulnerability}), equity-weighted priority #1.`,
    `2. Run the loss-type classifier before digging: meter faults need meter crews, not excavators.`,
    `3. Enable PRV night pressure modulation in WARNING/CRITICAL DMAs (FAVAD: −22% pressure ≈ −25% leak flow).`,
    `4. Re-audit tomorrow; escalate any DMA whose night-flow ratio rises 3 days in a row.`,
  ];

  const markdown =
`# AquaSentry Daily AI Audit — ${dateStr}
HMWSSB Hyderabad pilot · 8 DMAs · generated locally by AquaSentry AI (no external API)
Pilot telemetry is modelled and calibrated to sourced city totals (see docs/DATA_SOURCES.md).

## Executive summary
${summary}

## DMA table
| DMA | Supply (MLD) | NRW % | Loss (MLD) | Night-flow ratio | Anomaly hours | Revenue loss ₹ lakh/day |
|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r.dma.name} | ${r.supply} | ${r.nrwToday} | ${r.lossMLD} | ${r.nightFlow} | ${r.anomalies} | ${r.revenueLossLakh} |`).join('\n')}

## Findings
${findings.map((f) => `- **[${f.severity}] ${f.dma}** — ${f.title}. ${f.detail} Action: ${f.action}`).join('\n')}

## Recommendations
${recommendations.join('\n')}
`;
  return { rows, totalSupply, totalLoss, pilotNRW, worst, best, findings, summary, recommendations, markdown };
}

// ── 7. Ask AquaSentry — local intent-matching assistant (no API) ───────────
export function askAquaSentry(qRaw: string): string {
  const q = qRaw.toLowerCase();
  const worst = [...DMAS].sort((a, b) => b.nrw - a.nrw)[0];
  const best = [...DMAS].sort((a, b) => a.nrw - b.nrw)[0];
  const risky = [...PIPES].map((p) => ({ p, r: burstRisk(p) })).sort((a, b) => b.r.pct - a.r.pct)[0];
  if (q.includes('worst') || q.includes('highest loss') || q.includes('most loss'))
    return `${worst.name} is worst: ${worst.nrw}% NRW on ${worst.supplyMLD} MLD supply — about ${(worst.supplyMLD * worst.nrw / 100).toFixed(1)} MLD lost daily. Its pipes average ${worst.pipeAge} years old (${worst.dominantMaterial}).`;
  if (q.includes('best'))
    return `${best.name} performs best at ${best.nrw}% NRW — newer ${best.dominantMaterial} pipes, average age ${best.pipeAge} years.`;
  if (q.includes('burst') || q.includes('risk'))
    return `Highest burst risk: ${risky.p.id} ${risky.p.name} at ${risky.r.pct}% (${risky.r.band}). Drivers: ${risky.r.drivers.join(', ') || 'age and pressure'}.`;
  if (q.includes('city') || q.includes('hyderabad') || q.includes('total'))
    return `Hyderabad receives ${CITY.supplyMLD.toLocaleString('en-IN')} MLD; ~${CITY.nrwPct}% (~${CITY.nrwMLD} MLD/day) is non-revenue water. Cutting NRW to 15% recovers ~${CITY.recoveredMLD} MLD — enough for ~${CITY.peopleEquivalent} people at 135 LPCD.`;
  if (q.includes('pilot'))
    return `The pilot covers 8 DMAs, ${PILOT.households.toLocaleString('en-IN')} connections, ${PILOT.supplyMLD} MLD supply, ${PILOT.pipesKm} km of mains, at ${PILOT.nrwPct}% modelled NRW.`;
  if (q.includes('fix first') || q.includes('priority') || q.includes('repair'))
    return `Fix ${worst.name} first: highest NRW (${worst.nrw}%), oldest pipes, and highest community vulnerability (${worst.vulnerability}) — it wins on water saved AND equity.`;
  if (q.includes('meter'))
    return `Meter loss is apparent loss: water reaches homes but is not billed. Signature: billed ratio drops while pressure stays normal. Our loss-type classifier separates it from physical leaks so we send meter crews, not excavators.`;
  if (q.includes('leak') && (q.includes('detect') || q.includes('how')))
    return `We watch night flow (2–4 am, when honest demand is near zero), flow residual (inflow minus billed) and pressure drop. A leak raises night flow and residual while pressure sags — Isolation Forest flags it cold-start, Random Forest confirms after field labels.`;
  return `I can answer about worst/best DMA, burst risk, city totals, pilot size, repair priority, meter loss, and how leak detection works. Try: "which DMA is worst?"`;
}

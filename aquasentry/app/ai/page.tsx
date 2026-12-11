'use client';
import { useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { DMAS, PIPES } from '@/lib/hyderabad';
import {
  AI_MODELS, askAquaSentry, burstRisk, classifyLoss, forecastNext24,
  optimisePressure, optimiseRepairPlan, type LossInput,
} from '@/lib/ai';

const card = 'rounded-xl border border-slate-800 bg-[#0f1a22] p-5';
const h2 = 'text-base font-bold';
const sub = 'mt-1 text-xs leading-relaxed text-slate-500';
const badge = 'rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-300';

export default function AiSuitePage() {
  const [dmaId, setDmaId] = useState('Z-003');
  const dma = DMAS.find((z) => z.id === dmaId)!;
  const forecast = useMemo(() => forecastNext24(dma), [dma]);

  const risks = useMemo(() => PIPES.filter((p) => p.from.startsWith('Z-'))
    .map((p) => ({ pipe: p, ...burstRisk(p) })).sort((a, b) => b.pct - a.pct), []);

  const [loss, setLoss] = useState<LossInput>({ nightFlow: 0.46, residual: 24, pressureDrop: 0.3, billedRatio: 0.74, variance: 0.3 });
  const lossResult = useMemo(() => classifyLoss(loss), [loss]);

  const [pressure, setPressure] = useState(3.4);
  const [leak, setLeak] = useState(640);
  const prv = useMemo(() => optimisePressure(pressure, leak), [pressure, leak]);

  const [budget, setBudget] = useState(10);
  const [plan, setPlan] = useState(() => optimiseRepairPlan(10));

  const [question, setQuestion] = useState('');
  const [chat, setChat] = useState<{ q: string; a: string }[]>([
    { q: 'Which DMA is worst?', a: askAquaSentry('which dma is worst') },
  ]);

  const df = AI_MODELS.demand_forecast, br = AI_MODELS.burst_risk, lc = AI_MODELS.loss_classifier;

  return (
    <div className="min-h-screen bg-[#0b1116] p-6 text-slate-100 md:p-8">
      <div className="mb-6 border-b border-slate-800 pb-4">
        <h1 className="text-2xl font-bold tracking-tight">AI Suite — built from scratch, zero APIs</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          Seven AI systems, every one trained or built by us and running locally in your browser.
          No OpenAI, no external API keys, works offline. Metrics below are measured on held-out
          test data (simulated telemetry — HMWSSB DMA data is not public, and we say so).
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {['1 Leak detector', '2 Demand forecast', '3 Burst-risk', '4 Loss-type classifier',
            '5 Pressure optimiser', '6 Repair-plan optimiser', '7 Daily audit AI + Ask AquaSentry'].map((t) => (
            <span key={t} className={badge}>{t}</span>
          ))}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* Demand forecast */}
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className={h2}>📈 Demand Forecast AI</h2>
              <p className={sub}>Ridge regression on Fourier time features — learns morning/evening peaks and the night minimum, predicts the next 24 hours so reservoirs and pumps are scheduled before demand hits.</p></div>
            <span className={badge}>MAPE {df.test_mape_pct}% · R² {df.test_r2}</span>
          </div>
          <select value={dmaId} onChange={(e) => setDmaId(e.target.value)}
            className="mt-3 rounded-lg border border-slate-700 bg-[#0b1116] px-3 py-2 text-sm">
            {DMAS.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
          </select>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={forecast} margin={{ top: 10, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="hour" tick={{ fill: '#94a3b8', fontSize: 10 }} interval={3} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <Tooltip contentStyle={{ background: '#0f1a22', border: '1px solid #334155', borderRadius: 8 }} />
              <Line dataKey="demandML" name="Forecast demand (ML/hour)" stroke="#38bdf8" strokeWidth={2.5} dot={false} />
            </LineChart>
          </ResponsiveContainer>
          <p className={sub}>Trained on {df.rows.toLocaleString('en-IN')} hourly records, time split (train days 0–95, test 108–119). Peak forecast: {Math.max(...forecast.map((f) => f.demandML)).toFixed(2)} ML/h.</p>
        </section>

        {/* Burst risk */}
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className={h2}>💥 Pipe Burst-Risk AI</h2>
              <p className={sub}>Logistic regression on age, material brittleness, diameter, pressure, transients, soil corrosivity, leak history and DMA NRW. Predicts which pipe bursts next — before it does.</p></div>
            <span className={badge}>AUC {br.logistic_test_auc} · beats RF {br.rf_test_auc}</span>
          </div>
          <div className="mt-3 space-y-2">
            {risks.slice(0, 6).map(({ pipe, pct, band, drivers }) => (
              <div key={pipe.id} className="flex items-center gap-3 text-sm">
                <span className="w-14 shrink-0 font-mono text-xs text-sky-300">{pipe.id}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium">{pipe.name}</div>
                  <div className="truncate text-[11px] text-slate-500">{drivers.join(' · ') || `${pipe.age} yrs, ${pipe.material}`}</div>
                </div>
                <div className="h-2 w-24 shrink-0 overflow-hidden rounded bg-slate-800">
                  <div className={`h-full ${pct >= 55 ? 'bg-red-500' : pct >= 35 ? 'bg-orange-400' : 'bg-sky-500'}`} style={{ width: `${pct}%` }} />
                </div>
                <span className="w-16 shrink-0 text-right text-xs font-bold">{pct}% {band}</span>
              </div>
            ))}
          </div>
          <p className={sub}>Trained on {br.rows.toLocaleString('en-IN')} pipe segments. Logistic regression beat Random Forest here — the risk relationship is mostly additive, so the simpler model generalises better.</p>
        </section>

        {/* Loss classifier */}
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className={h2}>🔍 Loss-Type Classifier AI</h2>
              <p className={sub}>The money question: is water physically leaking, or is it meter loss? Leak = night flow ↑, pressure ↓. Meter fault = billing ↓, pressure normal. Multinomial logistic regression separates them so the right crew is sent.</p></div>
            <span className={badge}>Accuracy {Math.round(lc.test_accuracy * 1000) / 10}%</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            {([
              ['nightFlow', 'Night-flow ratio', 0.05, 0.7, 0.01],
              ['residual', 'Flow residual %', 0, 50, 1],
              ['pressureDrop', 'Pressure drop (bar)', 0, 0.6, 0.01],
              ['billedRatio', 'Billed ratio', 0.3, 1, 0.01],
              ['variance', 'Consumption variance', 0.05, 0.9, 0.01],
            ] as const).map(([key, label, min, max, step]) => (
              <label key={key} className="block">
                <span className="text-slate-400">{label}: <b className="text-slate-100">{loss[key]}</b></span>
                <input type="range" min={min} max={max} step={step} value={loss[key]}
                  onChange={(e) => setLoss({ ...loss, [key]: parseFloat(e.target.value) })}
                  className="mt-1 w-full accent-sky-500" />
              </label>
            ))}
            <div className="flex flex-wrap items-end gap-1.5">
              <button onClick={() => setLoss({ nightFlow: 0.46, residual: 24, pressureDrop: 0.3, billedRatio: 0.74, variance: 0.3 })}
                className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] hover:border-red-400">Leak preset</button>
              <button onClick={() => setLoss({ nightFlow: 0.19, residual: 6, pressureDrop: 0.02, billedRatio: 0.52, variance: 0.34 })}
                className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] hover:border-amber-400">Meter preset</button>
              <button onClick={() => setLoss({ nightFlow: 0.31, residual: 13, pressureDrop: 0.05, billedRatio: 0.58, variance: 0.62 })}
                className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] hover:border-orange-400">Unauthorised preset</button>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            {lossResult.map((r) => (
              <div key={r.id}>
                <div className="flex justify-between text-xs"><span className="font-medium">{r.label}</span><b>{r.prob}%</b></div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded bg-slate-800">
                  <div className="h-full bg-sky-500" style={{ width: `${r.prob}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 rounded-lg bg-[#0b1116] p-3 text-xs text-emerald-300">→ {lossResult[0].action}</p>
        </section>

        {/* Pressure optimiser */}
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className={h2}>🎛️ Pressure Optimisation AI</h2>
              <p className={sub}>Searches PRV setpoints using FAVAD physics (leak flow ∝ pressure^1.15): lowest pressure that still keeps ≥1.2 bar at the critical point. Less pressure = less leakage, same service.</p></div>
            <span className={badge}>FAVAD search</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <label>Current pressure: <b>{pressure.toFixed(1)} bar</b>
              <input type="range" min={2} max={5} step={0.1} value={pressure}
                onChange={(e) => setPressure(parseFloat(e.target.value))} className="mt-1 w-full accent-sky-500" /></label>
            <label>Current leak flow: <b>{leak} L/min</b>
              <input type="range" min={100} max={2000} step={20} value={leak}
                onChange={(e) => setLeak(parseInt(e.target.value))} className="mt-1 w-full accent-sky-500" /></label>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-sky-400">{prv.setpoint} bar</div><div className="text-[11px] text-slate-500">recommended PRV setpoint</div></div>
            <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-emerald-400">−{prv.savedPct}%</div><div className="text-[11px] text-slate-500">leak flow ({leak} → {prv.leak} L/min)</div></div>
            <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-slate-100">{prv.critical} bar</div><div className="text-[11px] text-slate-500">at critical point (≥1.2 ✓)</div></div>
          </div>
        </section>

        {/* Repair optimiser */}
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className={h2}>🧬 Repair-Plan Optimiser AI</h2>
              <p className={sub}>Genetic algorithm (evolution: selection, crossover, mutation — 120 generations, runs live) picks this week&apos;s repairs under a crew budget, maximising water saved with an equity bonus for vulnerable areas.</p></div>
            <span className={badge}>Genetic algorithm</span>
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs">
            <span>Crew budget: <b>{budget} crew-days</b></span>
            <input type="range" min={3} max={25} value={budget} onChange={(e) => setBudget(parseInt(e.target.value))}
              className="flex-1 accent-sky-500" />
            <button onClick={() => setPlan(optimiseRepairPlan(budget))}
              className="rounded-lg bg-sky-500 px-3 py-1.5 font-semibold text-white hover:bg-sky-400">Optimise</button>
          </div>
          <ul className="mt-3 space-y-1.5 text-xs">
            {plan.chosen.map((j) => (
              <li key={j.id} className="flex justify-between gap-2 rounded-lg bg-[#0b1116] px-3 py-2">
                <span>{j.name}</span>
                <span className="shrink-0 text-slate-400">{j.savedKLDay} KL/day · {j.crewDays}d</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm">Total: <b className="text-emerald-400">{plan.savedKLDay.toLocaleString('en-IN')} KL/day saved</b>
            {' '}· {plan.crewDays} crew-days · ≈ ₹{plan.savedLakhPerYear} lakh/year recovered</p>
        </section>

        {/* Ask */}
        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div><h2 className={h2}>💬 Ask AquaSentry</h2>
              <p className={sub}>Local intent-matching assistant over live pilot data — no LLM API. Ask about worst DMA, burst risk, city totals, meter loss…</p></div>
            <span className={badge}>On-device NLP</span>
          </div>
          <div className="mt-3 max-h-56 space-y-3 overflow-y-auto pr-1">
            {chat.map((c, i) => (
              <div key={i}>
                <div className="text-right"><span className="inline-block rounded-xl bg-sky-600 px-3 py-1.5 text-xs">{c.q}</span></div>
                <div className="mt-1"><span className="inline-block max-w-[92%] rounded-xl bg-[#0b1116] px-3 py-2 text-xs leading-relaxed text-slate-200">{c.a}</span></div>
              </div>
            ))}
          </div>
          <form className="mt-3 flex gap-2" onSubmit={(e) => {
            e.preventDefault(); if (!question.trim()) return;
            setChat([...chat, { q: question, a: askAquaSentry(question) }]); setQuestion('');
          }}>
            <input value={question} onChange={(e) => setQuestion(e.target.value)}
              placeholder='Try "which pipe will burst?" or "how does leak detection work?"'
              className="flex-1 rounded-lg border border-slate-700 bg-[#0b1116] px-3 py-2.5 text-sm outline-none focus:border-sky-500" />
            <button className="rounded-lg bg-sky-500 px-4 text-sm font-semibold text-white hover:bg-sky-400">Ask</button>
          </form>
          <p className={sub}>Plus: <b className="text-slate-300">Daily AI Audit Report</b> in the sidebar — auto-generated analysis, findings and recommendations you can share.</p>
        </section>
      </div>
    </div>
  );
}

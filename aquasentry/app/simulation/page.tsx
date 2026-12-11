'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Legend,
} from 'recharts';
import { DMAS, PIPES, type Pipe } from '@/lib/hyderabad';

const DMA_PIPES = PIPES.filter((p) => p.from.startsWith('Z-') && p.to.startsWith('Z-'));
const zoneName = (id: string) => DMAS.find((z) => z.id === id)?.name ?? id;

// Shortest alternate route between the leaking pipe's two DMAs, avoiding it.
function alternateRoute(pipe: Pipe): Pipe[] {
  const adj = new Map<string, { to: string; pipe: Pipe }[]>();
  DMA_PIPES.filter((p) => p.id !== pipe.id).forEach((p) => {
    if (!adj.has(p.from)) adj.set(p.from, []);
    if (!adj.has(p.to)) adj.set(p.to, []);
    adj.get(p.from)!.push({ to: p.to, pipe: p });
    adj.get(p.to)!.push({ to: p.from, pipe: p });
  });
  const prev = new Map<string, { node: string; pipe: Pipe }>();
  const seen = new Set([pipe.from]);
  const queue = [pipe.from];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === pipe.to) break;
    for (const e of adj.get(cur) ?? []) {
      if (!seen.has(e.to)) { seen.add(e.to); prev.set(e.to, { node: cur, pipe: e.pipe }); queue.push(e.to); }
    }
  }
  if (!prev.has(pipe.to)) return [];
  const path: Pipe[] = [];
  let cur = pipe.to;
  while (cur !== pipe.from) { const step = prev.get(cur)!; path.unshift(step.pipe); cur = step.node; }
  return path;
}

type Sim = ReturnType<typeof buildSim>;
function buildSim(pipe: Pipe, leakLpm: number, prvOn: boolean) {
  const leakStart = 10;
  const rel = leakLpm / 60 / pipe.flowLps;                 // leak vs pipe flow
  const detectDelay = Math.max(4, Math.min(55, Math.round(26 / Math.max(rel, 0.05) ** 0.55 / 2.2)));
  const detectAt = leakStart + detectDelay;
  const isolateAt = detectAt + 12;                          // valve crew / auto-valve
  const rerouteAt = isolateAt + 10;
  const prvFactor = prvOn ? (0.78) ** 1.15 : 1;             // FAVAD: Q ∝ P^1.15
  const effLeak = leakLpm * prvFactor;
  const route = alternateRoute(pipe);
  const restoredPct = route.length ? Math.max(72, 96 - route.length * 5) : 0;

  const series = Array.from({ length: 37 }, (_, i) => {
    const t = i * 5;
    const leaking = t >= leakStart && t < isolateAt;
    const ramp = leaking ? Math.min(1, (t - leakStart) / 8) : 0;
    const pressureDrop = pipe.pressureBar * Math.min(0.45, rel * 0.85) * ramp;
    let pressure = pipe.pressureBar - pressureDrop;
    if (t >= isolateAt && t < rerouteAt) pressure = pipe.pressureBar * 0.82;
    if (t >= rerouteAt) pressure = pipe.pressureBar * (restoredPct / 100) * 1.02;
    const residual = leaking ? rel * 100 * ramp : t >= isolateAt ? 1.5 : 0.6;
    const anomaly = t < leakStart ? 8 : Math.min(97, 12 + 88 / (1 + Math.exp(-(t - detectAt) / 4)));
    const lostKL = t <= leakStart ? 0
      : (effLeak * Math.max(0, Math.min(t, isolateAt) - leakStart)) / 1000;
    return {
      t, pressure: +pressure.toFixed(2), residual: +residual.toFixed(1),
      anomaly: +anomaly.toFixed(0), lostKL: +lostKL.toFixed(1),
    };
  });
  const lostWithKL = (effLeak * (isolateAt - leakStart)) / 1000;
  const lostWithoutKL = (leakLpm * 24 * 60) / 1000;         // complaint-led: ~24 h to find & stop
  return { leakStart, detectAt, isolateAt, rerouteAt, route, restoredPct, series,
           lostWithKL, lostWithoutKL, savedKL: lostWithoutKL - lostWithKL, effLeak };
}

const PRESETS = [
  { label: 'Old City main burst', pipeId: 'P-103', leak: 1600, text: 'burst in Old City near Charminar' },
  { label: 'Slow leak, HITEC City', pipeId: 'P-101', leak: 220, text: 'slow leak in HITEC City' },
  { label: 'Malakpet–LB Nagar rupture', pipeId: 'P-104', leak: 1100, text: 'major leak at Malakpet' },
  { label: 'Secunderabad feeder leak', pipeId: 'P-105', leak: 650, text: 'leak in Secunderabad' },
];

export default function SimulationPage() {
  const [pipeId, setPipeId] = useState('P-103');
  const [leakLpm, setLeakLpm] = useState(900);
  const [prvOn, setPrvOn] = useState(false);
  const [minute, setMinute] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [command, setCommand] = useState('');
  const [notice, setNotice] = useState('');
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const pipe = DMA_PIPES.find((p) => p.id === pipeId) ?? DMA_PIPES[0];
  const sim: Sim = useMemo(() => buildSim(pipe, leakLpm, prvOn), [pipe, leakLpm, prvOn]);

  useEffect(() => {
    if (!playing) return;
    timer.current = setInterval(() => setMinute((m) => {
      if (m >= 180) { setPlaying(false); return 180; }
      return m + 2;
    }), 120);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [playing]);

  const stage =
    minute < sim.leakStart ? 'Normal operation'
    : minute < sim.detectAt ? 'Leak running — sensors see pressure sag + flow residual rising'
    : minute < sim.isolateAt ? 'AI ALERT — leak localised, isolation valves closing'
    : minute < sim.rerouteAt ? 'Segment isolated — rerouting supply around the break'
    : 'Supply restored via alternate route — crew dispatched to excavate';

  const events = [
    { t: 0, label: `Baseline: ${pipe.id} carrying ${pipe.flowLps} L/s at ${pipe.pressureBar} bar` },
    { t: sim.leakStart, label: `Leak starts on ${pipe.name} (${Math.round(sim.effLeak)} L/min${prvOn ? ', reduced by PRV pressure modulation via FAVAD' : ''})` },
    { t: sim.detectAt, label: `AI detection: night-flow + pressure-residual anomaly crosses threshold — localised to ${pipe.id} between ${zoneName(pipe.from)} and ${zoneName(pipe.to)}` },
    { t: sim.isolateAt, label: `Isolation valves closed at both ends of ${pipe.id}; leak stopped` },
    { t: sim.rerouteAt, label: `Rerouted via ${sim.route.map((p) => p.id).join(' → ') || 'no alternate route'} — ${sim.restoredPct}% of normal supply restored` },
    { t: 180, label: `Outcome: ${sim.lostWithKL.toFixed(0)} KL lost with AquaSentry vs ${sim.lostWithoutKL.toFixed(0)} KL complaint-led (24 h) — ${sim.savedKL.toFixed(0)} KL saved` },
  ];

  function runCommand() {
    const q = command.toLowerCase();
    const num = q.match(/(\d{3,4})\s*(l\/min|lpm|litres?)/);
    let leak = num ? parseInt(num[1]) : q.includes('burst') || q.includes('rupture') ? 1600
      : q.includes('major') || q.includes('big') ? 1100
      : q.includes('slow') || q.includes('small') ? 220 : 650;
    const areaPipe: [string, string][] = [
      ['charminar', 'P-103'], ['old city', 'P-103'], ['malakpet', 'P-104'], ['yakutpura', 'P-103'],
      ['hitec', 'P-101'], ['madhapur', 'P-101'], ['gachibowli', 'P-101'], ['kukatpally', 'P-102'],
      ['secunderabad', 'P-105'], ['uppal', 'P-105'], ['tarnaka', 'P-105'], ['lb nagar', 'P-104'],
      ['dilsukhnagar', 'P-104'],
    ];
    const hit = areaPipe.find(([k]) => q.includes(k));
    if (hit) setPipeId(hit[1]);
    setLeakLpm(Math.max(100, Math.min(3000, leak)));
    setMinute(0); setPlaying(true);
    setNotice(hit
      ? `Scenario set: ${leak} L/min leak on ${hit[1]}. Watch detection → isolation → rerouting.`
      : `No area recognised — running ${leak} L/min on ${pipeId}. Try "burst in Old City" or "slow leak in HITEC City 300 L/min".`);
  }

  // SVG network layout from real coordinates
  const xs = DMAS.map((z) => z.lng), ys = DMAS.map((z) => z.lat);
  const proj = (lat: number, lng: number): [number, number] => [
    40 + ((lng - Math.min(...xs)) / (Math.max(...xs) - Math.min(...xs))) * 520,
    300 - ((lat - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys))) * 260,
  ];
  const routeIds = new Set(sim.route.map((p) => p.id));
  const isolated = minute >= sim.isolateAt;
  const rerouted = minute >= sim.rerouteAt;

  return (
    <div className="min-h-screen bg-[#0b1116] p-6 text-slate-100 md:p-8">
      <div className="mb-6 border-b border-slate-800 pb-4">
        <h1 className="text-2xl font-bold tracking-tight">Leak response simulation</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          Type a scenario or pick one. A leak is injected into a real Hyderabad corridor main; pressure and
          flow residual react, the detector fires, valves isolate the segment, and supply reroutes through
          the alternate path the network graph actually allows. Assumptions are stated, not hidden.
        </p>
      </div>

      <div className="mb-5 flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0f1a22] p-4 md:flex-row">
        <input
          value={command} onChange={(e) => setCommand(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && runCommand()}
          placeholder='Try: "burst in Old City" · "slow leak in HITEC City 300 L/min" · "major leak at Malakpet"'
          className="flex-1 rounded-lg border border-slate-700 bg-[#0b1116] px-4 py-3 text-sm outline-none focus:border-sky-500"
        />
        <button onClick={runCommand} className="rounded-lg bg-sky-500 px-5 py-3 text-sm font-semibold text-white hover:bg-sky-400">
          Inject leak
        </button>
      </div>
      {notice && <p className="mb-4 text-sm text-sky-300">{notice}</p>}

      <div className="mb-5 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.label} onClick={() => { setPipeId(p.pipeId); setLeakLpm(p.leak); setMinute(0); setPlaying(true); setNotice(''); }}
            className="rounded-full border border-slate-700 px-3 py-1.5 text-xs font-medium hover:border-sky-500">
            {p.label} · {p.leak} L/min
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-400">Pipe segment</label>
            <select value={pipeId} onChange={(e) => { setPipeId(e.target.value); setMinute(0); }}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-[#0b1116] px-3 py-2.5 text-sm">
              {DMA_PIPES.map((p) => (
                <option key={p.id} value={p.id}>{p.id} · {p.name} (Ø{p.diameter}mm, {p.age} yrs)</option>
              ))}
            </select>

            <label className="mt-5 block text-xs font-semibold uppercase tracking-widest text-slate-400">
              Leak size — {leakLpm} L/min ({(leakLpm / 60).toFixed(1)} L/s)
            </label>
            <input type="range" min={100} max={3000} step={50} value={leakLpm}
              onChange={(e) => setLeakLpm(parseInt(e.target.value))} className="mt-2 w-full accent-sky-500" />
            <div className="flex justify-between text-[11px] text-slate-500"><span>100 slow seep</span><span>3,000 burst</span></div>

            <label className="mt-5 flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" checked={prvOn} onChange={(e) => setPrvOn(e.target.checked)} className="mt-0.5 accent-sky-500" />
              <span>PRV night pressure modulation
                <span className="block text-xs text-slate-500">−22% pressure → leak flow falls by FAVAD Q∝P^1.15 (≈ −25%)</span>
              </span>
            </label>

            <div className="mt-6 flex gap-2">
              <button onClick={() => { if (minute >= 180) setMinute(0); setPlaying(!playing); }}
                className="flex-1 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-400">
                {playing ? 'Pause' : minute > 0 && minute < 180 ? 'Resume' : 'Run simulation'}
              </button>
              <button onClick={() => { setMinute(0); setPlaying(false); }}
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm hover:border-slate-500">Reset</button>
            </div>
            <input type="range" min={0} max={180} step={2} value={minute}
              onChange={(e) => setMinute(parseInt(e.target.value))} className="mt-4 w-full accent-amber-400" />
            <div className="text-center font-mono text-sm text-amber-300">T+{minute} min</div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">Status</div>
            <p className={`mt-2 text-sm font-semibold ${minute >= sim.detectAt && minute < sim.rerouteAt ? 'text-red-400' : 'text-slate-100'}`}>{stage}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-sky-400">{sim.detectAt - sim.leakStart} min</div><div className="text-[11px] text-slate-500">detection delay</div></div>
              <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-emerald-400">{sim.restoredPct}%</div><div className="text-[11px] text-slate-500">supply restored</div></div>
              <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-red-400">{sim.lostWithKL.toFixed(0)} KL</div><div className="text-[11px] text-slate-500">lost with AquaSentry</div></div>
              <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-slate-200">{sim.savedKL.toFixed(0)} KL</div><div className="text-[11px] text-slate-500">saved vs 24 h complaint-led</div></div>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              Alternate route: {sim.route.length ? sim.route.map((p) => `${p.id} ${p.name}`).join(' → ') : 'none — this segment is a single point of failure'}.
              Bigger leaks are detected faster (larger residual); slow seeps are the hard case — that is
              exactly what minimum-night-flow analysis is for.
            </p>
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-4">
            <div className="mb-2 flex flex-wrap gap-4 text-[11px] text-slate-400">
              <span><span className="mr-1 inline-block h-1 w-5 rounded bg-sky-500 align-middle" />normal main</span>
              <span><span className="mr-1 inline-block h-1 w-5 rounded bg-red-500 align-middle" />leaking / isolated</span>
              <span><span className="mr-1 inline-block h-1 w-5 rounded bg-emerald-400 align-middle" />reroute path</span>
              <span>✕ isolation valve closed</span>
            </div>
            <svg viewBox="0 0 600 340" className="w-full">
              {DMA_PIPES.map((p) => {
                const a = DMAS.find((z) => z.id === p.from)!; const b = DMAS.find((z) => z.id === p.to)!;
                const [x1, y1] = proj(a.lat, a.lng); const [x2, y2] = proj(b.lat, b.lng);
                const isLeak = p.id === pipe.id;
                const isRoute = rerouted && routeIds.has(p.id);
                return (
                  <g key={p.id}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2}
                      stroke={isLeak ? '#ef4444' : isRoute ? '#34d399' : '#1e4a63'}
                      strokeWidth={isLeak || isRoute ? 4 : 2.5}
                      strokeDasharray={isLeak && isolated ? '6 5' : isRoute ? '8 5' : undefined}
                      strokeLinecap="round" opacity={isLeak || isRoute ? 1 : 0.8}>
                      {isRoute && <animate attributeName="stroke-dashoffset" from="26" to="0" dur="0.9s" repeatCount="indefinite" />}
                    </line>
                    {isLeak && minute >= sim.leakStart && !isolated && (
                      <circle cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r="7" fill="#ef4444" opacity="0.9">
                        <animate attributeName="r" values="5;11;5" dur="1.2s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.95;0.35;0.95" dur="1.2s" repeatCount="indefinite" />
                      </circle>
                    )}
                    {isLeak && isolated && [0.12, 0.88].map((f) => (
                      <text key={f} x={x1 + (x2 - x1) * f} y={y1 + (y2 - y1) * f + 4}
                        fill="#fbbf24" fontSize="13" fontWeight="bold" textAnchor="middle">✕</text>
                    ))}
                  </g>
                );
              })}
              {DMAS.map((z) => {
                const [x, y] = proj(z.lat, z.lng);
                const affected = z.id === pipe.from || z.id === pipe.to;
                return (
                  <g key={z.id}>
                    <circle cx={x} cy={y} r={affected ? 7 : 5} fill={affected ? '#f59e0b' : '#38bdf8'} stroke="#0b1116" strokeWidth="2" />
                    <text x={x} y={y - 11} fill="#e2e8f0" fontSize="10" fontWeight="600" textAnchor="middle">
                      {z.name.split('–')[0]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <div className="mb-3 text-sm font-semibold">Pressure, flow residual and anomaly score</div>
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={sim.series.filter((s) => s.t <= Math.max(minute, 10))} margin={{ top: 5, right: 10, bottom: 0, left: -8 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="t" tick={{ fill: '#94a3b8', fontSize: 11 }} label={{ value: 'minutes', position: 'insideBottomRight', fill: '#64748b', fontSize: 11 }} />
                <YAxis yAxisId="p" domain={[0, 'auto']} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis yAxisId="a" orientation="right" domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#0f1a22', border: '1px solid #334155', borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine x={sim.leakStart} yAxisId="p" stroke="#f59e0b" label={{ value: 'leak', fill: '#f59e0b', fontSize: 10 }} />
                <ReferenceLine x={sim.detectAt} yAxisId="p" stroke="#ef4444" label={{ value: 'detected', fill: '#ef4444', fontSize: 10 }} />
                <ReferenceLine x={sim.isolateAt} yAxisId="p" stroke="#fbbf24" label={{ value: 'isolated', fill: '#fbbf24', fontSize: 10 }} />
                <ReferenceLine x={sim.rerouteAt} yAxisId="p" stroke="#34d399" label={{ value: 'rerouted', fill: '#34d399', fontSize: 10 }} />
                <Area yAxisId="a" dataKey="anomaly" name="Anomaly score" stroke="#f87171" fill="#f87171" fillOpacity={0.18} />
                <Line yAxisId="p" dataKey="pressure" name="Pressure (bar)" stroke="#38bdf8" strokeWidth={2.5} dot={false} />
                <Line yAxisId="a" dataKey="residual" name="Flow residual %" stroke="#fbbf24" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <div className="mb-3 text-sm font-semibold">Event log</div>
            <ol className="space-y-2.5">
              {events.map((e) => (
                <li key={e.t + e.label} className={`flex gap-3 text-sm ${minute >= e.t ? 'text-slate-100' : 'text-slate-600'}`}>
                  <span className="w-16 shrink-0 font-mono text-xs text-sky-400">T+{e.t}m</span>
                  <span>{e.label}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

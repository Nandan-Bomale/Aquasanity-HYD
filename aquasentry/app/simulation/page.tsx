'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Legend,
} from 'recharts';
import { DMAS, PIPES, type Pipe } from '@/lib/hyderabad';
import { burstRisk } from '@/lib/ai';

const DMA_PIPES = PIPES.filter((p) => p.from.startsWith('Z-') && p.to.startsWith('Z-'));
const zoneName = (id: string) => DMAS.find((z) => z.id === id)?.name ?? id;
const TOTAL = 200;

// Shortest alternate route between the leaking pipe's two DMAs, avoiding it.
// This is the graph search the AI runs live when a segment is isolated.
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
  const pressureRiseAt = 8;              // pump surge / demand drop: pressure climbs
  const warnAt = 15;                     // burst-risk AI flags the segment
  const burstAt = 20;                    // pipe bursts
  const rel = leakLpm / 60 / pipe.flowLps;
  const detectDelay = Math.max(4, Math.min(50, Math.round(26 / Math.max(rel, 0.05) ** 0.55 / 2.2)));
  const detectAt = burstAt + detectDelay;
  const alertAt = detectAt;              // alert to control room + DMA residents
  const dispatchAt = detectAt + 3;       // field force dispatched
  const isolateAt = detectAt + 14;       // valves closed, segment isolated
  const rerouteCalcAt = isolateAt;       // AI calculates alternate route (graph search)
  const rerouteAt = isolateAt + 12;      // reroute valves open, supply restored
  const crewArriveAt = dispatchAt + 24;
  const repairAt = 175;
  const prvFactor = prvOn ? 0.78 ** 1.15 : 1;
  const effLeak = leakLpm * prvFactor;
  const route = alternateRoute(pipe);
  const restoredPct = route.length ? Math.max(72, 96 - route.length * 5) : 0;
  const risk = burstRisk(pipe);

  const series = Array.from({ length: 41 }, (_, i) => {
    const t = i * 5;
    // Pressure: normal → rising (surge) → crash at burst → partial → restored
    let pressure = pipe.pressureBar;
    if (t >= pressureRiseAt && t < burstAt)
      pressure = pipe.pressureBar * (1 + 0.34 * ((t - pressureRiseAt) / (burstAt - pressureRiseAt)));
    else if (t >= burstAt && t < isolateAt)
      pressure = pipe.pressureBar * (1 - Math.min(0.5, rel * 0.9) * Math.min(1, (t - burstAt) / 6));
    else if (t >= isolateAt && t < rerouteAt) pressure = pipe.pressureBar * 0.62;
    else if (t >= rerouteAt && t < repairAt) pressure = pipe.pressureBar * (restoredPct / 100);
    else if (t >= repairAt) pressure = pipe.pressureBar;
    // Supply % in the affected (downstream) DMA
    let supply = 100;
    if (t >= burstAt && t < isolateAt) supply = 100 - Math.min(38, rel * 55) * Math.min(1, (t - burstAt) / 8);
    else if (t >= isolateAt && t < rerouteAt) supply = 42;                    // deliberately reduced while isolated
    else if (t >= rerouteAt && t < repairAt) supply = restoredPct;
    else if (t >= repairAt) supply = 100;
    const residual = t >= burstAt && t < isolateAt ? rel * 100 * Math.min(1, (t - burstAt) / 8)
      : t >= isolateAt ? 1.5 : 0.6;
    const anomaly = t < warnAt ? 8 + (t >= pressureRiseAt ? 14 : 0)
      : Math.min(97, 20 + 78 / (1 + Math.exp(-(t - detectAt) / 4)));
    return { t, pressure: +pressure.toFixed(2), residual: +residual.toFixed(1),
             anomaly: +anomaly.toFixed(0), supply: Math.round(supply) };
  });
  const lostWithKL = (effLeak * (isolateAt - burstAt)) / 1000;
  const lostWithoutKL = (leakLpm * 24 * 60) / 1000;
  return { pressureRiseAt, warnAt, burstAt, detectAt, alertAt, dispatchAt, isolateAt,
           rerouteCalcAt, rerouteAt, crewArriveAt, repairAt, route, restoredPct,
           series, lostWithKL, lostWithoutKL, savedKL: lostWithoutKL - lostWithKL,
           effLeak, risk };
}

const PRESETS = [
  { label: 'Old City main burst', pipeId: 'P-103', leak: 1600, text: 'burst in Old City near Charminar' },
  { label: 'Slow leak, HITEC City', pipeId: 'P-101', leak: 220, text: 'slow leak in HITEC City' },
  { label: 'Malakpet–LB Nagar rupture', pipeId: 'P-104', leak: 1100, text: 'major leak at Malakpet' },
  { label: 'Secunderabad feeder leak', pipeId: 'P-105', leak: 650, text: 'leak in Secunderabad' },
];

// Web-Mercator projection onto the pre-cached z12 Hyderabad tiles (offline map)
const Z = 12, WORLD = 256 * 2 ** Z;
const merc = (lat: number, lng: number): [number, number] => {
  const x = ((lng + 180) / 360) * WORLD;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD;
  return [x, y];
};
const [OX, OY] = merc(17.515, 78.30);           // view origin (top-left)
const SCALE = 0.62;
const proj = (lat: number, lng: number): [number, number] => {
  const [x, y] = merc(lat, lng);
  return [(x - OX) * SCALE, (y - OY) * SCALE];
};
const TILE_X = [2938, 2939, 2940, 2941, 2942];
const TILE_Y = [1844, 1845, 1846, 1847, 1848, 1849];

export default function SimulationPage() {
  const [pipeId, setPipeId] = useState('P-103');
  const [leakLpm, setLeakLpm] = useState(1600);
  const [prvOn, setPrvOn] = useState(false);
  const [minute, setMinute] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [command, setCommand] = useState('');
  const [notice, setNotice] = useState('');
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const pipe = DMA_PIPES.find((p) => p.id === pipeId) ?? DMA_PIPES[0];
  const sim: Sim = useMemo(() => buildSim(pipe, leakLpm, prvOn), [pipe, leakLpm, prvOn]);
  const affected = DMAS.find((z) => z.id === pipe.to)!;
  const now = sim.series.reduce((acc, s) => (s.t <= minute ? s : acc), sim.series[0]);

  // Slow, realistic playback: 1 simulated minute every 240 ms at 1×
  useEffect(() => {
    if (!playing) return;
    timer.current = setInterval(() => setMinute((m) => {
      if (m >= TOTAL) { setPlaying(false); return TOTAL; }
      return m + 1;
    }), 240 / speed);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [playing, speed]);

  const steps = [
    { at: 0, icon: '🟢', title: 'Normal monitoring', caption: `${pipe.id} (${pipe.name}) is carrying ${pipe.flowLps} L/s at ${pipe.pressureBar} bar. Sensors stream pressure, flow and night-flow to AquaSentry every minute.` },
    { at: sim.pressureRiseAt, icon: '📈', title: 'Pressure rising', caption: `A pump surge pushes pressure up ${Math.round(34)}% above normal. Old, brittle pipes feel this first — watch the pressure gauge climb.` },
    { at: sim.warnAt, icon: '⚠️', title: 'Burst-risk AI warns', caption: `Burst-risk AI scores ${pipe.id} at ${sim.risk.pct}% (${sim.risk.band}) — ${sim.risk.drivers.join(', ') || 'age + pressure'}. Control room is warned before anything breaks.` },
    { at: sim.burstAt, icon: '💥', title: 'Pipe bursts', caption: `The main bursts on ${pipe.road}. ${Math.round(sim.effLeak).toLocaleString('en-IN')} litres per minute escape. Pressure crashes and flow residual spikes — the classic leak signature.` },
    { at: sim.detectAt, icon: '🤖', title: 'AI detects & localises', caption: `Anomaly score crosses threshold in ${sim.detectAt - sim.burstAt} minutes. Night-flow + pressure-drop + residual pattern localises the leak to ${pipe.id}, between ${zoneName(pipe.from)} and ${zoneName(pipe.to)}. Alert sent to control room and ${affected.name} residents.` },
    { at: sim.dispatchAt, icon: '🚨', title: 'Field force dispatched', caption: `Nearest crew dispatched with the exact segment, valve list and excavation point. ETA ${sim.crewArriveAt - sim.dispatchAt} minutes. Supply to ${affected.name} is deliberately reduced to protect the network.` },
    { at: sim.isolateAt, icon: '🔒', title: 'Segment isolated', caption: `Isolation valves close at both ends of ${pipe.id}. The leak stops. ${affected.name} is temporarily at ${now.supply}% supply while the AI calculates the best alternate route.` },
    { at: sim.rerouteAt, icon: '🔀', title: 'Supply rerouted', caption: `Graph search found ${sim.route.map((p) => p.id).join(' → ') || 'no alternate route'}. Reroute valves open — ${affected.name} back to ${sim.restoredPct}% supply through neighbouring DMAs.` },
    { at: sim.repairAt, icon: '✅', title: 'Repaired & restored', caption: `Crew repairs the segment, pressure tests pass, normal routing resumes. Total lost: ${sim.lostWithKL.toFixed(0)} KL with AquaSentry vs ${sim.lostWithoutKL.toFixed(0)} KL complaint-led — ${sim.savedKL.toFixed(0)} KL saved.` },
  ];
  const stepIdx = steps.reduce((acc, s, i) => (minute >= s.at ? i : acc), 0);
  const step = steps[stepIdx];

  const events = [
    { t: 0, label: `Baseline: ${pipe.id} at ${pipe.flowLps} L/s, ${pipe.pressureBar} bar` },
    { t: sim.pressureRiseAt, label: 'Pressure surge begins (+34%)' },
    { t: sim.warnAt, label: `Burst-risk AI warning: ${sim.risk.pct}% risk on ${pipe.id}` },
    { t: sim.burstAt, label: `💥 Burst on ${pipe.road} — ${Math.round(sim.effLeak)} L/min escaping` },
    { t: sim.detectAt, label: `🤖 AI detection + localisation to ${pipe.id}; alert sent` },
    { t: sim.dispatchAt, label: `🚨 Field force dispatched (ETA ${sim.crewArriveAt - sim.dispatchAt} min); ${affected.name} supply reduced` },
    { t: sim.isolateAt, label: '🔒 Isolation valves closed — leak stopped, AI calculating reroute' },
    { t: sim.rerouteAt, label: `🔀 Rerouted via ${sim.route.map((p) => p.id).join(' → ')} — ${sim.restoredPct}% supply restored` },
    { t: sim.crewArriveAt, label: '👷 Crew on site — excavation and repair begins' },
    { t: sim.repairAt, label: `✅ Repaired. ${sim.savedKL.toFixed(0)} KL saved vs 24 h complaint-led response` },
  ];

  function runCommand() {
    const q = command.toLowerCase();
    const num = q.match(/(\d{3,4})\s*(l\/min|lpm|litres?)/);
    const leak = num ? parseInt(num[1]) : q.includes('burst') || q.includes('rupture') ? 1600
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
      ? `Scenario set: pressure surge → burst (${leak} L/min) on ${hit[1]}. Watch it slowly — captions explain every step.`
      : `No area recognised — running ${leak} L/min on ${pipeId}. Try "burst in Old City".`);
  }

  const routeIds = new Set(sim.route.map((p) => p.id));
  const isolated = minute >= sim.isolateAt;
  const rerouted = minute >= sim.rerouteAt;
  const bursting = minute >= sim.burstAt && !isolated;
  const leakPt = proj(...(pipe.waypoints[Math.floor(pipe.waypoints.length / 2)] as [number, number]));
  const depot = DMAS.find((z) => z.id === 'Z-005')!;
  const depotPt = proj(depot.lat, depot.lng);
  const crewFrac = minute < sim.dispatchAt ? 0
    : Math.min(1, (minute - sim.dispatchAt) / (sim.crewArriveAt - sim.dispatchAt));
  const crewPt: [number, number] = [
    depotPt[0] + (leakPt[0] - depotPt[0]) * crewFrac,
    depotPt[1] + (leakPt[1] - depotPt[1]) * crewFrac,
  ];

  return (
    <div className="min-h-screen bg-[#0b1116] p-6 text-slate-100 md:p-8">
      <div className="mb-6 border-b border-slate-800 pb-4">
        <h1 className="text-2xl font-bold tracking-tight">Leak response simulation — live story</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          Pressure rises, the burst-risk AI warns, the pipe bursts, the detector localises it,
          alerts fire, field force rolls, valves isolate, supply is reduced in the leaked area,
          and the AI reroutes water around the break — slowly, with captions, on the real Hyderabad map.
        </p>
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0f1a22] p-4 md:flex-row">
        <input value={command} onChange={(e) => setCommand(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && runCommand()}
          placeholder='Try: "burst in Old City" · "slow leak in HITEC City 300 L/min" · "major leak at Malakpet"'
          className="flex-1 rounded-lg border border-slate-700 bg-[#0b1116] px-4 py-3 text-sm outline-none focus:border-sky-500" />
        <button onClick={runCommand} className="rounded-lg bg-sky-500 px-5 py-3 text-sm font-semibold text-white hover:bg-sky-400">
          Inject scenario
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

      {/* Step progress */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {steps.map((s, i) => (
          <button key={s.title} onClick={() => { setMinute(s.at); }}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              i === stepIdx ? 'bg-sky-500 text-white'
              : i < stepIdx ? 'bg-emerald-500/20 text-emerald-300'
              : 'bg-slate-800 text-slate-500'}`}>
            {s.icon} {s.title}
          </button>
        ))}
      </div>

      {minute >= sim.detectAt && minute < sim.rerouteAt && (
        <div className="mb-4 animate-pulse rounded-xl border border-red-500/60 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-200">
          🚨 ALERT — Leak localised on {pipe.id} ({pipe.road}). {affected.name} supply reduced to {now.supply}%.
          Field force dispatched{minute >= sim.crewArriveAt ? ' — crew on site' : ` — ETA T+${sim.crewArriveAt}m`}.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[330px_1fr]">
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
              Burst size — {leakLpm} L/min ({(leakLpm / 60).toFixed(1)} L/s)
            </label>
            <input type="range" min={100} max={3000} step={50} value={leakLpm}
              onChange={(e) => setLeakLpm(parseInt(e.target.value))} className="mt-2 w-full accent-sky-500" />
            <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" checked={prvOn} onChange={(e) => setPrvOn(e.target.checked)} className="mt-0.5 accent-sky-500" />
              <span>PRV pressure modulation
                <span className="block text-xs text-slate-500">−22% pressure → leak flow −25% (FAVAD Q∝P^1.15)</span>
              </span>
            </label>
            <div className="mt-5 flex gap-2">
              <button onClick={() => { if (minute >= TOTAL) setMinute(0); setPlaying(!playing); }}
                className="flex-1 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-400">
                {playing ? '⏸ Pause' : minute > 0 && minute < TOTAL ? '▶ Resume' : '▶ Run simulation'}
              </button>
              <button onClick={() => { setMinute(0); setPlaying(false); }}
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm hover:border-slate-500">Reset</button>
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
              <span>Speed</span>
              {[1, 2, 4].map((s) => (
                <button key={s} onClick={() => setSpeed(s)}
                  className={`rounded-full px-2.5 py-1 font-semibold ${speed === s ? 'bg-sky-500 text-white' : 'bg-slate-800 text-slate-400'}`}>
                  {s}×
                </button>
              ))}
              <span className="ml-auto font-mono text-amber-300">T+{minute} min</span>
            </div>
            <input type="range" min={0} max={TOTAL} step={1} value={minute}
              onChange={(e) => setMinute(parseInt(e.target.value))} className="mt-3 w-full accent-amber-400" />
          </div>

          {/* Live gauges */}
          <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">Live gauges</div>
            <div className="mt-3 space-y-3 text-xs">
              <div>
                <div className="flex justify-between"><span>Pressure in {pipe.id}</span><b className={now.pressure > pipe.pressureBar * 1.15 ? 'text-red-400' : 'text-sky-300'}>{now.pressure} bar</b></div>
                <div className="mt-1 h-2 overflow-hidden rounded bg-slate-800">
                  <div className={`h-full transition-all duration-300 ${now.pressure > pipe.pressureBar * 1.15 ? 'bg-red-500' : 'bg-sky-500'}`}
                    style={{ width: `${Math.min(100, (now.pressure / (pipe.pressureBar * 1.5)) * 100)}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between"><span>AI anomaly score</span><b className={now.anomaly > 70 ? 'text-red-400' : 'text-amber-300'}>{now.anomaly}/100</b></div>
                <div className="mt-1 h-2 overflow-hidden rounded bg-slate-800">
                  <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${now.anomaly}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between"><span>Supply to {affected.name}</span><b className={now.supply < 60 ? 'text-red-400' : now.supply < 95 ? 'text-amber-300' : 'text-emerald-300'}>{now.supply}%</b></div>
                <div className="mt-1 h-2 overflow-hidden rounded bg-slate-800">
                  <div className={`h-full transition-all duration-300 ${now.supply < 60 ? 'bg-red-500' : now.supply < 95 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                    style={{ width: `${now.supply}%` }} />
                </div>
              </div>
              <div className="flex justify-between"><span>Burst-risk AI score</span><b>{sim.risk.pct}% {sim.risk.band}</b></div>
              <div className="flex justify-between"><span>Detection delay</span><b>{sim.detectAt - sim.burstAt} min</b></div>
              <div className="flex justify-between"><span>Water lost (AquaSentry)</span><b className="text-red-300">{sim.lostWithKL.toFixed(0)} KL</b></div>
              <div className="flex justify-between"><span>Saved vs complaint-led</span><b className="text-emerald-300">{sim.savedKL.toFixed(0)} KL</b></div>
            </div>
          </div>
        </div>

        <div className="space-y-5">
          {/* Real-map network */}
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0f1a22]">
            <div className="flex flex-wrap gap-4 px-4 pt-3 text-[11px] text-slate-400">
              <span><span className="mr-1 inline-block h-1 w-5 rounded bg-sky-600 align-middle" />main</span>
              <span><span className="mr-1 inline-block h-1 w-5 rounded bg-red-500 align-middle" />burst / isolated</span>
              <span><span className="mr-1 inline-block h-1 w-5 rounded bg-emerald-500 align-middle" />AI reroute path</span>
              <span>🚨 field force</span><span>✕ valve closed</span>
              <span className="ml-auto">Real Hyderabad streets · offline tiles</span>
            </div>
            <svg viewBox="0 0 700 520" className="w-full">
              {TILE_Y.map((ty) => TILE_X.map((tx) => (
                <image key={`${tx}-${ty}`} href={`/tiles/${Z}/${tx}/${ty}.png`}
                  x={(tx * 256 - OX) * SCALE} y={(ty * 256 - OY) * SCALE}
                  width={256 * SCALE} height={256 * SCALE} opacity="0.92" />
              )))}
              {DMA_PIPES.map((p) => {
                const pts = p.waypoints.map(([la, ln]) => proj(la, ln).join(',')).join(' ');
                const isLeak = p.id === pipe.id;
                const isRoute = rerouted && routeIds.has(p.id);
                const calculating = minute >= sim.isolateAt && minute < sim.rerouteAt && routeIds.has(p.id);
                return (
                  <g key={p.id}>
                    <polyline points={pts} fill="none" stroke="#ffffff" strokeWidth={isLeak || isRoute ? 7 : 5}
                      strokeLinejoin="round" strokeLinecap="round" opacity="0.85" />
                    <polyline points={pts} fill="none"
                      stroke={isLeak && minute >= sim.burstAt ? '#dc2626' : isRoute ? '#059669' : calculating ? '#f59e0b' : '#0284c7'}
                      strokeWidth={isLeak || isRoute ? 4 : 2.6}
                      strokeDasharray={isLeak && isolated ? '7 6' : isRoute || calculating ? '9 6' : undefined}
                      strokeLinejoin="round" strokeLinecap="round">
                      {(isRoute || calculating) && <animate attributeName="stroke-dashoffset" from="30" to="0" dur="0.8s" repeatCount="indefinite" />}
                    </polyline>
                  </g>
                );
              })}
              {bursting && (
                <g>
                  <circle cx={leakPt[0]} cy={leakPt[1]} r="10" fill="#dc2626" opacity="0.9">
                    <animate attributeName="r" values="7;16;7" dur="1.1s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.95;0.35;0.95" dur="1.1s" repeatCount="indefinite" />
                  </circle>
                  {[0, 60, 120, 180, 240, 300].map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    return <line key={deg} x1={leakPt[0]} y1={leakPt[1]}
                      x2={leakPt[0] + 26 * Math.cos(rad)} y2={leakPt[1] + 26 * Math.sin(rad)}
                      stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" opacity="0.85">
                      <animate attributeName="opacity" values="0.9;0.2;0.9" dur="0.7s" repeatCount="indefinite" />
                    </line>;
                  })}
                  <text x={leakPt[0] - 55} y={leakPt[1] - 26} textAnchor="middle" fontSize="13" fontWeight="800" fill="#b91c1c"
                    stroke="#ffffff" strokeWidth="3" paintOrder="stroke">💥 BURST {Math.round(sim.effLeak)} L/min</text>
                </g>
              )}
              {isolated && [0.08, 0.92].map((f) => {
                const wps = pipe.waypoints;
                const a = proj(...(wps[0] as [number, number]));
                const b = proj(...(wps[wps.length - 1] as [number, number]));
                return <text key={f} x={a[0] + (b[0] - a[0]) * f} y={a[1] + (b[1] - a[1]) * f + 5}
                  fill="#b45309" fontSize="16" fontWeight="900" textAnchor="middle"
                  stroke="#ffffff" strokeWidth="3" paintOrder="stroke">✕</text>;
              })}
              {minute >= sim.dispatchAt && (
                <g>
                  <line x1={depotPt[0]} y1={depotPt[1]} x2={leakPt[0]} y2={leakPt[1]}
                    stroke="#7c3aed" strokeWidth="2" strokeDasharray="4 5" opacity="0.8" />
                  <circle cx={crewPt[0]} cy={crewPt[1]} r="11" fill="#7c3aed" stroke="#ffffff" strokeWidth="2.5" />
                  <text x={crewPt[0]} y={crewPt[1] + 4} textAnchor="middle" fontSize="11">🚨</text>
                  <text x={crewPt[0]} y={crewPt[1] - 16} textAnchor="middle" fontSize="10" fontWeight="700" fill="#5b21b6"
                    stroke="#ffffff" strokeWidth="3" paintOrder="stroke">
                    {minute >= sim.crewArriveAt ? 'Crew on site' : 'Field force en route'}
                  </text>
                </g>
              )}
              {DMAS.map((z) => {
                const [x, y] = proj(z.lat, z.lng);
                const isAffected = z.id === affected.id;
                return (
                  <g key={z.id}>
                    <circle cx={x} cy={y} r={isAffected ? 8 : 5.5}
                      fill={isAffected && now.supply < 95 ? '#dc2626' : '#0369a1'}
                      stroke="#ffffff" strokeWidth="2.5" />
                    <text x={x} y={y - 12} fill="#0f172a" fontSize="11" fontWeight="700" textAnchor="middle"
                      stroke="#ffffff" strokeWidth="3.5" paintOrder="stroke">
                      {z.name.split('–')[0]}{isAffected ? ` · ${now.supply}%` : ''}
                    </text>
                  </g>
                );
              })}
            </svg>
            {/* Caption bar */}
            <div className="border-t border-slate-800 bg-[#0b1116] px-5 py-4">
              <div className="flex items-center gap-2 text-sm font-bold">
                <span className="text-lg">{step.icon}</span> Step {stepIdx + 1}/9 — {step.title}
                <span className="ml-auto font-mono text-xs text-amber-300">T+{minute} min</span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{step.caption}</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <div className="mb-3 text-sm font-semibold">Pressure, anomaly score and supply to {affected.name}</div>
            <ResponsiveContainer width="100%" height={250}>
              <ComposedChart data={sim.series.filter((s) => s.t <= Math.max(minute, 10))} margin={{ top: 5, right: 10, bottom: 0, left: -8 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="t" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis yAxisId="p" domain={[0, 'auto']} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis yAxisId="a" orientation="right" domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#0f1a22', border: '1px solid #334155', borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine x={sim.burstAt} yAxisId="p" stroke="#f59e0b" label={{ value: 'burst', fill: '#f59e0b', fontSize: 10 }} />
                <ReferenceLine x={sim.detectAt} yAxisId="p" stroke="#ef4444" label={{ value: 'detected', fill: '#ef4444', fontSize: 10 }} />
                <ReferenceLine x={sim.isolateAt} yAxisId="p" stroke="#fbbf24" label={{ value: 'isolated', fill: '#fbbf24', fontSize: 10 }} />
                <ReferenceLine x={sim.rerouteAt} yAxisId="p" stroke="#34d399" label={{ value: 'rerouted', fill: '#34d399', fontSize: 10 }} />
                <Area yAxisId="a" dataKey="anomaly" name="Anomaly score" stroke="#f87171" fill="#f87171" fillOpacity={0.16} />
                <Line yAxisId="a" dataKey="supply" name="Supply %" stroke="#34d399" strokeWidth={2.5} dot={false} />
                <Line yAxisId="p" dataKey="pressure" name="Pressure (bar)" stroke="#38bdf8" strokeWidth={2.5} dot={false} />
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

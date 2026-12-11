'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { CITY, DMAS, PILOT } from '@/lib/hyderabad';

const ZONES = DMAS.map((z) => ({
  id: z.id, name: z.name, lat: z.lat, lng: z.lng, households: z.households,
  vulnerability: z.vulnerability, avg_loss_pct: z.nrw, status: z.status,
  daily_supply_L: Math.round(z.supplyMLD * 1e6),
  daily_loss_L: Math.round(z.supplyMLD * 1e6 * z.nrw / 100),
}));

const ALERTS = [
  { id: 'ALT-001', zone: 'Old City–Charminar', type: 'LEAK_SIGNAL', severity: 'CRITICAL', message: 'Night flow 3.1x above baseline — possible main break on Trunk P-103', time: '12 min ago', loss: '640 L/min' },
  { id: 'ALT-002', zone: 'Malakpet–Yakutpura', type: 'PRESSURE_DROP', severity: 'HIGH', message: 'Pressure dropped 0.8 bar in 2 hours — investigate service zone P-104', time: '35 min ago', loss: '380 L/min' },
  { id: 'ALT-003', zone: 'Secunderabad', type: 'METER_FAULT', severity: 'HIGH', message: '15 smart meters reporting zero — billing gap 41,000 L today', time: '2 hr ago', loss: '—' },
  { id: 'ALT-004', zone: 'Kukatpally–KPHB', type: 'NRW_SPIKE', severity: 'MEDIUM', message: 'NRW exceeded 25% threshold for 3 consecutive diurnal cycles', time: '6 hr ago', loss: '150 L/min' },
];

function genSeries() {
  return Array.from({ length: 30 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 29 + i);
    const supply = CITY.supplyMLD + (Math.sin(i * 0.3) * 45);
    const billed = CITY.supplyMLD * 0.65 + (Math.cos(i * 0.3) * 35);
    const nrw = ((supply - billed) / supply) * 100;
    return {
      date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      supply: parseFloat(supply.toFixed(1)),
      billed: parseFloat(billed.toFixed(1)),
      nrw: parseFloat(nrw.toFixed(1)),
    };
  });
}

const SYSTEM_SERIES = genSeries();

const WATER_BALANCE = [
  { name: 'Billed authorised', value: 61.0, color: '#34d399' },
  { name: 'Unbilled authorised', value: 4.0, color: '#38bdf8' },
  { name: 'Real (physical) loss', value: 24.5, color: '#f87171' },
  { name: 'Apparent (meter/theft) loss', value: 10.5, color: '#fb923c' },
];

const ZONE_BAR = ZONES.map((z) => ({
  name: z.name.split(' ')[0],
  nrw: z.avg_loss_pct,
  color: z.status === 'CRITICAL' ? '#ff3366' : z.status === 'WARNING' ? '#ff6b35' : '#00ff88',
}));

export default function Dashboard() {
  const [mounted, setMounted] = useState<boolean>(false);
  const [liveNrw, setLiveNrw] = useState<number>(CITY.nrwPct);

  useEffect(() => {
    setMounted(true);
    const timer = setInterval(() => {
      setLiveNrw((prev) => parseFloat((prev + (Math.random() - 0.5) * 0.15).toFixed(1)));
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="p-6 md:p-8 min-h-screen bg-[#020b18] text-slate-100 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-cyan-500/15">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-white tracking-tight">Hyderabad Water Operations — HMWSSB Pilot</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              GRID SYNCHRONIZED
            </span>
          </div>
          <p className="text-xs text-blue-300/80 mt-1">
            HMWSSB Hyderabad · city supply 2,613 MLD · AquaSentry pilot: 8 DMAs, 114,600 connections (modelled pilot, city figures sourced)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-[#031629] border border-cyan-500/30 flex items-center gap-2">
            <span className="text-xs text-blue-300 font-medium">Live NRW Rate:</span>
            <span className="text-base font-black font-mono text-cyan-400">{liveNrw}%</span>
          </div>

          <Link
            href="/field-dispatch"
            className="px-4 py-2 rounded-xl font-bold text-xs bg-gradient-to-r from-cyan-400 to-blue-500 text-black hover:scale-105 transition-all shadow-lg shadow-cyan-500/20"
          >
            + Dispatch Ground Team
          </Link>
        </div>
      </div>

      {/* 8 Metric KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'City System Input', val: '2,613', unit: 'MLD', sub: 'HMWSSB withdrawal (575 MGD)', color: '#38bdf8' },
          { label: 'Revenue Water', val: '1,698', unit: 'MLD', sub: '65% of input reaches a billed tap', color: '#34d399' },
          { label: 'Non-Revenue Water', val: '910', unit: 'MLD/day', sub: '~35% lost: leaks + meter/theft', color: '#f87171' },
          { label: 'Recovery Opportunity', val: '520', unit: 'MLD', sub: 'NRW 35% → 15% ≈ supply for 39 lakh people', color: '#fb923c' },
          { label: 'Active Pipeline Leaks', val: '2 Mains', unit: '', sub: 'P-103 & P-104 Flagged', color: '#ff3366' },
          { label: 'Pilot DMA Input', val: String(PILOT.supplyMLD), unit: 'MLD', sub: `${PILOT.pipesKm} km mains · ${PILOT.nrwPct}% pilot NRW`, color: '#34d399' },
          { label: 'Mean Response Time', val: '18.4', unit: 'hrs', sub: 'Down from 42.0 hrs', color: '#ffd700' },
          { label: 'Meter Health Telemetry', val: '91.2%', unit: '', sub: 'Active Reading Feeds', color: '#38bdf8' },
        ].map((k) => (
          <div
            key={k.label}
            className="glass-card p-4 rounded-2xl border border-cyan-500/15 bg-[#031629]/80 backdrop-blur-md shadow-xl"
          >
            <div className="text-[11px] font-bold text-blue-400 uppercase tracking-wider">{k.label}</div>
            <div className="text-2xl md:text-3xl font-black mt-1" style={{ color: k.color }}>
              {k.val} <span className="text-xs font-normal text-blue-300">{k.unit}</span>
            </div>
            <div className="text-[10px] text-blue-300/70 mt-1">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-12 gap-6">
        {/* 30-Day Trend (8 cols) */}
        <div className="col-span-12 lg:col-span-8 glass-card p-5 rounded-2xl border border-cyan-500/15 bg-[#031629]/80 backdrop-blur-md">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white">System Water Balance — 30 Day Diurnal History</h3>
              <p className="text-xs text-blue-400">Total Supply vs Billed Authorised Consumption (MLD)</p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-cyan-400 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Supply (MLD)
              </span>
              <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Billed (MLD)
              </span>
            </div>
          </div>

          <div style={{ width: '100%', height: 260 }}>
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={SYSTEM_SERIES} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <defs>
                    <linearGradient id="supGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00d4ff" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#00d4ff" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="billGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00ff88" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#00ff88" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0, 212, 255, 0.08)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: '#8bb8d4', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#8bb8d4', fontSize: 10 }} unit=" MLD" domain={[60, 110]} />
                  <Tooltip contentStyle={{ background: '#031629', borderColor: 'rgba(0,212,255,0.2)', fontSize: 11 }} />
                  <Area type="monotone" dataKey="supply" stroke="#00d4ff" strokeWidth={2} fill="url(#supGrad)" />
                  <Area type="monotone" dataKey="billed" stroke="#00ff88" strokeWidth={2.5} fill="url(#billGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Water Balance Donut (4 cols) */}
        <div className="col-span-12 lg:col-span-4 glass-card p-5 rounded-2xl border border-cyan-500/15 bg-[#031629]/80 backdrop-blur-md flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white mb-1">Water Loss Breakdown</h3>
            <p className="text-xs text-blue-400 mb-2">Share of Hyderabad's 2,613 MLD system input (split modelled, total sourced)</p>

            <div style={{ width: '100%', height: 180 }}>
              {mounted && (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={WATER_BALANCE} cx="50%" cy="50%" innerRadius={48} outerRadius={75} dataKey="value" paddingAngle={3}>
                      {WATER_BALANCE.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: '#031629', borderColor: 'rgba(0,212,255,0.2)', fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="space-y-1.5 pt-2 text-xs">
            {WATER_BALANCE.map((item) => (
              <div key={item.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: item.color }} />
                  <span className="text-blue-200">{item.name}</span>
                </div>
                <span className="font-bold font-mono" style={{ color: item.color }}>{item.value}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* Zone Comparison Bar (7 cols) */}
        <div className="col-span-12 lg:col-span-7 glass-card p-5 rounded-2xl border border-cyan-500/15 bg-[#031629]/80 backdrop-blur-md">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white">NRW Loss Percentage by DMA</h3>
              <p className="text-xs text-blue-400">Comparing all 8 pilot DMAs — Old City & Malakpet carry the oldest mains</p>
            </div>
            <div className="flex gap-2 text-xs">
              <span className="text-rose-400 font-bold">&gt;25% Critical</span>
              <span className="text-blue-500">•</span>
              <span className="text-emerald-400 font-bold">&lt;15% Optimal</span>
            </div>
          </div>

          <div style={{ width: '100%', height: 220 }}>
            {mounted && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ZONE_BAR} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(0, 212, 255, 0.08)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#8bb8d4', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#8bb8d4', fontSize: 10 }} unit="%" domain={[0, 45]} />
                  <Tooltip contentStyle={{ background: '#031629', borderColor: 'rgba(0,212,255,0.2)', fontSize: 11 }} />
                  <Bar dataKey="nrw" radius={[6, 6, 0, 0]}>
                    {ZONE_BAR.map((entry, index) => (
                      <Cell key={`bar-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Active Alerts Feed (5 cols) */}
        <div className="col-span-12 lg:col-span-5 glass-card p-5 rounded-2xl border border-cyan-500/15 bg-[#031629]/80 backdrop-blur-md">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-white">Live AI Alarm Stream</h3>
              <p className="text-xs text-blue-400">Anomalies flagged by Isolation Forest</p>
            </div>
            <Link href="/anomalies" className="text-xs text-cyan-400 font-bold hover:underline">
              View All →
            </Link>
          </div>

          <div className="space-y-2.5">
            {ALERTS.map((alert) => (
              <div
                key={alert.id}
                className="p-3 rounded-xl bg-blue-950/40 border border-blue-900/50 hover:border-cyan-500/30 transition-all text-xs"
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                      alert.severity === 'CRITICAL'
                        ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                        : alert.severity === 'HIGH'
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                        : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    }`}
                  >
                    {alert.severity}
                  </span>
                  <span className="text-[10px] text-blue-400">{alert.time}</span>
                </div>
                <div className="font-semibold text-white mt-1 leading-snug">{alert.message}</div>
                <div className="flex items-center justify-between text-[10px] text-blue-300 mt-2 pt-1 border-t border-blue-900/40">
                  <span>DMA: <b>{alert.zone}</b></span>
                  {alert.loss !== '—' && <span className="text-rose-400 font-bold">💧 {alert.loss}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

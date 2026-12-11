'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CITY, PILOT } from '@/lib/hyderabad';

const ROLES = [
  { id: 'operator', label: 'HMWSSB Operator', desc: 'Operations console, alerts, simulation' },
  { id: 'supervisor', label: 'Supervisor', desc: 'Audit reports, repair priority, impact' },
  { id: 'field', label: 'Field Crew Lead', desc: 'Dispatch, leak verification, labels' },
];

export default function LoginPage() {
  const router = useRouter();
  const [role, setRole] = useState('operator');
  const [busy, setBusy] = useState(false);

  function oneClickLogin() {
    setBusy(true);
    const chosen = ROLES.find((r) => r.id === role)!;
    try {
      localStorage.setItem('aquasentry-user', JSON.stringify({
        name: 'Demo User', role: chosen.label, loginAt: new Date().toISOString(),
      }));
    } catch { /* storage unavailable — still enter */ }
    setTimeout(() => router.push('/dashboard'), 650);
  }

  return (
    <div className="grid min-h-screen bg-[#0b1116] text-slate-100 lg:grid-cols-2">
      <section className="hidden flex-col justify-between border-r border-slate-800 p-10 lg:flex">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-600">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M12 2C8.5 7 4 9.5 4 14a8 8 0 0016 0c0-4.5-4.5-7-8-12z" fill="white" />
            </svg>
          </span>
          <span className="text-lg font-bold">AquaSentry</span>
        </Link>
        <div>
          <h1 className="text-4xl font-bold leading-tight">
            Hyderabad gets {CITY.supplyMLD.toLocaleString('en-IN')} MLD.
            <span className="text-sky-400"> {CITY.nrwMLD} never reach a tap.</span>
          </h1>
          <p className="mt-4 max-w-md text-slate-400">
            AI leak detection, burst-risk prediction, demand forecasting and daily
            audit reports for HMWSSB — every model runs locally, no external APIs.
          </p>
          <div className="mt-8 grid max-w-md grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-3">
              <div className="text-xl font-bold text-red-400">{CITY.nrwPct}%</div>
              <div className="text-[11px] text-slate-500">city NRW</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-3">
              <div className="text-xl font-bold text-sky-400">8 DMAs</div>
              <div className="text-[11px] text-slate-500">{PILOT.households.toLocaleString('en-IN')} connections</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-3">
              <div className="text-xl font-bold text-emerald-400">{CITY.recoveredMLD} MLD</div>
              <div className="text-[11px] text-slate-500">recoverable at 15% NRW</div>
            </div>
          </div>
        </div>
        <p className="text-xs text-slate-600">Pilot telemetry is modelled and labelled; city figures are sourced.</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <h2 className="text-2xl font-bold">Welcome back</h2>
          <p className="mt-1 text-sm text-slate-400">One click. No password for the hackathon demo.</p>

          <div className="mt-6 space-y-2">
            {ROLES.map((r) => (
              <button key={r.id} onClick={() => setRole(r.id)}
                className={`w-full rounded-xl border p-3.5 text-left transition ${
                  role === r.id ? 'border-sky-500 bg-sky-500/10' : 'border-slate-800 bg-[#0f1a22] hover:border-slate-600'}`}>
                <div className="text-sm font-semibold">{r.label}</div>
                <div className="text-xs text-slate-500">{r.desc}</div>
              </button>
            ))}
          </div>

          <button onClick={oneClickLogin} disabled={busy}
            className="mt-6 w-full rounded-xl bg-sky-500 py-3.5 text-base font-bold text-white transition hover:bg-sky-400 disabled:opacity-60">
            {busy ? 'Signing you in…' : '⚡ One-click login'}
          </button>
          <p className="mt-3 text-center text-xs text-slate-600">
            Demo access only. Production would use HMWSSB SSO / employee ID.
          </p>
          <p className="mt-6 text-center text-sm text-slate-500">
            <Link href="/" className="text-sky-400 hover:underline">← Back to home</Link>
          </p>
        </div>
      </section>
    </div>
  );
}

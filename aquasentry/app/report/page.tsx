'use client';
import { useEffect, useMemo, useState } from 'react';
import { generateDailyAudit } from '@/lib/ai';

const SEV: Record<string, string> = {
  CRITICAL: 'border-red-500/50 bg-red-500/10 text-red-300',
  HIGH: 'border-orange-500/50 bg-orange-500/10 text-orange-300',
  MEDIUM: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  GOOD: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
};

export default function ReportPage() {
  const [today, setToday] = useState('2026-12-11');
  const [date, setDate] = useState('2026-12-11');
  useEffect(() => {
    const t = new Date().toISOString().slice(0, 10);
    setToday(t); setDate(t);
  }, []);
  const [generated, setGenerated] = useState(true);
  const [notice, setNotice] = useState('');
  const audit = useMemo(() => generateDailyAudit(date), [date]);

  async function share() {
    const text = audit.markdown;
    try {
      if (navigator.share) { await navigator.share({ title: `AquaSentry Daily AI Audit ${date}`, text }); setNotice('Shared.'); }
      else { await navigator.clipboard.writeText(text); setNotice('Report copied to clipboard — paste it anywhere to share.'); }
    } catch { setNotice('Share cancelled.'); }
  }
  async function copy() {
    await navigator.clipboard.writeText(audit.markdown);
    setNotice('Report copied to clipboard.');
  }
  function download() {
    const url = URL.createObjectURL(new Blob([audit.markdown], { type: 'text/markdown' }));
    const a = document.createElement('a');
    a.href = url; a.download = `AquaSentry_Daily_AI_Audit_${date}.md`; a.click();
    URL.revokeObjectURL(url);
    setNotice('Downloaded.');
  }

  return (
    <div className="min-h-screen bg-[#0b1116] p-6 text-slate-100 md:p-8">
      <div className="mb-6 border-b border-slate-800 pb-4">
        <h1 className="text-2xl font-bold tracking-tight">Daily AI Audit Report</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          Our report-generating AI audits all 8 pilot DMAs every day: it analyses supply, NRW,
          night flow and anomaly hours, writes the executive summary, ranks findings by severity,
          and recommends actions. Generated locally — no external API. Review it, then share.
        </p>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-[#0f1a22] p-4">
        <label className="text-sm text-slate-400">Audit date
          <input type="date" value={date} max={today}
            onChange={(e) => { setDate(e.target.value); setGenerated(false); }}
            className="ml-2 rounded-lg border border-slate-700 bg-[#0b1116] px-3 py-2 text-sm text-slate-100" />
        </label>
        <button onClick={() => { setGenerated(true); setNotice(`AI audit generated for ${date}.`); }}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-400">
          🤖 Generate AI report
        </button>
        <div className="ml-auto flex gap-2">
          <button onClick={share} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500">Share</button>
          <button onClick={copy} className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:border-slate-500">Copy</button>
          <button onClick={download} className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:border-slate-500">Download .md</button>
          <button onClick={() => window.print()} className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:border-slate-500">Print / PDF</button>
        </div>
      </div>
      {notice && <p className="mb-4 text-sm text-emerald-300">{notice}</p>}

      {!generated ? (
        <p className="rounded-xl border border-slate-800 bg-[#0f1a22] p-6 text-sm text-slate-400">
          Date changed — click <b className="text-slate-100">Generate AI report</b> to run the audit for {date}.
        </p>
      ) : (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">Executive summary — {date}</h2>
              <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                AI-GENERATED · REVIEWED BY OPERATOR
              </span>
            </div>
            <p className="mt-3 leading-relaxed text-slate-200">{audit.summary}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-center md:grid-cols-4">
              <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-sky-400">{audit.totalSupply.toFixed(1)} MLD</div><div className="text-[11px] text-slate-500">pilot supply</div></div>
              <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-red-400">{audit.totalLoss.toFixed(1)} MLD</div><div className="text-[11px] text-slate-500">lost today</div></div>
              <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-amber-300">{audit.pilotNRW.toFixed(1)}%</div><div className="text-[11px] text-slate-500">pilot NRW</div></div>
              <div className="rounded-lg bg-[#0b1116] p-3"><div className="text-lg font-bold text-slate-100">₹{(audit.totalLoss * 1000 * 16 / 100000).toFixed(1)} lakh</div><div className="text-[11px] text-slate-500">value lost / day</div></div>
            </div>
          </section>

          <section className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <h2 className="mb-3 text-base font-bold">DMA audit table</h2>
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3">DMA</th><th className="py-2 pr-3">Supply MLD</th><th className="py-2 pr-3">NRW %</th>
                <th className="py-2 pr-3">Loss MLD</th><th className="py-2 pr-3">Night-flow</th><th className="py-2 pr-3">Anomaly hrs</th><th className="py-2">₹ lakh/day</th>
              </tr></thead>
              <tbody>
                {audit.rows.map((r) => (
                  <tr key={r.dma.id} className="border-b border-slate-800/60">
                    <td className="py-2 pr-3 font-medium">{r.dma.name}</td>
                    <td className="py-2 pr-3">{r.supply}</td>
                    <td className={`py-2 pr-3 font-bold ${r.nrwToday >= 40 ? 'text-red-400' : r.nrwToday >= 32 ? 'text-orange-300' : r.nrwToday >= 26 ? 'text-amber-200' : 'text-emerald-300'}`}>{r.nrwToday}%</td>
                    <td className="py-2 pr-3">{r.lossMLD}</td>
                    <td className="py-2 pr-3">{r.nightFlow}</td>
                    <td className="py-2 pr-3">{r.anomalies}</td>
                    <td className="py-2">{r.revenueLossLakh}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-slate-600">Pilot telemetry is modelled, calibrated to sourced HMWSSB city totals. Same date always generates the same report (seeded audit).</p>
          </section>

          <section className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <h2 className="mb-3 text-base font-bold">AI findings & review</h2>
            <div className="space-y-2.5">
              {audit.findings.map((f, i) => (
                <div key={i} className={`rounded-lg border p-3.5 ${SEV[f.severity]}`}>
                  <div className="text-sm font-bold">[{f.severity}] {f.dma} — {f.title}</div>
                  <p className="mt-1 text-xs leading-relaxed opacity-90">{f.detail}</p>
                  <p className="mt-1 text-xs font-semibold">Action: {f.action}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <h2 className="mb-3 text-base font-bold">AI recommendations</h2>
            <ol className="space-y-2 text-sm text-slate-200">
              {audit.recommendations.map((r) => <li key={r}>{r}</li>)}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}

import Link from 'next/link';
import { CITY, DATA_SOURCES, DMAS, PILOT, SOURCES } from '@/lib/hyderabad';

const NAV = [
  { href: '/dashboard', label: 'Operations', desc: 'City KPIs, pilot DMA health, live alerts' },
  { href: '/map', label: 'Pipeline map', desc: 'Real Hyderabad streets, source trunks, DMA areas' },
  { href: '/simulation', label: 'Leak simulation', desc: 'Inject a burst — watch detection, isolation, rerouting' },
  { href: '/ai', label: 'AI suite', desc: '7 AIs built from scratch — forecast, burst-risk, classifier, optimiser' },
  { href: '/report', label: 'Daily AI audit', desc: 'Auto-generated report: analyse, review, share' },
  { href: '/water-balance', label: 'Water balance', desc: 'IWA audit of where 2,613 MLD actually goes' },
  { href: '/priority', label: 'Repair priority', desc: 'Equity-weighted ranking of what to fix first' },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0b1116] text-slate-100">
      <header className="border-b border-slate-800">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-600">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M12 2C8.5 7 4 9.5 4 14a8 8 0 0016 0c0-4.5-4.5-7-8-12z" fill="white" />
              </svg>
            </div>
            <div>
              <div className="text-lg font-bold tracking-tight">AquaSentry</div>
              <div className="text-[11px] uppercase tracking-widest text-slate-400">Hyderabad · HMWSSB pilot</div>
            </div>
          </div>
          <Link href="/login" className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-400">
            ⚡ One-click login
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6">
        <section className="grid gap-10 py-14 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">AI open innovation · water infrastructure</p>
            <h1 className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight md:text-5xl">
              Hyderabad already gets 2,613 million litres a day.
              <span className="text-sky-400"> 910 of them never reach a tap.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
              AquaSentry is a district-metered-area intelligence layer for HMWSSB: it watches night flow,
              pressure and meter balance across pilot DMAs, flags the leaks nobody can see, ranks repairs
              by water saved and community need, and rehearses the response — isolate, reroute, restore —
              before a crew is dispatched.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/simulation" className="rounded-lg bg-sky-500 px-5 py-3 text-sm font-semibold text-white hover:bg-sky-400">
                Run the leak simulation
              </Link>
              <Link href="/map" className="rounded-lg border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-100 hover:border-slate-500">
                See the Hyderabad network
              </Link>
              <Link href="/ai" className="rounded-lg border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-100 hover:border-slate-500">
                Explore the AI suite
              </Link>
            </div>
            <p className="mt-6 max-w-xl text-xs leading-relaxed text-slate-500">
              City figures are sourced (below). DMA-level telemetry is not published by HMWSSB, so the
              8 pilot DMAs are a modelled pilot calibrated to the real city totals — labelled as such
              everywhere it matters. No invented precision.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">Where Hyderabad&apos;s water comes from</div>
            <div className="mt-4 space-y-3">
              {SOURCES.map((s) => (
                <div key={s.id}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium text-slate-100">{s.name}</span>
                    <span className="font-mono text-slate-300">{s.mgd} MGD</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded bg-slate-800">
                    <div className="h-full rounded bg-sky-500" style={{ width: `${(s.mgd / 272) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-800 pt-4 text-center">
              <div><div className="text-xl font-bold text-red-400">{CITY.nrwPct}%</div><div className="text-[11px] text-slate-400">non-revenue water</div></div>
              <div><div className="text-xl font-bold text-amber-400">{CITY.demandMGD} MGD</div><div className="text-[11px] text-slate-400">demand vs {CITY.supplyMGD} supplied</div></div>
              <div><div className="text-xl font-bold text-emerald-400">{CITY.recoveredMLD} MLD</div><div className="text-[11px] text-slate-400">recoverable at 15% NRW</div></div>
            </div>
          </div>
        </section>

        <section className="grid gap-4 pb-12 sm:grid-cols-2 lg:grid-cols-3">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5 hover:border-sky-700">
              <div className="font-semibold text-slate-50">{n.label}</div>
              <div className="mt-1 text-sm text-slate-400">{n.desc}</div>
            </Link>
          ))}
        </section>

        <section className="grid gap-10 border-t border-slate-800 py-12 lg:grid-cols-2">
          <div>
            <h2 className="text-xl font-bold">The pilot, in one view</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Eight DMAs from Gachibowli to Uppal, {PILOT.households.toLocaleString('en-IN')} connections,
              {' '}{PILOT.supplyMLD} MLD in, {PILOT.lossMLD} MLD lost ({PILOT.nrwPct}%).
              The pattern is the city&apos;s pattern: the oldest mains — Old City–Charminar and
              Malakpet–Yakutpura — lose the most, and they serve the communities least able to buy tanker water.
            </p>
            <div className="mt-4 space-y-2">
              {[...DMAS].sort((a, b) => b.nrw - a.nrw).map((z) => (
                <div key={z.id} className="flex items-center gap-3 text-sm">
                  <span className="w-52 shrink-0 text-slate-200">{z.name}</span>
                  <div className="h-2 flex-1 rounded bg-slate-800">
                    <div className="h-full rounded" style={{ width: `${z.nrw * 2}%`, background: z.nrw > 35 ? '#f87171' : z.nrw > 25 ? '#fbbf24' : '#34d399' }} />
                  </div>
                  <span className="w-14 text-right font-mono text-slate-300">{z.nrw}%</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h2 className="text-xl font-bold">Sources, not slogans</h2>
            <ul className="mt-3 space-y-3 text-sm">
              {DATA_SOURCES.map((d) => (
                <li key={d.url} className="border-l-2 border-slate-700 pl-3">
                  <a href={d.url} target="_blank" rel="noreferrer" className="text-slate-100 underline decoration-slate-600 underline-offset-4 hover:decoration-sky-400">{d.label}</a>
                  <div className="text-xs text-slate-500">{d.source}</div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800 py-5 text-center text-xs text-slate-500">
        AquaSentry · Hyderabad water-loss intelligence · pilot prototype — city data sourced, DMA telemetry modelled and labelled
      </footer>
    </div>
  );
}

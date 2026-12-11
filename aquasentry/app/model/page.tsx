import metrics from '@/lib/model-metrics.json';
import { CITY, DATA_SOURCES } from '@/lib/hyderabad';

const m = metrics as any;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

function MetricCard({ title, role, test, accent }: any) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
      <div className="font-semibold text-slate-50">{title}</div>
      <p className="mt-1 min-h-10 text-xs leading-relaxed text-slate-400">{role}</p>
      <div className="mt-4 grid grid-cols-4 gap-2 text-center">
        {[['Precision', test.precision], ['Recall', test.recall], ['F1', test.f1], ['ROC-AUC', test.roc_auc]].map(([k, v]: any) => (
          <div key={k} className="rounded-lg bg-[#0b1116] p-2.5">
            <div className="text-base font-bold" style={{ color: accent }}>{v != null ? pct(v) : '—'}</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">{k}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 text-xs text-slate-500">
        Test confusion: TP {test.confusion_matrix[1][1]} · FP {test.confusion_matrix[0][1]} ·
        FN {test.confusion_matrix[1][0]} · TN {test.confusion_matrix[0][0]} (hourly decisions)
      </div>
    </div>
  );
}

export default function ModelPage() {
  const d = m.dataset;
  const rf = m.models.random_forest;
  return (
    <div className="min-h-screen bg-[#0b1116] p-6 text-slate-100 md:p-8">
      <div className="mb-6 border-b border-slate-800 pb-4">
        <h1 className="text-2xl font-bold tracking-tight">AI model, dataset and validation</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          The part most hackathon demos skip. What data we have, what we do not have, why each model
          exists, and exactly how the numbers below were measured. Reproduce them with
          <code className="mx-1 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs">python ml/train_model.py</code>
          in the backend folder.
        </p>
      </div>

      <section className="mb-6 rounded-xl border border-amber-900/60 bg-amber-950/20 p-5">
        <h2 className="font-semibold text-amber-300">First, the honest constraint</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          HMWSSB does not publish DMA-level flow or pressure telemetry, so <b>no public labelled
          Hyderabad leak dataset exists</b>. Anyone claiming 95% accuracy on “Hyderabad leak data”
          is inventing it. We therefore built a physics-based digital-twin dataset calibrated to real
          city aggregates ({CITY.supplyMLD.toLocaleString('en-IN')} MLD supply, ~{CITY.nrwPct}% NRW),
          injected labelled leak and meter-fault events, and measured performance on held-out future
          time. These are real measurements on simulated telemetry — a proof of method, not a field claim.
        </p>
      </section>

      <section className="mb-6 grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
          <h2 className="font-semibold">Dataset</h2>
          <dl className="mt-3 space-y-2 text-sm">
            {[
              ['Rows', `${d.rows.toLocaleString('en-IN')} hourly records · ${d.dmas} pilot DMAs · ${d.days} days`],
              ['Leak hours (label = 1)', `${d.leak_hours.toLocaleString('en-IN')} (${d.leak_prevalence_pct}% prevalence)`],
              ['Meter-fault hours', `${d.meter_fault_hours.toLocaleString('en-IN')} — hard negatives: billing drops, pressure does not`],
              ['Features', d.features.join(', ')],
              ['Physics', d.physics.join(' · ')],
              ['Split', d.split],
              ['Train / validation / test', `${d.train_rows.toLocaleString('en-IN')} / ${d.validation_rows.toLocaleString('en-IN')} / ${d.test_rows.toLocaleString('en-IN')} rows`],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-3"><dt className="w-44 shrink-0 text-slate-500">{k}</dt><dd className="text-slate-200">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Why a time split, not a random split? Random shuffling leaks future behaviour into training
            and inflates every metric. Training on days 0–83 and testing on days 102–119 mimics how the
            model would actually be deployed. The decision threshold was chosen on validation data and
            applied unchanged to the test set.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
          <h2 className="font-semibold">Why three models, not one</h2>
          <div className="mt-3 space-y-4 text-sm leading-relaxed text-slate-300">
            <p><b className="text-sky-400">1. Isolation Forest (unsupervised).</b> A utility on day one has
              sensors but no labelled leaks. This model learns “normal” from normal hours only and flags
              deviations. It is the cold-start detector — and its modest score below is the honest price
              of having no labels.</p>
            <p><b className="text-emerald-400">2. Random Forest (supervised).</b> Once field crews confirm
              or reject alerts (our field-dispatch loop), those verdicts become labels. The classifier
              then separates real leaks from meter faults and demand spikes far better. This is the
              active-learning flywheel, and the metrics show why it matters.</p>
            <p><b className="text-slate-200">3. Logistic regression (baseline).</b> If a complex model cannot
              beat a linear one, it is decoration. We report the baseline so judges can see the margin.</p>
            <p className="text-slate-400">Deliberately not used: deep learning. With hourly tabular DMA
              features and no field labels yet, a neural net would be slower to train, harder to explain
              to a utility engineer, and no more accurate. Explainability is a feature when a crew must
              dig up a road on the model&apos;s word.</p>
          </div>
        </div>
      </section>

      <section className="mb-6 grid gap-5 lg:grid-cols-3">
        <MetricCard title="Isolation Forest — cold start" accent="#38bdf8"
          role={m.models.isolation_forest.role} test={m.models.isolation_forest.test} />
        <MetricCard title="Random Forest — after field labels" accent="#34d399"
          role={`${rf.role}. Threshold ${rf.threshold_from_validation} chosen on validation.`} test={rf.test} />
        <MetricCard title="Logistic regression — baseline" accent="#94a3b8"
          role={m.models.logistic_regression_baseline.role} test={m.models.logistic_regression_baseline.test} />
      </section>

      <section className="mb-6 grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
          <h2 className="font-semibold">What the supervised model actually uses</h2>
          <div className="mt-4 space-y-2.5">
            {Object.entries(rf.feature_importance).map(([k, v]: any) => (
              <div key={k} className="flex items-center gap-3 text-sm">
                <span className="w-44 shrink-0 font-mono text-xs text-slate-300">{k}</span>
                <div className="h-2 flex-1 rounded bg-slate-800">
                  <div className="h-full rounded bg-emerald-500" style={{ width: `${v * 100 * 2.6}%` }} />
                </div>
                <span className="w-12 text-right font-mono text-xs text-slate-400">{(v * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Minimum night flow dominates, as leakage science predicts: at 02:00–04:00 legitimate demand is
            near zero, so sustained flow is mostly leakage. Flow residual (inflow vs expected demand) is
            second. That ordering matching domain theory is a sanity check on the whole pipeline.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
          <h2 className="font-semibold">Limits and the validation roadmap</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
            {m.honest_limits.map((l: string) => <li key={l}>{l}</li>)}
            <li>External benchmark: BattLeDIM L-Town — 782 junctions, 905 pipes, 33 pressure sensors,
              two years of SCADA data with labelled leaks. Running our detector there tests transfer to
              data we did not generate.</li>
            <li>Field step: shadow mode on one HMWSSB DMA for 90 days — alerts logged, no action taken —
              scored against crew-confirmed leaks before any automation is trusted.</li>
          </ul>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-[#0f1a22] p-5">
        <h2 className="font-semibold">Real-world inputs and sources</h2>
        <ul className="mt-3 space-y-2.5 text-sm">
          {DATA_SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer" className="text-slate-100 underline decoration-slate-600 underline-offset-4 hover:decoration-sky-400">{s.label}</a>
              <span className="text-slate-500"> — {s.source}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

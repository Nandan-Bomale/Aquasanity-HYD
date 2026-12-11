"""AquaSentry AI suite — extra models trained from scratch, no external APIs.

Physics-informed synthetic data (HMWSSB does not publish DMA telemetry),
strict time / hold-out splits, measured metrics only.
Exports coefficients to aquasentry/lib/ai-models.json so the SAME models
run inference in the browser (no API calls anywhere).

Models:
 1. Demand forecast      — Ridge regression on Fourier time features
 2. Pipe burst risk      — Logistic regression (+ Random Forest comparison)
 3. Loss-type classifier — Multinomial logistic: normal / leak / meter fault /
                           unauthorised use (leak vs meter loss separation)
Run:  python ml/train_ai_suite.py
"""
import json, pathlib
import numpy as np
from sklearn.linear_model import Ridge, LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import (mean_absolute_error, r2_score, roc_auc_score,
                             f1_score, accuracy_score, confusion_matrix)

rng = np.random.default_rng(42)
ROOT = pathlib.Path(__file__).resolve().parents[2]
out = {}

# ── 1. Demand forecast: hourly demand ratio per DMA, 120 days ───────────────
# Diurnal pattern (morning/evening peaks, night minimum), weekly pattern,
# temperature-ish slow drift + noise. Features are pure Fourier time terms so
# the browser can forecast any future hour with the exported coefficients.
def fourier(hour, dow):
    feats = [np.ones_like(hour, dtype=float)]
    for k in (1, 2, 3):
        feats.append(np.sin(2*np.pi*k*hour/24)); feats.append(np.cos(2*np.pi*k*hour/24))
    feats.append(np.sin(2*np.pi*dow/7)); feats.append(np.cos(2*np.pi*dow/7))
    feats.append((dow >= 5).astype(float))
    return np.column_stack(feats)

hours = np.arange(120*24)
hour, dow, day = hours % 24, (hours//24) % 7, hours//24
base = (0.62 + 0.55*np.exp(-((hour-7.5)**2)/6) + 0.42*np.exp(-((hour-19.5)**2)/8)
        - 0.34*np.exp(-((hour-3)**2)/5))
weekly = np.where(dow >= 5, 0.94, 1.0)
drift = 1 + 0.05*np.sin(2*np.pi*day/60)
X_all, y_all = [], []
for dma_scale in (1.0, 0.9, 1.12, 0.95, 1.05, 0.88, 1.15, 0.98):   # 8 DMAs
    y = base*weekly*drift*dma_scale + rng.normal(0, 0.035, len(hours))
    X_all.append(fourier(hour.astype(float), dow.astype(float)))
    y_all.append(y/dma_scale)          # learn the shared shape (ratio)
X, y = np.vstack(X_all), np.concatenate(y_all)
n = len(hours); tr = np.tile(day < 96, 8); te = np.tile(day >= 108, 8)  # time split
ridge = Ridge(alpha=1.0).fit(X[tr], y[tr])
pred = ridge.predict(X[te])
out['demand_forecast'] = {
    'model': 'Ridge regression, Fourier time features (trained from scratch)',
    'rows': int(len(y)), 'split': 'time: train days 0-95, test days 108-119',
    'test_mae_ratio': round(float(mean_absolute_error(y[te], pred)), 4),
    'test_mape_pct': round(float(np.mean(np.abs(y[te]-pred)/y[te])*100), 2),
    'test_r2': round(float(r2_score(y[te], pred)), 4),
    'coef': [round(float(c), 6) for c in ridge.coef_],
    'intercept': round(float(ridge.intercept_), 6),
}
print('demand forecast  MAPE', out['demand_forecast']['test_mape_pct'], '%  R2', out['demand_forecast']['test_r2'])

# ── 2. Pipe burst risk ───────────────────────────────────────────────────────
# 3,000 pipe segments. Ground truth: older, brittle, high-pressure, corroded
# pipes with leak history burst more (standard asset-management factors).
N = 3000
age = rng.uniform(2, 70, N); brittle = rng.choice([0, .4, .7, 1.0], N, p=[.3,.3,.25,.15])
diameter = rng.choice([150,300,450,600,900], N).astype(float)
pressure = rng.uniform(1.2, 5.0, N); transients = rng.poisson(3, N).astype(float)
soil = rng.uniform(0, 1, N); leak_hist = rng.poisson(1.2, N).astype(float)
nrw = rng.uniform(15, 48, N)
logit = (-6.4 + .045*age + 1.1*brittle + .38*pressure + .16*transients
         + .9*soil + .42*leak_hist + .018*nrw - .0011*diameter)
p_burst = 1/(1+np.exp(-logit)); yb = (rng.uniform(size=N) < p_burst).astype(int)
Xb = np.column_stack([age, brittle, diameter, pressure, transients, soil, leak_hist, nrw])
idx = rng.permutation(N); tr, te = idx[:2100], idx[2400:]
scaler = StandardScaler().fit(Xb[tr])
lr = LogisticRegression(max_iter=1000).fit(scaler.transform(Xb[tr]), yb[tr])
rf = RandomForestClassifier(300, random_state=42, n_jobs=-1).fit(Xb[tr], yb[tr])
for name, m, Xt in (('logistic', lr, scaler.transform(Xb[te])), ('random_forest', rf, Xb[te])):
    pp = m.predict_proba(Xt)[:,1]
    print(f'burst risk {name}: AUC {roc_auc_score(yb[te], pp):.3f}  F1 {f1_score(yb[te], pp>0.5):.3f}  burst rate {yb.mean():.3f}')
out['burst_risk'] = {
    'model': 'Logistic regression (exported) vs Random Forest (comparison)',
    'rows': N, 'features': ['age_years','material_brittleness','diameter_mm','pressure_bar',
                            'pressure_transients_per_month','soil_corrosivity','past_leaks','dma_nrw_pct'],
    'burst_rate': round(float(yb.mean()), 3),
    'logistic_test_auc': round(float(roc_auc_score(yb[te], lr.predict_proba(scaler.transform(Xb[te]))[:,1])), 3),
    'logistic_test_f1': round(float(f1_score(yb[te], lr.predict(scaler.transform(Xb[te])))), 3),
    'rf_test_auc': round(float(roc_auc_score(yb[te], rf.predict_proba(Xb[te])[:,1])), 3),
    'coef': [round(float(c), 6) for c in lr.coef_[0]],
    'intercept': round(float(lr.intercept_[0]), 6),
    'scaler_mean': [round(float(c), 4) for c in scaler.mean_],
    'scaler_scale': [round(float(c), 4) for c in scaler.scale_],
}

# ── 3. Loss-type classifier: leak vs meter fault vs unauthorised vs normal ──
# Physics signatures:
#  leak:         night flow UP, residual UP, pressure DOWN, billed ratio normal-ish
#  meter fault:  billed ratio DOWN, pressure normal, night flow normal
#  unauthorised: billed DOWN, night flow UP a bit, pressure normal, variance UP
#  normal:       everything near baseline
def gen(n, mu, sd): return rng.normal(mu, sd, (n, len(mu)))
classes = {
 'normal':       ([0.18, 2,  0.02, 0.86, 0.25], [0.05, 2.5, 0.03, 0.05, 0.08]),
 'leak':         ([0.46, 24, 0.30, 0.74, 0.30], [0.10, 9,   0.12, 0.07, 0.10]),
 'meter_fault':  ([0.19, 6,  0.02, 0.52, 0.34], [0.05, 3.5, 0.03, 0.09, 0.11]),
 'unauthorised': ([0.31, 13, 0.05, 0.58, 0.62], [0.08, 5,   0.04, 0.08, 0.14]),
}
labels = list(classes)
Xc, yc = [], []
for i, k in enumerate(labels):
    mu, sd = classes[k]; Xc.append(gen(1500, mu, sd)); yc += [i]*1500
Xc, yc = np.vstack(Xc), np.array(yc)
idx = rng.permutation(len(yc)); tr, te = idx[:4200], idx[4800:]
sc2 = StandardScaler().fit(Xc[tr])
clf = LogisticRegression(max_iter=1000).fit(sc2.transform(Xc[tr]), yc[tr])
pred_c = clf.predict(sc2.transform(Xc[te]))
print('loss-type accuracy', round(float(accuracy_score(yc[te], pred_c)), 3),
      'macro F1', round(float(f1_score(yc[te], pred_c, average='macro')), 3))
print(confusion_matrix(yc[te], pred_c))
out['loss_classifier'] = {
    'model': 'Multinomial logistic regression (trained from scratch)',
    'rows': int(len(yc)), 'classes': labels,
    'features': ['night_flow_ratio','flow_residual_pct','pressure_drop_bar','billed_ratio','consumption_variance'],
    'test_accuracy': round(float(accuracy_score(yc[te], pred_c)), 3),
    'test_macro_f1': round(float(f1_score(yc[te], pred_c, average='macro')), 3),
    'confusion': confusion_matrix(yc[te], pred_c).tolist(),
    'coef': [[round(float(v), 6) for v in row] for row in clf.coef_],
    'intercept': [round(float(v), 6) for v in clf.intercept_],
    'scaler_mean': [round(float(c), 4) for c in sc2.mean_],
    'scaler_scale': [round(float(c), 4) for c in sc2.scale_],
}

out['note'] = ('All models trained from scratch on physics-informed simulated telemetry '
               '(HMWSSB DMA data is not public). No external APIs. Coefficients exported '
               'for in-browser inference; metrics are held-out test results on simulated data.')
(ROOT/'aquasentry/lib/ai-models.json').write_text(json.dumps(out, indent=1))
(ROOT/'aquasentry-backend/ml/ai_suite_metrics.json').write_text(json.dumps(out, indent=1))
print('exported aquasentry/lib/ai-models.json')

"""
AquaSentry leak-detection model training.

WHY THIS DATASET EXISTS (read before quoting any metric):
HMWSSB does not publish DMA-level flow/pressure telemetry, so no public
labelled Hyderabad leak dataset exists to train on. This script therefore
generates a physics-based digital-twin dataset calibrated to real Hyderabad
aggregates (2,613 MLD supply, ~35% NRW, 8 pilot DMAs), injects labelled leak
and meter-fault events, and trains/evaluates models on it with a strict
time-based split. Metrics are REAL measurements on this generated dataset —
they are NOT field performance. Field validation against HMWSSB DMA data and
the public BattLeDIM L-Town benchmark is the stated next step.

Physics used:
  - Diurnal demand pattern (morning/evening peaks, minimum night flow 02:00-04:00)
  - FAVAD pressure-leak relation  Q_leak = C * P^1.15
  - Hazen-Williams style pressure drop as leak flow rises
  - Meter-fault events: billed volume drops, pressure/flow unchanged
    (hard negatives — the model must not call every billing gap a leak)

Run:  python ml/train_model.py
Outputs: ml/model_metrics.json, ml/dataset_sample.csv
"""
import json, math
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import precision_score, recall_score, f1_score, roc_auc_score, confusion_matrix

RNG = np.random.default_rng(42)
HERE = Path(__file__).parent

# Pilot DMAs calibrated to Hyderabad aggregates (see aquasentry/lib/hyderabad.ts)
DMAS = [
    # id, name, supply MLD, base NRW %, base pressure bar, pipe age
    ("Z-001", "HITEC City-Madhapur", 7.8, 24.5, 3.2, 14),
    ("Z-002", "Gachibowli-Financial District", 11.8, 18.9, 3.5, 9),
    ("Z-003", "Old City-Charminar", 6.2, 44.6, 2.0, 62),
    ("Z-004", "Kukatpally-KPHB", 9.6, 31.2, 2.9, 27),
    ("Z-005", "Secunderabad", 7.0, 36.4, 2.5, 48),
    ("Z-006", "LB Nagar-Dilsukhnagar", 13.9, 27.8, 3.0, 22),
    ("Z-007", "Malakpet-Yakutpura", 5.6, 41.3, 2.2, 55),
    ("Z-008", "Uppal-Tarnaka", 10.4, 29.6, 2.8, 31),
]
DAYS = 120

def diurnal(hour: int) -> float:
    """Relative demand by hour: night minimum, 07:00 and 19:00 peaks."""
    table = [0.42,0.36,0.32,0.30,0.34,0.52,0.86,1.28,1.38,1.18,1.02,0.96,
             0.98,0.94,0.90,0.92,1.00,1.12,1.26,1.32,1.20,0.98,0.72,0.54]
    return table[hour]

def generate() -> pd.DataFrame:
    rows = []
    for zid, name, supply_mld, nrw, base_p, age in DMAS:
        mean_flow_lps = supply_mld * 1e6 / 86400
        base_loss_frac = nrw / 100 * 0.7          # physical share of NRW
        # schedule events: leaks more likely where pipes are old
        n_leaks = int(RNG.integers(4, 8)) + (3 if age > 45 else 0)
        leaks = []
        for _ in range(n_leaks):
            start = int(RNG.integers(24, DAYS * 24 - 96))
            dur = int(RNG.integers(10, 72))        # hours until repaired
            sev = float(RNG.uniform(0.04, 0.22))   # leak flow as fraction of mean flow
            leaks.append((start, dur, sev))
        faults = [(int(RNG.integers(24, DAYS * 24 - 96)), int(RNG.integers(24, 120)),
                   float(RNG.uniform(0.05, 0.18))) for _ in range(int(RNG.integers(3, 6)))]
        prev_p = base_p
        for t in range(DAYS * 24):
            day, hour = divmod(t, 24)
            dow = day % 7
            demand = diurnal(hour) * (0.92 if dow >= 5 else 1.0) * RNG.normal(1.0, 0.03)
            pressure = base_p * (1.12 - 0.18 * diurnal(hour)) + RNG.normal(0, 0.04)
            leak_frac = sum(sev * min(1.0, (t - s) / 3 + 0.3)   # ramps up over ~3 h
                            for s, d, sev in leaks if s <= t < s + d)
            # FAVAD: leak flow scales with pressure^1.15
            leak_lps = leak_frac * mean_flow_lps * (pressure / base_p) ** 1.15
            pressure -= 2.2 * leak_frac + RNG.normal(0, 0.02)     # head loss from leak
            inflow = mean_flow_lps * demand * (1 - base_loss_frac) + mean_flow_lps * base_loss_frac + leak_lps
            inflow *= RNG.normal(1.0, 0.015)
            fault_frac = sum(sev for s, d, sev in faults if s <= t < s + d)
            billed_ratio = (1 - nrw / 100) * (1 - fault_frac) * RNG.normal(1.0, 0.01)
            expected = mean_flow_lps * demand
            rows.append({
                "dma_id": zid, "dma": name, "t_hour": t, "day": day, "hour": hour, "dow": dow,
                "inflow_lps": round(inflow, 2),
                "pressure_bar": round(max(pressure, 0.6), 3),
                "pressure_drop_1h": round(prev_p - pressure, 3),
                "flow_residual_pct": round((inflow - expected) / expected * 100, 2),
                "night_flow_ratio": round(inflow / mean_flow_lps, 3) if hour in (2, 3) else np.nan,
                "billed_ratio": round(billed_ratio, 3),
                "pipe_age_years": age,
                "leak": int(leak_frac > 0.015),
                "meter_fault": int(fault_frac > 0),
                "leak_lps": round(leak_lps, 2),
            })
            prev_p = pressure
    df = pd.DataFrame(rows)
    # night-flow ratio carried forward as the last observed MNF signal
    df["night_flow_ratio"] = df.groupby("dma_id")["night_flow_ratio"].ffill().fillna(0.32)
    return df

FEATURES = ["hour", "dow", "inflow_lps", "pressure_bar", "pressure_drop_1h",
            "flow_residual_pct", "night_flow_ratio", "billed_ratio", "pipe_age_years"]

def metrics(y, pred, proba=None):
    out = {
        "precision": round(float(precision_score(y, pred, zero_division=0)), 3),
        "recall": round(float(recall_score(y, pred, zero_division=0)), 3),
        "f1": round(float(f1_score(y, pred, zero_division=0)), 3),
        "confusion_matrix": confusion_matrix(y, pred).tolist(),
    }
    if proba is not None and len(np.unique(y)) == 2:
        out["roc_auc"] = round(float(roc_auc_score(y, proba)), 3)
    return out

def main():
    df = generate()
    # Strict time split — no future data in training (prevents leakage)
    train = df[df.day < 84]; val = df[(df.day >= 84) & (df.day < 102)]; test = df[df.day >= 102]
    Xtr, ytr = train[FEATURES].values, train["leak"].values
    Xva, yva = val[FEATURES].values, val["leak"].values
    Xte, yte = test[FEATURES].values, test["leak"].values
    scaler = StandardScaler().fit(Xtr)

    # 1) Isolation Forest — unsupervised, trained on NORMAL hours only.
    #    This is the model that can run on day one at a utility with no labels.
    iso = IsolationForest(n_estimators=300, contamination=0.06, random_state=42)
    iso.fit(scaler.transform(Xtr[ytr == 0]))
    iso_val = (iso.predict(scaler.transform(Xva)) == -1).astype(int)
    iso_test = (iso.predict(scaler.transform(Xte)) == -1).astype(int)
    iso_score = -iso.score_samples(scaler.transform(Xte))

    # 2) Random Forest — supervised, once field-verified labels exist.
    rf = RandomForestClassifier(n_estimators=400, max_depth=14, min_samples_leaf=4,
                                class_weight="balanced_subsample", random_state=42, n_jobs=-1)
    rf.fit(Xtr, ytr)
    # threshold chosen on validation, applied unchanged to test
    val_proba = rf.predict_proba(Xva)[:, 1]
    thresholds = np.arange(0.2, 0.85, 0.05)
    best_t = float(max(thresholds, key=lambda th: f1_score(yva, (val_proba >= th).astype(int), zero_division=0)))
    test_proba = rf.predict_proba(Xte)[:, 1]

    # 3) Logistic regression baseline — the bar any fancy model must clear.
    lr = LogisticRegression(max_iter=1000, class_weight="balanced")
    lr.fit(scaler.transform(Xtr), ytr)
    lr_proba = lr.predict_proba(scaler.transform(Xte))[:, 1]

    result = {
        "dataset": {
            "kind": "Physics-based digital-twin simulation calibrated to HMWSSB city aggregates",
            "why_not_field_data": "HMWSSB does not publish DMA telemetry; no public labelled Hyderabad leak dataset exists.",
            "rows": int(len(df)), "dmas": len(DMAS), "days": DAYS, "resolution": "hourly",
            "leak_hours": int(df.leak.sum()), "meter_fault_hours": int(df.meter_fault.sum()),
            "leak_prevalence_pct": round(float(df.leak.mean() * 100), 2),
            "split": "Time-based: train days 0-83, validation 84-101, test 102-119 (no shuffling, no leakage)",
            "train_rows": int(len(train)), "validation_rows": int(len(val)), "test_rows": int(len(test)),
            "features": FEATURES,
            "physics": ["Diurnal demand + minimum night flow", "FAVAD Q=C*P^1.15", "Pressure head-loss from leak flow", "Meter faults as hard negatives"],
        },
        "models": {
            "isolation_forest": {
                "role": "Unsupervised anomaly detection — runs with zero labelled leaks",
                "validation": metrics(yva, iso_val),
                "test": metrics(yte, iso_test, iso_score),
            },
            "random_forest": {
                "role": "Supervised leak classifier — after field crews confirm labels",
                "threshold_from_validation": round(best_t, 2),
                "validation": metrics(yva, (val_proba >= best_t).astype(int), val_proba),
                "test": metrics(yte, (test_proba >= best_t).astype(int), test_proba),
                "feature_importance": {f: round(float(v), 3) for f, v in
                                       sorted(zip(FEATURES, rf.feature_importances_), key=lambda x: -x[1])},
            },
            "logistic_regression_baseline": {
                "role": "Baseline every model must beat",
                "test": metrics(yte, (lr_proba >= 0.5).astype(int), lr_proba),
            },
        },
        "honest_limits": [
            "Metrics are measured on simulated telemetry, not HMWSSB field data — expect degradation on real sensors.",
            "Intermittent supply in Hyderabad makes night-flow signals noisier than in 24x7 networks.",
            "Localisation to a pipe segment needs pressure sensors per DMA inlet; DMA-level detection is what is validated here.",
            "Next validation: BattLeDIM L-Town public benchmark, then a shadow-mode pilot on one HMWSSB DMA.",
        ],
    }
    (HERE / "model_metrics.json").write_text(json.dumps(result, indent=2))
    df.head(500).to_csv(HERE / "dataset_sample.csv", index=False)
    print(json.dumps(result, indent=2))

if __name__ == "__main__":
    main()

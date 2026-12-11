"""
AquaSentry Backend - FastAPI Server
AI-powered Water Intelligence & Infrastructure Optimisation
Hyderabad AI Open Innovation Hackathon | Water Loss
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import asyncio
import json
import random
import math
from datetime import datetime, timedelta
from typing import List, Dict, Optional
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler
import pandas as pd
from pydantic import BaseModel
import uvicorn

app = FastAPI(
    title="AquaSentry API",
    description="AI-powered Water Intelligence & Infrastructure Optimisation",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── SYNTHETIC DATA GENERATOR ─────────────────────────────────────────────────

ZONES = [
    {"id": "Z-001", "name": "HITEC City–Madhapur", "lat": 17.4483, "lng": 78.3915, "households": 12400, "vulnerability": 0.25, "pipes_km": 48.2},
    {"id": "Z-002", "name": "Gachibowli–Financial District",  "lat": 17.4401, "lng": 78.3489, "households": 18700, "vulnerability": 0.15, "pipes_km": 72.5},
    {"id": "Z-003", "name": "Old City–Charminar",   "lat": 17.3616, "lng": 78.4747, "households": 9800,  "vulnerability": 0.85, "pipes_km": 38.1},
    {"id": "Z-004", "name": "Kukatpally–KPHB",   "lat": 17.4849, "lng": 78.4138, "households": 15200, "vulnerability": 0.4, "pipes_km": 61.8},
    {"id": "Z-005", "name": "Secunderabad",      "lat": 17.4399, "lng": 78.4983, "households": 11100, "vulnerability": 0.5, "pipes_km": 44.3},
    {"id": "Z-006", "name": "LB Nagar–Dilsukhnagar", "lat": 17.3457, "lng": 78.5522, "households": 22000, "vulnerability": 0.45, "pipes_km": 88.0},
    {"id": "Z-007", "name": "Malakpet–Yakutpura", "lat": 17.3770, "lng": 78.5090, "households": 8900, "vulnerability": 0.75, "pipes_km": 35.6},
    {"id": "Z-008", "name": "Uppal–Tarnaka","lat": 17.4056, "lng": 78.5591, "households": 16500, "vulnerability": 0.35, "pipes_km": 66.0},
]

PIPE_SEGMENTS = [
    {"id": "P-101", "zone_from": "Z-001", "zone_to": "Z-002", "diameter_mm": 300, "material": "Cast Iron", "age_years": 42, "length_km": 3.2, "lat1": 17.4483, "lng1": 78.3915, "lat2": 17.4401, "lng2": 78.3489, "pressure_bar": 2.8},
    {"id": "P-102", "zone_from": "Z-002", "zone_to": "Z-004", "diameter_mm": 250, "material": "HDPE",      "age_years": 8,  "length_km": 4.1, "lat1": 17.4401, "lng1": 78.3489, "lat2": 17.4849, "lng2": 78.4138, "pressure_bar": 3.1},
    {"id": "P-103", "zone_from": "Z-001", "zone_to": "Z-003", "diameter_mm": 200, "material": "Asbestos",  "age_years": 58, "length_km": 2.8, "lat1": 17.4483, "lng1": 78.3915, "lat2": 17.3616, "lng2": 78.4747, "pressure_bar": 2.1},
    {"id": "P-104", "zone_from": "Z-003", "zone_to": "Z-007", "diameter_mm": 150, "material": "Cast Iron", "age_years": 35, "length_km": 2.1, "lat1": 17.3616, "lng1": 78.4747, "lat2": 17.3770, "lng2": 78.5090, "pressure_bar": 1.9},
    {"id": "P-105", "zone_from": "Z-004", "zone_to": "Z-005", "diameter_mm": 350, "material": "Ductile Iron","age_years": 15, "length_km": 5.3, "lat1": 17.4849, "lng1": 78.4138, "lat2": 17.4399, "lng2": 78.4983, "pressure_bar": 3.4},
    {"id": "P-106", "zone_from": "Z-005", "zone_to": "Z-007", "diameter_mm": 200, "material": "Cast Iron", "age_years": 29, "length_km": 3.7, "lat1": 17.4399, "lng1": 78.4983, "lat2": 17.3770, "lng2": 78.5090, "pressure_bar": 2.3},
    {"id": "P-107", "zone_from": "Z-006", "zone_to": "Z-008", "diameter_mm": 400, "material": "HDPE",      "age_years": 5,  "length_km": 6.1, "lat1": 17.3457, "lng1": 78.5522, "lat2": 17.4056, "lng2": 78.5591, "pressure_bar": 3.8},
    {"id": "P-108", "zone_from": "Z-008", "zone_to": "Z-001", "diameter_mm": 300, "material": "PVC",       "age_years": 12, "length_km": 2.9, "lat1": 17.4056, "lng1": 78.5591, "lat2": 17.4483, "lng2": 78.3915, "pressure_bar": 3.0},
]

RESERVOIR = {"lat": 17.3740, "lng": 78.2990, "name": "Osman Sagar", "capacity_TMC": 3.52, "supply_MGD": 23.74}
CITY = {"supply_MLD": 2613, "supply_MGD": 575, "demand_MGD": 675, "nrw_pct": 35.0, "nrw_MLD": 910,
        "sources_MGD": {"Krishna": 272, "Godavari": 163, "Singur": 69, "Manjira": 39, "Osman Sagar": 23.74, "Himayat Sagar": 13.6}}

def generate_time_series(zone_id: str, days: int = 90) -> List[Dict]:
    """Generate realistic daily water balance time series"""
    np.random.seed(hash(zone_id) % 10000)
    zone = next(z for z in ZONES if z["id"] == zone_id)
    base_supply = zone["households"] * 4.2 * 150  # 4.2 persons/household x ~150 LPCD gross
    series = []
    
    for i in range(days):
        date = datetime.now() - timedelta(days=days - i)
        # Seasonal variation
        seasonal = 1.0 + 0.1 * math.sin(2 * math.pi * i / 365)
        # Weekly pattern
        dow = date.weekday()
        weekly = 1.05 if dow < 5 else 0.9
        
        supply = base_supply * seasonal * weekly * np.random.uniform(0.95, 1.05)
        
        # Inject anomalies at specific points
        anomaly_flag = False
        loss_pct = 0.16 + zone["vulnerability"] * 0.34  # pilot NRW ~19-45%, city ~35%
        
        if i in [15, 16, 17] and zone_id in ["Z-003", "Z-007"]:  # Leak event
            loss_pct = 0.45
            anomaly_flag = True
        elif i in [40, 41] and zone_id == "Z-005":  # Meter fault
            loss_pct = 0.35
            anomaly_flag = True
        
        billed = supply * (1 - loss_pct) * np.random.uniform(0.97, 1.03)
        
        # Night flow (minimum night flow indicates leaks)
        night_flow_rate = 2.5 if anomaly_flag else 0.8  # L/s during 2-4am
        night_flow_rate += np.random.uniform(-0.2, 0.2)
        
        series.append({
            "date": date.strftime("%Y-%m-%d"),
            "supply_L": round(supply),
            "billed_L": round(billed),
            "unaccounted_L": round(supply - billed),
            "loss_pct": round(loss_pct * 100, 1),
            "night_flow_Lps": round(night_flow_rate, 2),
            "anomaly": anomaly_flag,
            "pressure_bar": round(2.5 + zone["vulnerability"] * 0.5 + np.random.uniform(-0.2, 0.2), 2),
        })
    return series

def run_isolation_forest(zone_id: str) -> Dict:
    """Run Isolation Forest anomaly detection"""
    series = generate_time_series(zone_id, 90)
    df = pd.DataFrame(series)
    
    features = df[["supply_L", "billed_L", "loss_pct", "night_flow_Lps", "pressure_bar"]].values
    scaler = StandardScaler()
    X = scaler.fit_transform(features)
    
    model = IsolationForest(contamination=0.1, random_state=42, n_estimators=100)
    scores = model.fit_predict(X)
    anomaly_scores = model.score_samples(X)
    
    df["anomaly_predicted"] = (scores == -1)
    df["anomaly_score"] = anomaly_scores
    
    anomalies = df[df["anomaly_predicted"]].to_dict("records")
    
    return {
        "zone_id": zone_id,
        "total_days": len(df),
        "anomalies_detected": int(df["anomaly_predicted"].sum()),
        "anomaly_rate": round(float(df["anomaly_predicted"].mean()) * 100, 1),
        "anomalies": anomalies[:10],
        "time_series": series[-30:],  # Last 30 days
        "model": "Isolation Forest",
        "precision_estimate": None,  # see /api/model/metrics for measured values
        "recall_estimate": None,
    }

def calculate_repair_priority(zone: Dict) -> Dict:
    """Score-based repair prioritisation engine"""
    series = generate_time_series(zone["id"], 30)
    df = pd.DataFrame(series)
    
    avg_loss_pct = df["loss_pct"].mean()
    avg_supply = df["supply_L"].mean()
    daily_loss_L = avg_supply * avg_loss_pct / 100
    
    # Multi-factor scoring
    # 1. Volume loss score (0-25)
    vol_score = min(25, daily_loss_L / 5000 * 25)
    
    # 2. Infrastructure risk score (0-25)
    pipe = next((p for p in PIPE_SEGMENTS if p["zone_from"] == zone["id"] or p["zone_to"] == zone["id"]), None)
    age_risk = min(1.0, (pipe["age_years"] if pipe else 20) / 60)
    material_risk = {"Asbestos": 1.0, "Cast Iron": 0.75, "Ductile Iron": 0.5, "PVC": 0.3, "HDPE": 0.1}.get(pipe["material"] if pipe else "Cast Iron", 0.5)
    infra_score = (age_risk * 0.6 + material_risk * 0.4) * 25
    
    # 3. Community vulnerability (0-20)
    vuln_score = zone["vulnerability"] * 20
    
    # 4. Anomaly confidence (0-15)
    anomaly_score = 15 if avg_loss_pct > 20 else (avg_loss_pct / 20) * 15
    
    # 5. Response urgency (0-15)
    urgency = 15 if avg_loss_pct > 30 else 8 if avg_loss_pct > 20 else 5
    
    total_score = vol_score + infra_score + vuln_score + anomaly_score + urgency
    
    # Classify loss type
    if avg_loss_pct > 25:
        loss_type = "Physical Leak"
        loss_confidence = 0.78
    elif avg_loss_pct > 15:
        loss_type = "Mixed (Leak + Meter Fault)"
        loss_confidence = 0.65
    else:
        loss_type = "Meter Inaccuracy / Data Gap"
        loss_confidence = 0.72
    
    # Financial impact
    tariff_per_KL = 16.0  # blended realised value; HMWSSB domestic slabs Rs10-40/KL + 35% cess
    daily_revenue_loss = daily_loss_L / 1000 * tariff_per_KL
    annual_revenue_loss = daily_revenue_loss * 365
    repair_cost = random.uniform(50000, 400000)
    payback_days = repair_cost / daily_revenue_loss if daily_revenue_loss > 0 else 999
    
    priority = "CRITICAL" if total_score > 65 else "HIGH" if total_score > 50 else "MEDIUM" if total_score > 35 else "LOW"
    
    return {
        "zone_id": zone["id"],
        "zone_name": zone["name"],
        "priority": priority,
        "total_score": round(total_score, 1),
        "scores": {
            "volume_loss": round(vol_score, 1),
            "infrastructure_risk": round(infra_score, 1),
            "community_vulnerability": round(vuln_score, 1),
            "anomaly_confidence": round(anomaly_score, 1),
            "urgency": round(urgency, 1),
        },
        "loss_type": loss_type,
        "loss_confidence": loss_confidence,
        "avg_loss_pct": round(avg_loss_pct, 1),
        "daily_loss_L": round(daily_loss_L),
        "daily_revenue_loss_INR": round(daily_revenue_loss),
        "annual_revenue_loss_INR": round(annual_revenue_loss),
        "repair_cost_estimate_INR": round(repair_cost),
        "payback_days": round(payback_days),
        "recommended_action": f"Inspect pipe segment in {zone['name']} - {loss_type}",
        "households_affected": zone["households"],
        "vulnerability_level": "High" if zone["vulnerability"] > 0.5 else "Medium" if zone["vulnerability"] > 0.3 else "Low",
        "pipe_age_years": pipe["age_years"] if pipe else None,
        "pipe_material": pipe["material"] if pipe else None,
    }

# ─── API ENDPOINTS ────────────────────────────────────────────────────────────

@app.get("/api/health")
def health():
    return {"status": "ok", "version": "1.0.0", "platform": "AquaSentry"}

@app.get("/api/dashboard/kpis")
def get_dashboard_kpis():
    """City KPIs (sourced) + pilot DMA KPIs (modelled, labelled)."""
    pilot_supply_mld = sum(z["households"] for z in ZONES) * 4.2 * 150 / 1e6
    return {
        "city": CITY,
        "system_input_ML": CITY["supply_MLD"],
        "billed_ML": round(CITY["supply_MLD"] * 0.65),
        "nrw_ML": CITY["nrw_MLD"],
        "nrw_pct": CITY["nrw_pct"],
        "pilot_supply_MLD": round(pilot_supply_mld, 1),
        "pilot_connections": sum(z["households"] for z in ZONES),
        "open_investigations": 8,
        "critical_zones": 3,
        "alerts_today": 14,
        "recovery_opportunity_MLD": 520,
        "mean_response_hours": 18.4,
        "meter_completeness_pct": 91.2,
        "zones_total": len(ZONES),
        "pipe_network_km": round(sum(z["pipes_km"] for z in ZONES), 1),
        "last_updated": datetime.now().isoformat(),
        "note": "City totals sourced; pilot DMA figures modelled. See docs/DATA_SOURCES.md",
    }

@app.get("/api/zones")
def get_zones():
    """Zone data with live metrics"""
    result = []
    for zone in ZONES:
        series = generate_time_series(zone["id"], 30)
        df = pd.DataFrame(series)
        avg_loss = df["loss_pct"].mean()
        
        result.append({
            **zone,
            "avg_loss_pct": round(avg_loss, 1),
            "status": "CRITICAL" if avg_loss > 25 else "WARNING" if avg_loss > 15 else "NORMAL",
            "daily_supply_L": round(zone["households"] * 4.2 * 150),
            "daily_loss_L": round(zone["households"] * 4.2 * 150 * avg_loss / 100),
            "open_tickets": random.randint(0, 4),
            "last_inspection": (datetime.now() - timedelta(days=random.randint(5, 60))).strftime("%Y-%m-%d"),
        })
    return result

@app.get("/api/pipes")
def get_pipes():
    """Pipe segment data with status"""
    result = []
    for pipe in PIPE_SEGMENTS:
        # Compute risk
        age_factor = min(1.0, pipe["age_years"] / 60)
        mat_risk = {"Asbestos": 1.0, "Cast Iron": 0.75, "Ductile Iron": 0.5, "PVC": 0.3, "HDPE": 0.1}.get(pipe["material"], 0.5)
        risk_score = (age_factor * 0.6 + mat_risk * 0.4) * 100
        flow_rate = round(pipe["diameter_mm"] / 1000 * math.pi * (pipe["diameter_mm"] / 2000) ** 2 * pipe["pressure_bar"] * 0.6 * 1000, 1)
        
        result.append({
            **pipe,
            "risk_score": round(risk_score, 1),
            "risk_level": "HIGH" if risk_score > 65 else "MEDIUM" if risk_score > 40 else "LOW",
            "flow_rate_Lps": abs(flow_rate) + random.uniform(-0.5, 0.5),
            "last_maintenance": (datetime.now() - timedelta(days=random.randint(30, 500))).strftime("%Y-%m-%d"),
            "has_leak_signal": risk_score > 60 and random.random() > 0.4,
        })
    return result

@app.get("/api/zones/{zone_id}/timeseries")
def get_zone_timeseries(zone_id: str, days: int = 90):
    return generate_time_series(zone_id, days)

@app.get("/api/zones/{zone_id}/anomalies")
def get_zone_anomalies(zone_id: str):
    return run_isolation_forest(zone_id)

@app.get("/api/priority-list")
def get_priority_list():
    """AI-ranked repair priority worklist"""
    priorities = [calculate_repair_priority(z) for z in ZONES]
    priorities.sort(key=lambda x: x["total_score"], reverse=True)
    for i, p in enumerate(priorities):
        p["rank"] = i + 1
        p["investigation_id"] = f"INV-{2024100 + i}"
        p["assigned_team"] = f"Team {chr(65+i)}"
        p["created_at"] = (datetime.now() - timedelta(hours=random.randint(1, 72))).isoformat()
    return priorities

@app.get("/api/water-balance")
def get_water_balance():
    """System-level water balance (Sankey data)"""
    system_input = 2613_000_000  # 2,613 MLD HMWSSB withdrawal, in litres
    return {
        "system_input_L": system_input,
        "authorised_consumption_L": round(system_input * 0.69),
        "billed_authorised_L": round(system_input * 0.60),
        "unbilled_authorised_L": round(system_input * 0.04),
        "water_losses_L": round(system_input * 0.35),
        "real_losses_L": round(system_input * 0.245),
        "apparent_losses_L": round(system_input * 0.105),
        "physical_leakage_L": round(system_input * 0.235),
        "meter_errors_L": round(system_input * 0.055),
        "unauthorised_use_L": round(system_input * 0.05),
        "storage_overflow_L": round(system_input * 0.01),
        "nrw_pct": 35.0,  # sourced city estimate; split below is modelled
        "ili": round(0.245 * 2613 / 150, 2),  # vs modelled UARL 150 MLD
        "date": datetime.now().strftime("%Y-%m-%d"),
    }

@app.get("/api/alerts")
def get_alerts():
    """Active alerts"""
    alerts = [
        {"id": "ALT-001", "zone": "Old City–Charminar", "zone_id": "Z-003", "type": "LEAK_SIGNAL", "severity": "CRITICAL", "message": "Night flow 3.1× above baseline — possible main break", "timestamp": (datetime.now() - timedelta(minutes=12)).isoformat(), "loss_rate_Lpm": 640},
        {"id": "ALT-002", "zone": "Malakpet–Yakutpura", "zone_id": "Z-007", "type": "PRESSURE_DROP", "severity": "HIGH", "message": "Pressure dropped 0.8 bar in 2 hours — investigate service zone", "timestamp": (datetime.now() - timedelta(minutes=35)).isoformat(), "loss_rate_Lpm": 380},
        {"id": "ALT-003", "zone": "Secunderabad", "zone_id": "Z-005", "type": "METER_FAULT", "severity": "HIGH", "message": "15 meters reporting zero — billing gap 41,000 L today", "timestamp": (datetime.now() - timedelta(hours=2)).isoformat(), "loss_rate_Lpm": None},
        {"id": "ALT-004", "zone": "Kukatpally–KPHB", "zone_id": "Z-004", "type": "NRW_SPIKE", "severity": "MEDIUM", "message": "NRW exceeded 30% threshold for 3 consecutive days", "timestamp": (datetime.now() - timedelta(hours=6)).isoformat(), "loss_rate_Lpm": 150},
        {"id": "ALT-005", "zone": "HITEC City–Madhapur", "zone_id": "Z-001", "type": "DATA_QUALITY", "severity": "LOW", "message": "14 meter reads delayed >48 hours — review data feed", "timestamp": (datetime.now() - timedelta(hours=18)).isoformat(), "loss_rate_Lpm": None},
        {"id": "ALT-006", "zone": "Uppal–Tarnaka", "zone_id": "Z-008", "type": "COMPLAINT_CLUSTER", "severity": "MEDIUM", "message": "5 customer complaints in 2km radius — possible service leak", "timestamp": (datetime.now() - timedelta(hours=24)).isoformat(), "loss_rate_Lpm": 90},
    ]
    return alerts

@app.get("/api/impact-analytics")
def get_impact_analytics():
    """Impact tracking — water recovered, savings, KPIs"""
    months = []
    base_nrw = 35.0
    for i in range(12):
        date = datetime.now() - timedelta(days=330 - i*30)
        nrw = base_nrw - i * 0.48 + random.uniform(-0.5, 0.5)
        supply_ML = 72.3 + random.uniform(-2, 2)  # pilot DMA input MLD
        water_recovered = i * 1.2 + random.uniform(-0.3, 0.5)
        months.append({
            "month": date.strftime("%b %Y"),
            "nrw_pct": round(nrw, 1),
            "supply_ML": round(supply_ML, 1),
            "water_recovered_ML": round(water_recovered, 1),
            "revenue_saved_lakh": round(water_recovered * 8.5 * 365 / 12 / 100000, 2),
            "interventions": random.randint(2, 8),
            "mean_response_hours": round(42 - i * 2.5 + random.uniform(-2, 2), 1),
            "complaints_resolved": random.randint(10, 45),
        })
    return {
        "monthly": months,
        "total_water_recovered_MLD": 3.9,  # modelled pilot outcome
        "total_value_recovered_crore_per_year": 2.3,
        "total_interventions": 47,
        "nrw_reduction_pct_points": 5.6,
        "avg_response_time_improvement_hrs": 23.5,
        "vulnerable_zones_addressed": 3,
    }

@app.get("/api/meter-health")
def get_meter_health():
    """Meter data quality and health metrics"""
    result = []
    for zone in ZONES:
        total_meters = zone["households"]
        active = round(total_meters * random.uniform(0.85, 0.97))
        faulty = round((total_meters - active) * random.uniform(0.3, 0.6))
        delayed = round((total_meters - active - faulty) * random.uniform(0.4, 0.7))
        no_read = total_meters - active - faulty - delayed
        
        result.append({
            "zone_id": zone["id"],
            "zone_name": zone["name"],
            "total_meters": total_meters,
            "active_meters": active,
            "faulty_meters": faulty,
            "delayed_reads": delayed,
            "no_read_30d": max(0, no_read),
            "completeness_pct": round(active / total_meters * 100, 1),
            "avg_read_lag_hours": round(random.uniform(2, 48), 1),
        })
    return result

@app.get("/api/flow-rates/realtime")
def get_realtime_flow():
    """Simulated real-time flow rates (can be polled)"""
    result = []
    for pipe in PIPE_SEGMENTS:
        base_flow = pipe["diameter_mm"] * 0.08
        anomaly = pipe["id"] in ["P-103", "P-104"]
        flow = base_flow * (1.4 if anomaly else 1.0) + random.uniform(-2, 2)
        result.append({
            "pipe_id": pipe["id"],
            "flow_Lps": round(max(0, flow), 2),
            "pressure_bar": round(pipe["pressure_bar"] + random.uniform(-0.1, 0.1), 2),
            "temperature_c": round(22 + random.uniform(-2, 2), 1),
            "timestamp": datetime.now().isoformat(),
            "anomaly_flag": anomaly,
        })
    return result

@app.get("/api/simulation/diurnal")
def get_hydraulic_simulation(target_night_pressure: float = 1.8, replaced_km: float = 8.5, ami_coverage_pct: float = 65.0):
    """24-hour diurnal pressure and leak curve simulation using FAVAD equations"""
    hours_data = []
    for h in range(24):
        is_night = 1 <= h <= 5
        is_peak = (6 <= h <= 9) or (18 <= h <= 21)
        base_pressure = 3.4 if is_night else (2.1 if is_peak else 2.7)
        base_leak = 18.5 * math.pow(base_pressure / 2.5, 1.15)
        
        sim_pressure = target_night_pressure if is_night else base_pressure
        sim_leak = base_leak * math.pow(target_night_pressure / base_pressure, 1.15) if is_night else base_leak
        sim_leak *= (1.0 - (replaced_km / 50.0) * 0.45)
        sim_leak *= (1.0 - (ami_coverage_pct / 100.0) * 0.22)
        
        hours_data.append({
            "hour": f"{h:02d}:00",
            "baseline_pressure": round(base_pressure, 2),
            "simulated_pressure": round(sim_pressure, 2),
            "baseline_leak_lps": round(base_leak, 1),
            "simulated_leak_lps": round(sim_leak, 1),
            "water_saved_lps": round(max(0.0, base_leak - sim_leak), 1),
        })
    return {"simulation": hours_data}

@app.get("/api/water-balance/iwa")
def get_iwa_water_balance(siv: float = 2613.0, billed_metered: float = 1568.0):
    """IWA / AWWA M36 standard water balance decomposition"""
    billed_unmetered = 130.0
    unbilled_metered = 52.0
    unbilled_unmetered = 53.0
    meter_errors = 144.0
    theft = 131.0
    storage_overflow = 26.0
    
    auth_consumption = billed_metered + billed_unmetered + unbilled_metered + unbilled_unmetered
    revenue_water = billed_metered + billed_unmetered
    nrw = siv - revenue_water
    apparent_loss = meter_errors + theft
    real_loss = max(0.0, siv - auth_consumption - apparent_loss)
    mains_leakage = max(0.0, real_loss - storage_overflow)
    
    return {
        "siv_mld": siv,
        "revenue_water_mld": round(revenue_water, 2),
        "non_revenue_water_mld": round(nrw, 2),
        "nrw_pct": round((nrw / siv) * 100.0, 1),
        "authorized_consumption_mld": round(auth_consumption, 2),
        "apparent_losses_mld": round(apparent_loss, 2),
        "real_losses_mld": round(real_loss, 2),
        "mains_leakage_mld": round(mains_leakage, 2),
        "ili_index": round(real_loss / 150.0, 2),
    }


@app.get("/api/model/metrics")
def get_model_metrics():
    """Measured training/validation/test metrics from ml/train_model.py."""
    from pathlib import Path
    f = Path(__file__).parent / "ml" / "model_metrics.json"
    if f.exists():
        return json.loads(f.read_text())
    return JSONResponse({"error": "Run python ml/train_model.py first"}, status_code=404)

class LeakSimRequest(BaseModel):
    pipe_id: str = "P-103"
    leak_lpm: float = 900.0
    prv_modulation: bool = False

@app.post("/api/simulate/leak")
def simulate_leak(req: LeakSimRequest):
    """Inject a leak: detection delay, isolation, reroute, water saved.

    Same model as the frontend simulation. Detection delay shrinks as the
    leak grows relative to pipe flow (larger residual); slow seeps are the
    hard case that minimum-night-flow analysis exists for.
    """
    pipe = next((p for p in PIPE_SEGMENTS if p["id"] == req.pipe_id), None)
    flow_lps = {"P-101":118,"P-102":96,"P-103":54,"P-104":88,"P-105":92,"P-106":124,
                "P-107":156,"P-108":71,"P-109":84,"P-110":142}.get(req.pipe_id, 80)
    rel = (req.leak_lpm / 60) / flow_lps
    detect_delay = int(max(4, min(55, round(26 / max(rel, 0.05) ** 0.55 / 2.2))))
    eff_leak = req.leak_lpm * (0.78 ** 1.15 if req.prv_modulation else 1.0)  # FAVAD
    isolate_min = 10 + detect_delay + 12
    lost_kl = eff_leak * (isolate_min - 10) / 1000
    lost_without_kl = req.leak_lpm * 24 * 60 / 1000  # complaint-led ~24 h
    return {
        "pipe_id": req.pipe_id, "leak_lpm": req.leak_lpm, "effective_leak_lpm": round(eff_leak),
        "leak_start_min": 10, "detected_min": 10 + detect_delay,
        "isolated_min": isolate_min, "rerouted_min": isolate_min + 10,
        "lost_with_aquasentry_KL": round(lost_kl),
        "lost_complaint_led_KL": round(lost_without_kl),
        "saved_KL": round(lost_without_kl - lost_kl),
        "assumptions": "Complaint-led baseline 24 h; isolation 12 min after detection; FAVAD Q=C*P^1.15 for PRV effect.",
    }

# WebSocket for real-time updates
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def broadcast(self, message: str):
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except:
                pass

manager = ConnectionManager()

@app.websocket("/ws/live")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Push real-time flow + alert data every 2 seconds
            data = {
                "type": "flow_update",
                "timestamp": datetime.now().isoformat(),
                "flow_rates": get_realtime_flow(),
                "nrw_live": round(35.0 + random.uniform(-0.5, 0.5), 1),
                "active_alerts": len(get_alerts()),
            }
            await websocket.send_text(json.dumps(data))
            await asyncio.sleep(2)
    except WebSocketDisconnect:
        manager.disconnect(websocket)

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)

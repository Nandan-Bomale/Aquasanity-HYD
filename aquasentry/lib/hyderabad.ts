// ─────────────────────────────────────────────────────────────────────────────
// AquaSentry — Hyderabad (HMWSSB) reference data
//
// REAL, SOURCED CITY FIGURES (see docs/DATA_SOURCES.md for full citations):
//  • HMWSSB supplies >2,600 MLD (~575–600 MGD); demand is 650–750 MGD.
//  • Non-revenue water ≈ 35% of supply ≈ 910 MLD lost every day.
//  • Source mix (MGD): Krishna 272, Godavari 163, Singur 69, Manjira 39,
//    Osman Sagar 23.7, Himayat Sagar 13.6.
//  • CPHEEO / AMRUT norm: 135 LPCD, NRW benchmark < 20%.
//  • HMWSSB domestic tariff slabs ₹10–40/KL (+35% sewerage cess);
//    eligible metered homes get first 20 KL/month free.
//
// PILOT DMA FIGURES BELOW ARE A MODELLED PILOT, NOT HMWSSB RECORDS:
// HMWSSB does not publish DMA-level telemetry. The 8 pilot DMAs use real
// Hyderabad localities and coordinates, with connection counts, pipe ages and
// loss rates modelled so the pilot aggregate is consistent with the real city
// numbers above. Anything modelled is labelled as such in the UI.
// ─────────────────────────────────────────────────────────────────────────────

export const CITY = {
  name: 'Hyderabad',
  utility: 'HMWSSB',
  utilityFull: 'Hyderabad Metropolitan Water Supply & Sewerage Board',
  supplyMLD: 2613,          // HMWSSB daily withdrawal, 7-day avg (Dec 2026)
  supplyMGD: 575,
  demandMGD: 675,           // mid-point of reported 650–700 MGD demand
  nrwPct: 35,               // reported NRW estimate
  nrwMLD: 910,              // 35% of ~2,600 MLD
  nrwTargetPct: 15,         // recovery scenario: saves ~520 MLD
  recoveredMLD: 520,
  peopleEquivalent: '39 lakh', // people served by 520 MLD at 135 LPCD
  lpcdNorm: 135,            // CPHEEO / AMRUT service-level benchmark
  lpcdSupplied: 200,        // reported gross supply per capita
  connections: 1459608,     // consumers in CURE area (reported)
  tariffNote: '₹10–40/KL domestic slabs + 35% sewerage cess; first 20 KL/month free for eligible metered homes',
  centre: [17.4065, 78.4772] as [number, number],
};

export const SOURCES = [
  { id: 'SRC-KRISHNA', name: 'Krishna (Akkampally)', river: 'Krishna Ph I–III', mgd: 272, mld: 1237, lat: 17.185, lng: 78.675, note: 'Nagarjuna Sagar water via Akkampally balancing reservoir, enters from the south-east' },
  { id: 'SRC-GODAVARI', name: 'Godavari (Yellampally)', river: 'Godavari Ph I', mgd: 163, mld: 741, lat: 17.565, lng: 78.545, note: 'Yellampally barrage water, enters from the north via Alwal' },
  { id: 'SRC-SINGUR', name: 'Singur', river: 'Manjira', mgd: 69, mld: 314, lat: 17.683, lng: 78.045, note: 'Supplies northern and western Hyderabad' },
  { id: 'SRC-MANJIRA', name: 'Manjira', river: 'Manjira', mgd: 39, mld: 177, lat: 17.565, lng: 78.155, note: 'Supplies northern and western Hyderabad' },
  { id: 'SRC-OSMAN', name: 'Osman Sagar', river: 'Musi', mgd: 23.74, mld: 108, lat: 17.374, lng: 78.299, note: 'Historic twin reservoir on the Musi, west of the city (3.52 TMC full)' },
  { id: 'SRC-HIMAYAT', name: 'Himayat Sagar', river: 'Esi / Musi', mgd: 13.6, mld: 62, lat: 17.318, lng: 78.358, note: 'Twin reservoir south-west of the city (2.52 TMC full)' },
];

export type Dma = {
  id: string; name: string; area: string; lat: number; lng: number;
  households: number; vulnerability: number; pipes_km: number;
  nrw: number; status: 'CRITICAL' | 'WARNING' | 'NORMAL';
  pipeAge: number; dominantMaterial: string; supplyMLD: number;
};

// Pilot DMAs: real localities/coords; modelled connection & loss figures.
// supplyMLD = households × 4.2 persons × ~150 LPCD gross supply.
export const DMAS: Dma[] = [
  { id: 'Z-001', name: 'HITEC City–Madhapur', area: 'Cyberabad west', lat: 17.4483, lng: 78.3915, households: 12400, vulnerability: 0.25, pipes_km: 48.2, nrw: 24.5, status: 'WARNING', pipeAge: 14, dominantMaterial: 'Ductile Iron', supplyMLD: 7.8 },
  { id: 'Z-002', name: 'Gachibowli–Financial District', area: 'Cyberabad west', lat: 17.4401, lng: 78.3489, households: 18700, vulnerability: 0.15, pipes_km: 72.5, nrw: 18.9, status: 'NORMAL', pipeAge: 9, dominantMaterial: 'HDPE / DI', supplyMLD: 11.8 },
  { id: 'Z-003', name: 'Old City–Charminar', area: 'South / heritage core', lat: 17.3616, lng: 78.4747, households: 9800, vulnerability: 0.85, pipes_km: 38.1, nrw: 44.6, status: 'CRITICAL', pipeAge: 62, dominantMaterial: 'Pit Cast Iron', supplyMLD: 6.2 },
  { id: 'Z-004', name: 'Kukatpally–KPHB', area: 'North-west', lat: 17.4849, lng: 78.4138, households: 15200, vulnerability: 0.4, pipes_km: 61.8, nrw: 31.2, status: 'WARNING', pipeAge: 27, dominantMaterial: 'Cast Iron', supplyMLD: 9.6 },
  { id: 'Z-005', name: 'Secunderabad', area: 'North / cantonment edge', lat: 17.4399, lng: 78.4983, households: 11100, vulnerability: 0.5, pipes_km: 44.3, nrw: 36.4, status: 'CRITICAL', pipeAge: 48, dominantMaterial: 'Cast Iron', supplyMLD: 7.0 },
  { id: 'Z-006', name: 'LB Nagar–Dilsukhnagar', area: 'South-east', lat: 17.3457, lng: 78.5522, households: 22000, vulnerability: 0.45, pipes_km: 88.0, nrw: 27.8, status: 'WARNING', pipeAge: 22, dominantMaterial: 'Ductile Iron', supplyMLD: 13.9 },
  { id: 'Z-007', name: 'Malakpet–Yakutpura', area: 'South-central', lat: 17.3770, lng: 78.5090, households: 8900, vulnerability: 0.75, pipes_km: 35.6, nrw: 41.3, status: 'CRITICAL', pipeAge: 55, dominantMaterial: 'Pit Cast Iron / AC', supplyMLD: 5.6 },
  { id: 'Z-008', name: 'Uppal–Tarnaka', area: 'East', lat: 17.4056, lng: 78.5591, households: 16500, vulnerability: 0.35, pipes_km: 66.0, nrw: 29.6, status: 'WARNING', pipeAge: 31, dominantMaterial: 'Cast Iron / DI', supplyMLD: 10.4 },
];

export const PILOT = {
  households: DMAS.reduce((s, z) => s + z.households, 0),
  supplyMLD: Math.round(DMAS.reduce((s, z) => s + z.supplyMLD, 0) * 10) / 10,
  pipesKm: Math.round(DMAS.reduce((s, z) => s + z.pipes_km, 0) * 10) / 10,
  get lossMLD() { return Math.round(DMAS.reduce((s, z) => s + (z.supplyMLD * z.nrw) / 100, 0) * 10) / 10; },
  get nrwPct() { return Math.round((this.lossMLD / this.supplyMLD) * 1000) / 10; },
};

export type Pipe = {
  id: string; name: string; from: string; to: string;
  waypoints: [number, number][];
  diameter: number; material: string; age: number;
  risk: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  flowLps: number; pressureBar: number; hasLeak: boolean; leakRateLpm?: number;
  road: string;
};

// Trunk / feeder mains drawn along real Hyderabad arterial corridors.
// Geometry follows the road corridor; exact buried alignment is not public,
// so these are corridor-accurate, not survey-accurate (labelled in UI).
export const PIPES: Pipe[] = [
  { id: 'P-101', name: 'Gachibowli – HITEC City feeder', road: 'Old Mumbai Hwy / Kondapur Rd', from: 'Z-002', to: 'Z-001',
    waypoints: [[17.4401,78.3489],[17.4435,78.3630],[17.4500,78.3740],[17.4520,78.3830],[17.4483,78.3915]],
    diameter: 600, material: 'Ductile Iron', age: 11, risk: 'LOW', flowLps: 118, pressureBar: 3.4, hasLeak: false },
  { id: 'P-102', name: 'HITEC City – Kukatpally feeder', road: 'Madhapur – JNTU Rd', from: 'Z-001', to: 'Z-004',
    waypoints: [[17.4483,78.3915],[17.4620,78.3930],[17.4750,78.3980],[17.4860,78.4050],[17.4849,78.4138]],
    diameter: 500, material: 'Ductile Iron', age: 16, risk: 'MEDIUM', flowLps: 96, pressureBar: 3.1, hasLeak: false },
  { id: 'P-103', name: 'Charminar – Malakpet old-city main', road: 'Charminar – Dabeerpura – Yakutpura', from: 'Z-003', to: 'Z-007',
    waypoints: [[17.3616,78.4747],[17.3640,78.4840],[17.3690,78.4930],[17.3730,78.5010],[17.3770,78.5090]],
    diameter: 300, material: 'Pit Cast Iron', age: 62, risk: 'CRITICAL', flowLps: 54, pressureBar: 1.8, hasLeak: true, leakRateLpm: 640 },
  { id: 'P-104', name: 'Malakpet – LB Nagar main', road: 'NH-65 / Dilsukhnagar corridor', from: 'Z-007', to: 'Z-006',
    waypoints: [[17.3770,78.5090],[17.3720,78.5220],[17.3640,78.5330],[17.3540,78.5440],[17.3457,78.5522]],
    diameter: 450, material: 'Cast Iron', age: 38, risk: 'HIGH', flowLps: 88, pressureBar: 2.4, hasLeak: true, leakRateLpm: 380 },
  { id: 'P-105', name: 'Secunderabad – Uppal feeder', road: 'Tarnaka – Habsiguda – Uppal Rd', from: 'Z-005', to: 'Z-008',
    waypoints: [[17.4399,78.4983],[17.4340,78.5140],[17.4270,78.5290],[17.4180,78.5440],[17.4056,78.5591]],
    diameter: 500, material: 'Cast Iron', age: 34, risk: 'HIGH', flowLps: 92, pressureBar: 2.6, hasLeak: false },
  { id: 'P-106', name: 'Kukatpally – Secunderabad cross-link', road: 'Balanagar – Begumpet – Paradise', from: 'Z-004', to: 'Z-005',
    waypoints: [[17.4849,78.4138],[17.4760,78.4380],[17.4620,78.4560],[17.4490,78.4730],[17.4399,78.4983]],
    diameter: 600, material: 'Ductile Iron', age: 19, risk: 'MEDIUM', flowLps: 124, pressureBar: 3.2, hasLeak: false },
  { id: 'P-107', name: 'HITEC City – Old City ring main', road: 'Jubilee Hills – Banjara Hills – Nampally', from: 'Z-001', to: 'Z-003',
    waypoints: [[17.4483,78.3915],[17.4330,78.4070],[17.4180,78.4300],[17.4050,78.4520],[17.3920,78.4670],[17.3760,78.4720],[17.3616,78.4747]],
    diameter: 700, material: 'Mild Steel / DI', age: 21, risk: 'MEDIUM', flowLps: 156, pressureBar: 3.6, hasLeak: false },
  { id: 'P-108', name: 'Secunderabad – Malakpet link', road: 'Kachiguda – Amberpet corridor', from: 'Z-005', to: 'Z-007',
    waypoints: [[17.4399,78.4983],[17.4210,78.4970],[17.4030,78.5000],[17.3890,78.5040],[17.3770,78.5090]],
    diameter: 400, material: 'Cast Iron', age: 44, risk: 'HIGH', flowLps: 71, pressureBar: 2.3, hasLeak: false },
  { id: 'P-109', name: 'Uppal – LB Nagar eastern link', road: 'Nagole – Bandlaguda corridor', from: 'Z-008', to: 'Z-006',
    waypoints: [[17.4056,78.5591],[17.3900,78.5610],[17.3720,78.5590],[17.3570,78.5560],[17.3457,78.5522]],
    diameter: 450, material: 'Ductile Iron', age: 17, risk: 'LOW', flowLps: 84, pressureBar: 3.0, hasLeak: false },
  { id: 'P-110', name: 'Gachibowli – Old City southern main', road: 'Tolichowki – Mehdipatnam – Lakdikapul', from: 'Z-002', to: 'Z-003',
    waypoints: [[17.4401,78.3489],[17.4230,78.3780],[17.4050,78.4050],[17.3960,78.4300],[17.3890,78.4520],[17.3760,78.4660],[17.3616,78.4747]],
    diameter: 650, material: 'Mild Steel / DI', age: 24, risk: 'MEDIUM', flowLps: 142, pressureBar: 3.5, hasLeak: false },
  { id: 'P-111', name: 'Osman Sagar – Gachibowli raw-water main', road: 'Gandipet – Kokapet corridor', from: 'SRC-OSMAN', to: 'Z-002',
    waypoints: [[17.3740,78.2990],[17.3950,78.3150],[17.4150,78.3300],[17.4401,78.3489]],
    diameter: 900, material: 'Mild Steel', age: 40, risk: 'MEDIUM', flowLps: 210, pressureBar: 4.1, hasLeak: false },
  { id: 'P-112', name: 'Krishna trunk – LB Nagar entry', road: 'Akkampally – Hayathnagar corridor', from: 'SRC-KRISHNA', to: 'Z-006',
    waypoints: [[17.2700,78.6200],[17.3100,78.5900],[17.3300,78.5700],[17.3457,78.5522]],
    diameter: 1200, material: 'Mild Steel', age: 18, risk: 'LOW', flowLps: 480, pressureBar: 4.6, hasLeak: false },
  { id: 'P-113', name: 'Godavari trunk – Secunderabad entry', road: 'Alwal – Bowenpally corridor', from: 'SRC-GODAVARI', to: 'Z-005',
    waypoints: [[17.5100,78.5200],[17.4850,78.5120],[17.4620,78.5050],[17.4399,78.4983]],
    diameter: 1100, material: 'Mild Steel', age: 12, risk: 'LOW', flowLps: 390, pressureBar: 4.4, hasLeak: false },
];

// Irregular DMA service polygons (approx. locality extents, not squares).
export const DMA_POLYGONS: Record<string, [number, number][]> = {
  'Z-001': [[17.462,78.378],[17.460,78.400],[17.452,78.412],[17.438,78.405],[17.436,78.385],[17.446,78.374]],
  'Z-002': [[17.456,78.328],[17.452,78.356],[17.442,78.368],[17.428,78.360],[17.424,78.336],[17.438,78.324]],
  'Z-003': [[17.376,78.458],[17.374,78.482],[17.364,78.492],[17.348,78.486],[17.346,78.464],[17.356,78.452]],
  'Z-004': [[17.502,78.398],[17.498,78.424],[17.486,78.434],[17.470,78.426],[17.468,78.402],[17.482,78.392]],
  'Z-005': [[17.456,78.480],[17.452,78.508],[17.440,78.518],[17.426,78.508],[17.428,78.484],[17.440,78.474]],
  'Z-006': [[17.362,78.534],[17.358,78.564],[17.344,78.574],[17.330,78.560],[17.332,78.538],[17.346,78.528]],
  'Z-007': [[17.390,78.494],[17.388,78.520],[17.376,78.528],[17.364,78.518],[17.364,78.496],[17.376,78.488]],
  'Z-008': [[17.422,78.542],[17.418,78.572],[17.404,78.580],[17.390,78.566],[17.392,78.544],[17.406,78.536]],
};

// Musi river + Hussain Sagar reference geometry (approx. real course)
export const MUSI: [number, number][] = [
  [17.374,78.299],[17.370,78.360],[17.385,78.420],[17.390,78.460],[17.375,78.485],
  [17.368,78.515],[17.360,78.555],[17.355,78.600],[17.350,78.660],
];
export const HUSSAIN_SAGAR: [number, number][] = [
  [17.432,78.462],[17.436,78.478],[17.428,78.490],[17.418,78.486],[17.416,78.470],[17.424,78.460],
];

export const DATA_SOURCES = [
  { label: 'HMWSSB supply >2,600 MLD, ~35% NRW ≈ 910 MLD, 520 MLD recovery scenario', source: 'Telangana Today opinion citing HMWSSB figures (2026)', url: 'https://telanganatoday.com/opinion-hyderabads-missing-water-a-crisis-of-management-not-rainfall' },
  { label: 'Source mix 575 MGD (Krishna 272 / Godavari 163 / Singur 69 / Manjira 39 / Osman 23.7 / Himayat 13.6), demand 650–700 MGD', source: 'The New Indian Express explainer (Dec 2026)', url: 'https://www.newindianexpress.com/explainers/2026/Dec/04/why-hyderabad-faces-a-looming-water-shortage' },
  { label: 'Daily withdrawal 2,613 MLD; reservoir storage (Osman 3.52 TMC, Himayat 2.52 TMC)', source: 'Hyderabad Urban Observatory — HMWSSB daily reservoir levels', url: 'https://hyderabad.urbanobservatory.in/live/reservoirs/' },
  { label: '135 LPCD norm, NRW benchmark 20%', source: 'MoUD Service Level Benchmarking / CPHEEO, via IWA Water Supply journal', url: 'https://iwaponline.com/ws/article/23/5/1917/94445' },
  { label: 'Domestic tariff ₹10–40/KL, 20 KL free scheme', source: 'HMWSSB tariff schedule summaries', url: 'https://www.nobroker.in/blog/hmwssb-water-bill-payment/' },
  { label: 'BattLeDIM L-Town leak benchmark (782 junctions, 905 pipes, 33 pressure sensors)', source: 'BattLeDIM 2020 competition dataset', url: 'https://zenodo.org/records/3900989/files/UNIFE.pdf' },
];

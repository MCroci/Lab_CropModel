// Controllo della calibrazione con i valori predefiniti dell'app.
// npx esbuild scripts/check_calibration.ts --bundle --platform=node --format=esm --log-level=error | node --input-type=module
import { biomassRMSE, makeWeather, simulateCropAndWater } from '../services/cropModel';
import type { CropParams, SoilParams } from '../types';

const crop = { Tbase: 8, tuHAR: 1400, LAI0: 0.02, LAIMX: 5, ALPHA: 0.02, SENRATE: 0.02, frEMR: 0.05, frBLS: 0.65, KPAR: 0.6,
  RUE: 2.5, TBRUE: 8, TP1RUE: 18, TP2RUE: 28, TCRUE: 40, B0: 0, Tmean: 18 } as CropParams;
const soil = { W0: 120, W_wp: 60, W_fc: 160, W_sat: 250, ET0: 4, alpha: 0.25, beta: 0.2, gamma: 0.15, inf_cap: 25,
  LAI_full_cover: 3, soil_depth: 30, CN: 70, initial_soc: 50, clay_percent: 25 } as SoilParams;
const GRID: Record<string, number[]> = {
  RUE: Array.from({ length: 38 }, (_, i) => 0.8 + i * 0.1),
  tuHAR: Array.from({ length: 25 }, (_, i) => 900 + i * 50),
};
const N = 200;

const check = (ok: boolean, msg: string) => { if (!ok) throw new Error(msg); };
check(biomassRMSE([{ B: 1 }, { B: 5 }] as never, [{ B_obs: 1 }, { B_obs: 5 }, { B_obs: 5 }]) === 0, 'biomassa costante dopo la maturazione');

for (const par of ['RUE', 'tuHAR']) for (const sigma of [0, 50, 150, 400]) {
  const best: number[] = [], err: number[] = [];
  for (let r = 0; r < N; r++) {
    const w = makeWeather({ n_days: 365, tmean: 18, tamp: 8, srad: 18, rain_mean: 2 });
    const run = (v?: number) => simulateCropAndWater(w, v === undefined ? crop : { ...crop, [par]: v }, soil, 1).crop;
    const obs = run().map(s => ({ B_obs: Math.max(0, s.B + sigma * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())) }));
    const e = GRID[par].map(v => biomassRMSE(run(v), obs));
    const i = e.indexOf(Math.min(...e));
    best.push(GRID[par][i]); err.push(e[i]);
  }
  best.sort((a, b) => a - b);
  const q = (p: number) => +best[Math.floor(p * (N - 1))].toFixed(2);
  console.log(par, 'rumore', sigma, '| 5%', q(0.05), 'mediana', q(0.5), '95%', q(0.95), '| al bordo', best.filter(v => v === GRID[par][0]).length, '| RMSE', Math.round(err.reduce((a, b) => a + b) / N));
  const vero = crop[par as 'RUE' | 'tuHAR'] as number;
  if (sigma === 0) check(Math.abs(q(0) - vero) < 1e-6 && Math.abs(q(1) - vero) < 1e-6, `${par}: senza rumore deve tornare il valore vero`);
}

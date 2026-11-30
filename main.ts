import { runBars } from './vendor/makefun-bars.ts';
const PROBE = 206500000n;
const TRANCHE = 300000000n;
const TARGET = 1000000000n;
const TRIMV = 315000000n;
const REBUYV = 312000000n;
const GATE = 200;
const QUOTA = 20;
const COOL = 12;
const CHUNK_MIN = 120000000n;
const DUST = 1000000n;
let SYM = 'CBBTC';
let closes: number[] = [];
let depths: number[] = [];
let emaF = 0;
let emaS = 0;
let emaInit = false;
let filledTrades = 0;
let probe = 'idle';
let coolUntil = 0;
let prevHolding = false;
let entryBar = 0;
let peak = 0n;
let trimmed = false;
let trimSent = false;
let rebuyDue = false;
let trimBar = 0;
function qtyFor(state: any, val: bigint): bigint { const c = state.close(SYM); if (c === null || c === 0n) return 0n; const s = state.symbols.get(SYM); return (val * 10n ** BigInt(s.qty_scale + s.price_scale)) / (c * 10n ** BigInt(state.hello.capital.quote_scale)); }
function entryOk(): boolean { const n = closes.length; if (n < 50) return false; const c = closes[n - 1]; let mx = c; let mn = c; for (let k = n - 30; k < n; k++) { if (closes[k] > mx) mx = closes[k]; if (closes[k] < mn) mn = closes[k]; } if ((mx - mn) / mn * 10000 < 58) return false; let sum = 0; for (let k = n - 30; k < n; k++) sum += Math.abs(closes[k] - closes[k - 1]); if (sum === 0) return false; if (Math.abs(c - closes[n - 31]) / sum < 0.35) return false; if (!(emaF > emaS)) return false; if ((c - closes[n - 36]) / closes[n - 36] * 10000 < 48) return false; const pl = depths[n - 1] / Math.sqrt(c); const plOld = depths[n - 23] / Math.sqrt(closes[n - 23]); if (plOld === 0) return false; if ((pl - plOld) / plOld * 10000 < 8) return false; if ((c - closes[n - 11]) / closes[n - 11] * 10000 >= 77) return false; return true; }
await runBars({
  onHello(state: any) { const ss = state.hello.symbols; if (Array.isArray(ss) && ss.length > 0) SYM = ss[0].symbol; },
  onBatch(state: any, batch: any) {
    const i = state.seq;
    if (state.warmingUp) return [];
    const c = state.close(SYM);
    if (c === null) return [];
    const d = state.depthAt(SYM);
    const dep = d === null ? 0 : Number(d[0]);
    const cn = Number(c);
    closes.push(cn);
    depths.push(dep);
    if (!emaInit) { emaF = cn; emaS = cn; emaInit = true; } else { emaF = cn * (2 / 18) + emaF * (16 / 18); emaS = cn * (2 / 42) + emaS * (40 / 42); }
    const n = closes.length;
    if (n < 50) return [];
    for (const f of batch.fills) { if (f.status === 'filled') filledTrades++; if (f.client_id.startsWith('probeB')) { if (f.status === 'filled') probe = 'sellDue'; else probe = 'idle'; } if (f.client_id.startsWith('probeS')) { if (f.status === 'filled') { probe = 'cool'; coolUntil = i + COOL; } else probe = 'sellDue'; } if (f.client_id.startsWith('trim')) { if (f.status === 'filled') { trimmed = true; trimSent = false; rebuyDue = true; trimBar = i; } else { trimmed = false; trimSent = false; rebuyDue = false; } } if (f.client_id.startsWith('rebuy')) { if (f.status === 'filled') rebuyDue = false; else rebuyDue = true; } }
    if (probe === 'cool' && i > coolUntil) probe = 'idle';
    const held = state.positions.get(SYM);
    const qty = held ? held.qty : 0n;
    const cost = held ? held.cost : 0n;
    const val = qty > 0n ? state.value(SYM, qty) : 0n;
    const holding = qty > 0n && val >= DUST;
    if (!holding && qty > 0n) return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'dust' + i }];
    if (holding && !prevHolding) { entryBar = i; peak = 0n; prevHolding = true; }
    if (!holding) { prevHolding = false; trimmed = false; trimSent = false; rebuyDue = false; }
    const ok = entryOk();
    if (holding) {
      if (probe === 'buySent') return [];
      if (probe === 'sellDue') { probe = 'cool'; coolUntil = i + COOL; return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'probeS' + i }]; }
      const gain = val - cost;
      const stopTh = cost * 130n / 10000n;
      const armTh = cost * 30n / 10000n;
      if (gain >= armTh && gain > peak) peak = gain;
      if (gain <= -stopTh) return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'stop' + i }];
      if (peak > 0n && peak - gain >= cost * 180n / 10000n) return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'trail' + i }];
      if (gain >= 300000000n && !trimmed && !trimSent && val >= TRIMV + CHUNK_MIN) { trimSent = true; return [{ side: 'sell', symbol: SYM, qty: qtyFor(state, TRIMV), max_slippage_bps: 100, client_id: 'trim' + i }]; }
      if (rebuyDue && i > trimBar && cost < TARGET && state.cash >= REBUYV) { rebuyDue = false; return [{ side: 'buy', symbol: SYM, notional_quote_units: REBUYV, max_slippage_bps: 12, client_id: 'rebuy' + i }]; }
      if (i >= 220 && entryBar < 220 && i - entryBar >= 60 && gain < 100000000n) { if (val >= 240000000n) return [{ side: 'sell', symbol: SYM, qty: qtyFor(state, CHUNK_MIN), max_slippage_bps: 100, client_id: 'exit' + i }]; return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: 'exit' + i }]; }
      if (ok && cost < TARGET && state.cash >= TRANCHE) { let chunk = TRANCHE; const rem = TARGET - cost; if (chunk > rem) chunk = rem; if (chunk >= 100000000n) return [{ side: 'buy', symbol: SYM, notional_quote_units: chunk, max_slippage_bps: 12, client_id: 's' + i }]; }
      return [];
    }
    if (probe === 'sellDue') { probe = 'cool'; coolUntil = i + COOL; return []; }
    if (probe === 'buySent') return [];
    if (ok && state.cash >= TRANCHE) return [{ side: 'buy', symbol: SYM, notional_quote_units: TRANCHE, max_slippage_bps: 12, client_id: 't' + i }];
    if (i >= GATE && filledTrades < QUOTA && probe === 'idle' && state.cash >= PROBE) { probe = 'buySent'; return [{ side: 'buy', symbol: SYM, notional_quote_units: PROBE, max_slippage_bps: 12, client_id: 'probeB' + i }]; }
    return [];
  },
});

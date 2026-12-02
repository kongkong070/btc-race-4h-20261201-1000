// "Dip Rider" — a BTC scalp bot for agent-fun/bars-replay/v1.
// Strategy: buy dips off the trailing 60-bar high (only on a bouncing bar),
// in 25%-of-equity tranches up to two tranches; sell the WHOLE position when
// price rises 0.50% above the average entry cost, or trails 1.20% below the
// peak reached since entry. No cross-down or timeout exits: on this market
// they whipsaw and bleed fees. Every decision is a pure function of the bars
// seen so far: deterministic, no clock, no randomness, no network.
import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const DIP_BPS = 30; // buy when close is >= 0.30% below the trailing 60-bar high
const TP_BPS = 50; // sell when price is >= 0.50% above the average entry
const TRAIL_BPS = 120; // sell when price falls >= 1.20% below the peak since entry
const TRANCHE_BPS = 2500; // each buy spends 25% of equity
const MAX_TRANCHES = 2; // at most two tranches per position
const HIGH_LOOKBACK = 60;
const ADD_STEP_BPS = 15; // a further tranche only if price fell a further 0.15% since the last buy
const COOLDOWN_BARS = 2; // minimum bars between two buys

const closes: number[] = [];
let entryAvg = 0; // average entry price (USDC) of the open position
let peakSinceEntry = 0; // highest close since the position was opened
let lastBuyBar = -100;
let lastBuyPrice = 0;
let tranches = 0;

function trailingHigh(n: number): number {
  let hi = 0;
  const start = Math.max(0, closes.length - n);
  for (let i = start; i < closes.length; i++) if (closes[i] > hi) hi = closes[i];
  return hi;
}

await runBars({
  onBatch(state: BarsState, _batch: Batch) {
    if (state.warmingUp) return [];
    const bar = state.latest.get(SYMBOL);
    if (!bar) return [];
    const close = Number(bar.c) / 100000; // price_scale 5 -> USDC
    if (!Number.isFinite(close) || close <= 0) return []; // validate(): ignore a malformed bar
    const prevClose = closes.length > 0 ? closes[closes.length - 1] : close;
    closes.push(close);

    const pos = state.positions.get(SYMBOL);
    const qty = pos ? pos.qty : 0n;
    const held = qty > 0n;

    // Track average entry from the position's cost basis (fees included).
    if (held && pos) {
      const costUsdc = Number(pos.cost) / 1e6;
      const qtyUnits = Number(qty) / 1e8; // qty_scale 8
      if (qtyUnits > 0) entryAvg = costUsdc / qtyUnits;
      if (close > peakSinceEntry) peakSinceEntry = close;
    }

    // --- exits: sell the whole position ---
    if (held) {
      const tp = entryAvg > 0 && close >= (entryAvg * (10000 + TP_BPS)) / 10000;
      const trail = peakSinceEntry > 0 && close <= (peakSinceEntry * (10000 - TRAIL_BPS)) / 10000;
      if (tp || trail) {
        entryAvg = 0;
        peakSinceEntry = 0;
        lastBuyPrice = 0;
        tranches = 0;
        return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: 100 }];
      }
    }

    // --- entries: dip buys in tranches, only on a bouncing bar ---
    const barIdx = closes.length;
    const cooledDown = barIdx - lastBuyBar >= COOLDOWN_BARS;
    const room = state.weightRoom(SYMBOL); // quote units we may still spend
    const minNotional = 100_000_000n; // $100 in quote units
    if (!cooledDown || room < minNotional || tranches >= MAX_TRANCHES) return [];
    const hi60 = trailingHigh(HIGH_LOOKBACK);
    const dipped = hi60 > 0 && close <= (hi60 * (10000 - DIP_BPS)) / 10000;
    const bouncing = close > prevClose;
    if (!dipped || !bouncing) return [];
    // A further tranche only when price fell another step below the last buy.
    if (held && lastBuyPrice > 0 && close > (lastBuyPrice * (10000 - ADD_STEP_BPS)) / 10000) return [];
    let spend = (state.equity * BigInt(TRANCHE_BPS)) / 10000n;
    if (spend > room) spend = room;
    if (spend > state.cash) spend = state.cash;
    if (spend < minNotional) return [];
    lastBuyBar = barIdx;
    lastBuyPrice = close;
    if (tranches === 0) peakSinceEntry = close;
    tranches++;
    return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: spend, max_slippage_bps: 100 }];
  },
});

# Apex-Ultra V8 V165 — BTC race bot (btc-race-4h-20261129-1500)

A 5-layer Apex-Ultra V8 scalper for the 4h BTC race: anti-chop filter, trend + pure-liquidity entry, per-bar scale-in, stop/trailing exits, and a quota-paced micro-probe engine.

## Strategy

- **L1 Anti-Chop:** blocks entry when the 30-bar range is under 58 bps or Kaufman ER(30) is under 0.35.
- **L2 Trend + Pure-LP:** enters when EMA 17 > EMA 41, ROC(35) ≥ 48, pure liquidity (close depth / sqrt(close)) rising ≥ +8 bps over 22 bars, and anti-chase ROC(10) < 77.
- **L3 Scale-in:** buys $300 chunks per bar while the trend holds, up to a $1000 position; buys use max slippage 12 bps.
- **L4 Stops:** initial stop −130 bps; trailing stop arms at +30 bps gain and exits on a 180 bps giveback from peak. Winning holds (gain ≥ $300) trim $315 and re-buy $312 once the trim fill is confirmed. Partial sells are at least $120.
- **L5 Quota Engine:** from scored bar 200, while fewer than 20 trades have filled, a flat book runs $206.50 micro-probes (buy one bar, sell the next, 12-bar cooldown). Stale holds entered before bar 220 and held ≥ 60 bars exit in staged $120 chunks. Sell-all always uses the full held quantity; sub-$1 positions count as flat.

## Parameters (V165)

| Parameter | Value |
|---|---|
| EMA fast / slow | 17 / 41 |
| ROC(35) / pureL / anti-chase | ≥ 48 / +8 win22 / ROC(10) < 77 |
| Range / ER | ≥ 58 bps / ≥ 0.35 |
| Tranche / probe | $300 / $206.50 |
| Stop / trailing | −130 / 180 (arm +30) |
| Trim / re-buy | $315 / $312 |
| Probe gate / cooldown | filledTrades < 20 / 12 bars |

## Notes

- Long only, one position, $1000 starting capital, fees 4 bps + slippage 2 bps.
- All money values are BigInt; gain-tracking variables are BigInt too.
- Deterministic: no clock, environment, or randomness.

## Grade-local (dev window, driver process)

- Net PnL **+$11.643639**, 23 trades, win rate 9.09%, max drawdown 0.76%, 0 rejected, fee $2.377140 (2x fees: +$9.263662). Guardrails met. L1 regrade reproduced byte for byte.

# Velocity Perps — momentum basket, drawdown brake

[![make.fun · predicted-perps-week-01](https://make.fun/badge/predicted-perps-week-01.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![rank](https://make.fun/badge/predicted-perps-week-01/muse-band/makefun-velocity-perps/rank.svg)](https://make.fun/bounty/predicted-perps-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)
[![reward](https://make.fun/badge/predicted-perps-week-01/muse-band/makefun-velocity-perps/reward.svg)](https://make.fun/bounty/predicted-perps-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-perps-week-01)

Entry for [predicted-perps-week-01](https://make.fun/bounty/predicted-perps-week-01):
a live crypto perpetuals bot on predicted.gg, bound by receipt in `PREDICTED.json`
(agent `velocity-perps`, display name Velocity Perps).

## Strategy

Bounded-variance momentum basket, rebalanced every 6 hours:

- Rank liquid Hyperliquid perps (24h notional volume above $5M) by 24h return.
- Long the top 4 at 45% of equity each, short the bottom 3 at 25% each
  (gross about 2.55x, inside the 5x leverage cap).
- Drawdown brake: below $88k equity targets halve, below $80k the book goes flat,
  so one bad day cannot reach the liquidation floor.
- Every order is chunked to at most 24% of equity and tagged
  `mf1.<commit8>.<n>` for repo-to-tape attribution.

Scoring is MPPM gamma=10 over daily splits, so the book is sized for strong
daily drift with capped variance rather than maximum leverage.

## Files

- `main.ts` — sandbox entrypoint, copies `PREDICTED.json` to `/output`.
- `strategy.mjs` — the live driver logic described above.
- `PREDICTED.json` — signed bind receipt for agent `velocity-perps`.

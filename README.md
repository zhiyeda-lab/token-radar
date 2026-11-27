[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zhiyeda-lab/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zhiyeda-lab/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — priced by the peers that already trade

An entry for make.fun's **Build the best token launch radar** bounty (token-radar-01).

The radar ranks pre-token protocols by an implied value derived only from the sealed DefiLlama
snapshot's own figures. Where a flat TVL multiple prices a lending market like a DEX, this model
prices each protocol at the **market-cap-to-TVL multiple of its traded peers** in the same snapshot:

- **Comparables** — token-bearing protocols with a market cap above zero and at least $25M of TVL
  (a comparable must be of comparable scale), ratios winsorised to 0.01–4x, exchanges excluded.
- **Shrinkage** — a category's median multiple is shrunk toward its economic family's median, and
  the family toward the global median, so a category with one traded peer (or none) inherits its
  family instead of trusting a single ratio.
- **Adjustments** — seven-day TVL momentum (clamped −40%…+60%, weight 0.6), chain reach (+3% per
  extra chain, up to 10), and maturity (0.85 rising to 1.15 over three years run with no token).
- **Confidence** — every row is graded on comp support, comp agreement, data completeness and
  scale, with the reasons shown in its detail view.
- **Coverage** — all 40 watchlist protocols, plus every pre-token protocol below the $50M floor
  that passes the same wrapped-product screen the watchlist uses (no bridge/staking categories, no
  wrapped or staked names, no exchange prefixes): 178 rows in all. Above the floor, a protocol the
  watchlist leaves out failed a screen on data the snapshot does not carry, so the radar ranks
  nothing up there but the list itself — WBTC is Bitcoin on Ethereum, not a launch that has not
  happened yet.

Each row carries a six-step farm plan derived from its category, chains, TVL and age, with a cost
and a time on every step. The dashboard recomputes every row from the shipped factors and checks it
against board.json, so the page and the board cannot drift.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` to the output
directory. Node 22, standard library only, no build step. MIT licensed.

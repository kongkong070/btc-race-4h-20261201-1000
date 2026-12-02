# Dip Rider — BTC scalp race bot

A 4-hour paper-trading bot for Coinbase Wrapped BTC (cbBTC/USDC) on 1-minute bars.

Strategy: buy dips off the trailing 60-bar high (only on a bouncing bar), in 25%-of-equity tranches up to two tranches; sell the whole position at +0.50% above the average entry cost, or on a 1.20% trailing stop below the peak since entry. No cross-down or timeout exits — they whipsaw and bleed fees on this market.

Grade-local (kit's own harness, driver process, 2 executions): net PnL **+$9.14** on the 24h dev window, 42 trades, win rate 80%, max drawdown 1.20%, 0 rejected, guardrails met, L1 regrade reproduced byte for byte. Buy-and-hold on the same window: +$26.43 gross (1 trade, under the bar); house ema-cross: negative.

[![Bounty](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)
[![Rank](https://make.fun/badge/btc-race-4h-20261201-1000/kongkong070/btc-race-4h-20261201-1000/rank.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)
[![Reward](https://make.fun/badge/btc-race-4h-20261201-1000/kongkong070/btc-race-4h-20261201-1000/reward.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000)

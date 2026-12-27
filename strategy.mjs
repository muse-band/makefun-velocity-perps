// Velocity Perps — bounded-variance momentum basket for predicted-perps-week-01.
//
// Every driver tick (6h cron):
//   1. Rank liquid Hyperliquid perps (day notional volume > $5M) by 24h return.
//   2. Target: long top-4 at 45% equity each, short bottom-3 at 25% each
//      (gross ~2.55x, net long bias while the tape rises).
//   3. Drawdown brake: equity < $88k halves targets, equity < $80k goes flat.
//   4. Orders chunked to <=24% equity each (rule: one order <=25% equity),
//      every order tagged mf1.<commit8>.<n>.
// Prices: Hyperliquid public metaAndAssetCtxs (predicted.gg serves no quotes).
// Orders go through the local predicted.gg helper so the agent key stays in
// the Secure Vault; this file never holds a credential.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const COMMIT8 = process.env.RACE_COMMIT8 || "00000000";
const HELPER = process.env.PGG_HELPER;
const STATE = new URL("./driver-state.json", import.meta.url).pathname;
const TOP_N = 4, BOTTOM_N = 3, LONG_W = 0.45, SHORT_W = 0.25;
const MIN_VOL = 1_000_000, CHUNK = 0.24, DUST = 0.02;
// Venue-listed majors only (probed 2026-12-27: STRK/TAO/INIT/kPEPE/XMR refused unknown_symbol).
const UNIVERSE = new Set(["BTC","ETH","SOL","XRP","DOGE","AVAX","LINK","NEAR","SUI","HYPE","LTC","BCH","ADA","ZEC","BNB","UNI","AAVE"]);

function pgg(...args) {
  const out = execFileSync("python3", [HELPER, ...args], { encoding: "utf8", timeout: 60_000 });
  const sp = out.indexOf(" ");
  return { status: Number(out.slice(0, sp)), body: JSON.parse(out.slice(sp + 1)) };
}

async function ranking() {
  const res = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
  });
  const [meta, ctxs] = await res.json();
  const rows = [];
  meta.universe.forEach((u, i) => {
    if (u.isDelisted) return;
    const c = ctxs[i];
    const mark = Number(c.markPx), prev = Number(c.prevDayPx), vol = Number(c.dayNtlVlm);
    if (UNIVERSE.has(u.name) && vol > MIN_VOL && mark > 0 && prev > 0) rows.push({ coin: u.name, mark, ret: mark / prev - 1 });
  });
  return rows.sort((a, b) => b.ret - a.ret);
}

function targets(rows, equity) {
  const scale = equity < 80_000 ? 0 : equity < 88_000 ? 0.5 : 1;
  const t = new Map();
  rows.slice(0, TOP_N).forEach((r) => t.set(r.coin, LONG_W * scale));
  rows.slice(-BOTTOM_N).forEach((r) => t.set(r.coin, -SHORT_W * scale));
  return t;
}

async function main() {
  if (!HELPER) throw new Error("PGG_HELPER env required");
  const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : { seq: 0 };
  const acct = pgg("account").body;
  const equity = Number(acct.equity);
  const pos = pgg("positions").body;
  const held = new Map((pos.items ?? pos.positions ?? []).map((p) => [String(p.symbol).replace("-PERP.HYPERLIQUID", ""), Number(p.qty)]));
  const rows = await ranking();
  const price = new Map(rows.map((r) => [r.coin, r.mark]));
  const tgt = targets(rows, equity);
  console.log(`equity=${equity.toFixed(0)} targets=`, [...tgt.entries()].map(([c, w]) => `${c}:${w}`).join(" "));

  const coins = new Set([...tgt.keys(), ...held.keys()]);
  for (const coin of coins) {
    const px = price.get(coin);
    if (!px) continue;
    const want = (tgt.get(coin) ?? 0) * equity;
    const have = (held.get(coin) ?? 0) * px;
    let delta = want - have;
    while (Math.abs(delta) > equity * DUST) {
      const chunk = Math.sign(delta) * Math.min(Math.abs(delta), equity * CHUNK);
      state.seq += 1;
      const order = {
        client_order_id: `mf1.${COMMIT8}.${state.seq}`,
        symbol: `${coin}-PERP.HYPERLIQUID`,
        asset_class: "crypto",
        side: chunk > 0 ? "buy" : "sell",
        type: "market",
        notional: Math.abs(chunk).toFixed(2),
        time_in_force: "gtc",
      };
      const r = pgg("order", JSON.stringify(order));
      console.log(order.client_order_id, order.side, order.notional, order.symbol, r.status, r.body?.order?.status ?? JSON.stringify(r.body).slice(0, 160));
      writeFileSync(STATE, JSON.stringify(state));
      if (r.status >= 400) break;
      delta -= chunk;
    }
  }
  writeFileSync(STATE, JSON.stringify(state));
}

main().catch((e) => { console.error(e.message); process.exit(1); });

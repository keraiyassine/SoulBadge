import React, { useCallback, useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { TIER_NAMES, shortAddr } from "../moduleB/badgeUtils.js";

/** Contract events shown in the timeline, with a category and a sentence. */
const KINDS = {
  IssuerAdded: { cat: "roles", text: (a) => `Admin ${shortAddr(a.admin)} granted ISSUER_ROLE to ${shortAddr(a.issuer)}` },
  IssuerRemoved: { cat: "roles", text: (a) => `Admin ${shortAddr(a.admin)} removed issuer ${shortAddr(a.issuer)}` },
  TierThresholdsUpdated: { cat: "roles", text: (a) => `Tier thresholds set to ${a.bronze} / ${a.silver} / ${a.gold} pts` },
  EventRegistered: { cat: "events", text: (a) => `Event #${a.eventId} "${a.name}" registered (${a.pointReward} pts) by ${shortAddr(a.creator)}` },
  EventStatusUpdated: { cat: "events", text: (a) => `Event #${a.eventId} ${a.active ? "activated" : "deactivated"} by ${shortAddr(a.updatedBy)}` },
  PointsAwarded: { cat: "points", text: (a) => `${shortAddr(a.student)} earned ${a.amount} pts for event #${a.eventId}` },
  BatchPointsAwarded: { cat: "points", text: (a) => `Batch: ${a.count} students awarded for event #${a.eventId} by ${shortAddr(a.issuer)}` },
  BadgeIssued: {
    cat: "badges",
    text: (a) =>
      Number(a.kind) === 1
        ? `${shortAddr(a.recipient)} reached ${TIER_NAMES[Number(a.tier)]} tier (badge #${a.badgeId})`
        : `Badge #${a.badgeId} issued to ${shortAddr(a.recipient)} for event #${a.eventId}`,
  },
  BatchBadgesIssued: { cat: "badges", text: (a) => `Batch: ${a.count} certificate badges for event #${a.eventId} by ${shortAddr(a.issuer)}` },
};
const FILTERS = ["all", "roles", "events", "points", "badges"];

/** Read-only, chronological audit trail built from the contract's event logs. */
export default function ActivityTimeline({ refreshKey }) {
  const { readContract, readProvider } = useWeb3();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [who, setWho] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!readContract) return;
    setLoading(true);
    setError("");
    try {
      const logs = (
        await Promise.all(Object.keys(KINDS).map((name) => readContract.queryFilter(readContract.filters[name](), 0, "latest")))
      ).flat();

      // Block timestamps (one request per distinct block).
      const blocks = [...new Set(logs.map((l) => l.blockNumber))];
      const times = Object.fromEntries(
        await Promise.all(blocks.map(async (n) => [n, (await readProvider.getBlock(n))?.timestamp ?? 0]))
      );

      const list = logs
        .map((l) => ({
          key: `${l.transactionHash}-${l.index}`,
          name: l.fragment.name,
          cat: KINDS[l.fragment.name].cat,
          text: KINDS[l.fragment.name].text(l.args),
          // every address in the event, for the wallet filter
          addrs: l.args.filter((v) => typeof v === "string" && ethers.isAddress(v)).map((v) => v.toLowerCase()),
          block: l.blockNumber,
          index: l.index,
          time: times[l.blockNumber],
          tx: l.transactionHash,
        }))
        .sort((a, b) => b.block - a.block || b.index - a.index);
      setItems(list);
    } catch {
      setError("Could not read the event log. Is the local node running and the contract deployed?");
    } finally {
      setLoading(false);
    }
  }, [readContract, readProvider]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  // Live updates: reload when a new block arrives.
  useEffect(() => {
    if (!readProvider) return;
    const onBlock = () => load();
    readProvider.on("block", onBlock);
    return () => { readProvider.off("block", onBlock); };
  }, [readProvider, load]);

  const whoKey = who.trim().toLowerCase();
  const shown = items.filter(
    (i) => (filter === "all" || i.cat === filter) && (!ethers.isAddress(whoKey) || i.addrs.includes(whoKey))
  );

  return (
    <section className="card">
      <div className="ma-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <h3 style={{ margin: 0 }}>On-Chain Activity Log</h3>
        <button className="ma-btn ma-btn-secondary" onClick={load} disabled={loading}>{loading ? "Loading..." : "Refresh"}</button>
      </div>
      <p className="mb-muted">Every entry is a contract event: nobody can edit or delete them, including the admin.</p>

      <div className="ma-row" style={{ flexWrap: "wrap", gap: 8, margin: "10px 0" }}>
        {FILTERS.map((f) => (
          <button key={f} className={`mc-chip ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
        <input className="ma-input" style={{ flex: 1, minWidth: 220 }} value={who} onChange={(e) => setWho(e.target.value)}
          placeholder="Filter by wallet address (0x...)" />
      </div>

      {error && <div className="ma-alert ma-alert-error">{error}</div>}
      {!error && !loading && shown.length === 0 && <p className="mb-muted">No activity yet.</p>}

      <ol className="mc-timeline">
        {shown.map((i) => (
          <li key={i.key} className={`mc-item mc-cat-${i.cat}`}>
            <div className="mc-item-text">{i.text}</div>
            <div className="mb-muted">
              {i.time ? new Date(i.time * 1000).toLocaleString() : ""} · block {i.block} ·{" "}
              <code title={i.tx}>{i.tx.slice(0, 10)}...</code>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

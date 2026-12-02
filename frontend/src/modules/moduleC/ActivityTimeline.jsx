import React, { useCallback, useEffect, useState } from "react";
import { ethers } from "ethers";
import { Activity, Award, CalendarPlus, Coins, Medal, RefreshCw, UserCog } from "lucide-react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Alert, Empty, short } from "../../components/ui.jsx";
import { TIER_NAMES } from "../moduleB/badgeUtils.js";

const KINDS = {
  IssuerAdded: ["roles", UserCog, (a) => `${short(a.issuer)} became an issuer`],
  IssuerRemoved: ["roles", UserCog, (a) => `${short(a.issuer)} is no longer an issuer`],
  TierThresholdsUpdated: ["roles", UserCog, (a) => `Tiers changed to ${a.bronze} / ${a.silver} / ${a.gold} pts`],
  EventRegistered: ["events", CalendarPlus, (a) => `New event "${a.name}" worth ${a.pointReward} pts`],
  EventStatusUpdated: ["events", CalendarPlus, (a) => `Event #${a.eventId} ${a.active ? "opened" : "closed"}`],
  PointsAwarded: ["points", Coins, (a) => `${short(a.student)} earned ${a.amount} pts (event #${a.eventId})`],
  BatchPointsAwarded: ["points", Coins, (a) => `${a.count} students rewarded at once (event #${a.eventId})`],
  BadgeIssued: ["badges", Award, (a) =>
    Number(a.kind) === 1
      ? `${short(a.recipient)} reached ${TIER_NAMES[Number(a.tier)]}`
      : `${short(a.recipient)} received certificate #${a.badgeId}`],
  BatchBadgesIssued: ["badges", Award, (a) => `${a.count} certificates issued at once (event #${a.eventId})`],
};
const FILTERS = ["all", "roles", "events", "points", "badges"];

export default function ActivityTimeline({ refreshKey }) {
  const { readContract, readProvider } = useWeb3();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [wallet, setWallet] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!readContract) return;
    setLoading(true);
    try {
      const logs = (await Promise.all(Object.keys(KINDS).map((n) => readContract.queryFilter(readContract.filters[n]())))).flat();
      const blocks = [...new Set(logs.map((l) => l.blockNumber))];
      const times = Object.fromEntries(await Promise.all(blocks.map(async (n) => [n, (await readProvider.getBlock(n))?.timestamp])));
      setItems(
        logs
          .map((l) => {
            const [cat, icon, text] = KINDS[l.fragment.name];
            return {
              key: `${l.transactionHash}-${l.index}`,
              cat,
              icon: l.fragment.name === "BadgeIssued" && Number(l.args.kind) === 1 ? Medal : icon,
              text: text(l.args),
              addrs: l.args.filter((v) => typeof v === "string" && ethers.isAddress(v)).map((v) => v.toLowerCase()),
              block: l.blockNumber,
              index: l.index,
              time: times[l.blockNumber],
            };
          })
          .sort((a, b) => b.block - a.block || b.index - a.index)
      );
      setError("");
    } catch {
      setError("Could not read the activity from the local node.");
    } finally {
      setLoading(false);
    }
  }, [readContract, readProvider]);

  useEffect(() => { load(); }, [load, refreshKey]);

  useEffect(() => {
    readProvider.on("block", load);
    return () => { readProvider.off("block", load); };
  }, [readProvider, load]);

  const who = wallet.trim().toLowerCase();
  const shown = items.filter((i) => (filter === "all" || i.cat === filter) && (!ethers.isAddress(who) || i.addrs.includes(who)));

  return (
    <section className="card">
      <div className="card-head">
        <h3><Activity size={18} />Activity</h3>
        <button className="icon-btn" onClick={load} title="Refresh"><RefreshCw size={16} className={loading ? "spin" : ""} /></button>
      </div>
      <p className="sub">Everything recorded by the contract. Entries can never be edited or removed.</p>

      <div className="row" style={{ marginBottom: 8 }}>
        <div className="segmented">
          {FILTERS.map((f) => (
            <button key={f} className={filter === f ? "active" : ""} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>
        <input className="input" style={{ flex: 1, minWidth: 200 }} value={wallet} onChange={(e) => setWallet(e.target.value)}
          placeholder="Filter by wallet (0x...)" />
      </div>

      {error && <Alert type="error">{error}</Alert>}
      {!error && !shown.length && !loading && <Empty icon={Activity} title="Nothing here yet" />}

      <ul className="feed">
        {shown.map(({ key, cat, icon: Icon, text, time, block }) => (
          <li key={key}>
            <span className={`feed-icon feed-${cat}`}><Icon size={16} /></span>
            <div>
              <div className="feed-text">{text}</div>
              <div className="feed-meta">
                {time ? new Date(time * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : ""} · block {block}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

import React, { useCallback, useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Note, Panel, short } from "../../components/ui.jsx";
import { TIER_NAMES } from "../moduleB/badgeUtils.js";

const clubName = (id, clubsById) => clubsById[Number(id)]?.name || `Club #${id}`;

const KINDS = {
  ClubRegistered: ["people", (a) => `Club created: ${a.name} (admin ${short(a.clubAdmin)})`],
  ClubAdminUpdated: ["people", (a, clubsById) =>
    a.newAdmin === ethers.ZeroAddress
      ? `${clubName(a.clubId, clubsById)} admin ${short(a.previousAdmin)} removed`
      : `${clubName(a.clubId, clubsById)} admin set to ${short(a.newAdmin)}`],
  ClubStatusUpdated: ["people", (a, clubsById) => `${clubName(a.clubId, clubsById)} ${a.active ? "activated" : "paused"}`],
  IssuerAdded: ["people", (a, clubsById) => `${short(a.issuer)} became an issuer for ${clubName(a.clubId, clubsById)}`],
  IssuerRemoved: ["people", (a, clubsById) => `${short(a.issuer)} removed as issuer from ${clubName(a.clubId, clubsById)}`],
  TierThresholdsUpdated: ["people", (a) => `Tier levels changed to ${a.bronze}, ${a.silver} and ${a.gold}`],
  EventRegistered: ["events", (a, clubsById) => `Event created (${clubName(a.clubId, clubsById)}): ${a.name} (${a.pointReward} points)`],
  EventStatusUpdated: ["events", (a) => `Event #${a.eventId} ${a.active ? "reopened" : "closed"}`],
  PointsAwarded: ["points", (a) => `${short(a.student)} got ${a.amount} points`],
  BatchPointsAwarded: ["points", (a) => `${a.count} students got points in one go`],
  BadgeIssued: ["badges", (a) => Number(a.kind) === 1
    ? `${short(a.recipient)} reached ${TIER_NAMES[Number(a.tier)]}`
    : `${short(a.recipient)} received certificate #${a.badgeId}`],
  BadgeRevoked: ["badges", (a) => `Badge #${a.badgeId} revoked (${a.reason})`],
  BatchBadgesIssued: ["badges", (a) => `${a.count} certificates issued in one go`],
};
const FILTERS = [["all", "All"], ["points", "Points"], ["badges", "Badges"], ["events", "Events"], ["people", "Roles"]];

const dayLabel = (ts) => {
  const d = new Date(ts * 1000);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return "Today";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
};

export default function ActivityTimeline({ clubs = [], refreshKey }) {
  const { readContract, readProvider } = useWeb3();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [wallet, setWallet] = useState("");
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    if (!readContract) return;
    const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));
    try {
      const logs = (await Promise.all(Object.keys(KINDS).map((n) => readContract.queryFilter(readContract.filters[n]())))).flat();
      const blocks = [...new Set(logs.map((l) => l.blockNumber))];
      const times = Object.fromEntries(await Promise.all(blocks.map(async (n) => [n, (await readProvider.getBlock(n))?.timestamp ?? 0])));
      setItems(logs
        .map((l) => {
          const [cat, text] = KINDS[l.fragment.name];
          return {
            key: `${l.transactionHash}-${l.index}`,
            cat,
            text: text(l.args, clubsById),
            addrs: l.args.filter((v) => typeof v === "string" && ethers.isAddress(v)).map((v) => v.toLowerCase()),
            block: l.blockNumber,
            index: l.index,
            time: times[l.blockNumber],
          };
        })
        .sort((a, b) => b.block - a.block || b.index - a.index));
      setError(false);
    } catch {
      setError(true);
    }
  }, [readContract, readProvider, clubs]);

  useEffect(() => { load(); }, [load, refreshKey]);
  useEffect(() => {
    readProvider.on("block", load);
    return () => { readProvider.off("block", load); };
  }, [readProvider, load]);

  const who = wallet.trim().toLowerCase();
  const shown = items.filter((i) => (filter === "all" || i.cat === filter) && (!ethers.isAddress(who) || i.addrs.includes(who)));

  const rows = [];
  let lastDay = "";
  for (const i of shown) {
    const day = dayLabel(i.time);
    if (day !== lastDay) rows.push(<li key={day} className="day">{day}</li>);
    lastDay = day;
    rows.push(
      <li key={i.key} className="item">
        <div className="item-main">{i.text}</div>
        <div className="item-side num">
          {new Date(i.time * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
          <span style={{ color: "var(--line-strong)" }}>·</span>block {i.block}
        </div>
      </li>
    );
  }

  return (
    <Panel
      title="Activity"
      action={
        <div className="filters">
          {FILTERS.map(([id, label]) => (
            <button key={id} className={filter === id ? "active" : ""} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
      }
      flush
    >
      <div className="panel-body" style={{ paddingBottom: 12 }}>
        <input className="input mono" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="Only show one wallet (0x…)" />
        {error && <Note type="error">Could not read the activity from the blockchain.</Note>}
      </div>
      {shown.length === 0 ? <div className="panel-empty">Nothing yet.</div> : <ul className="list" style={{ borderTop: "1px solid var(--line)" }}>{rows}</ul>}
    </Panel>
  );
}

import React, { useEffect, useState } from "react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Address, Avatar, Panel } from "../../components/ui.jsx";

const TIERS = ["No tier yet", "Bronze", "Silver", "Gold"];

export default function StudentPointsDashboard({ thresholds, refreshKey }) {
  const { account, readContract, connectWallet } = useWeb3();
  const [points, setPoints] = useState(0);
  const [tier, setTier] = useState(0);

  useEffect(() => {
    let alive = true;
    if (!readContract || !account) return;
    Promise.all([readContract.balanceOf(account), readContract.getStudentHighestTier(account)])
      .then(([p, t]) => alive && (setPoints(Number(p)), setTier(Number(t))))
      .catch(() => {});
    return () => { alive = false; };
  }, [readContract, account, refreshKey]);

  if (!account) {
    return (
      <Panel>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div>
            <div style={{ fontWeight: 600 }}>Connect your wallet</div>
            <div className="muted small">Your points and badges are tied to your wallet address.</div>
          </div>
          <button className="btn" onClick={connectWallet}>Connect</button>
        </div>
      </Panel>
    );
  }

  const steps = [
    ["Bronze", thresholds.bronze],
    ["Silver", thresholds.silver],
    ["Gold", thresholds.gold],
  ];
  const next = steps.find(([, at]) => points < at);
  const pct = Math.min(100, (points / thresholds.gold) * 100);

  return (
    <Panel>
      <div className="account">
        <Avatar address={account} large />
        <div>
          <div style={{ fontWeight: 600 }}>{TIERS[tier]}</div>
          <Address value={account} />
        </div>
      </div>
      <div>
        <div className="balance num">{points}<small>points</small></div>
        <div className="muted small">
          {next ? `${next[1] - points} more to reach ${next[0]}` : "Highest tier reached"}
        </div>
      </div>
      <div className="track">
        <div className="track-fill" style={{ width: `${pct}%` }} />
        {steps.map(([name, at]) => (
          <span key={name} className={`tick ${points >= at ? "reached" : ""}`} style={{ left: `${(at / thresholds.gold) * 100}%` }}>
            {name} · {at}
          </span>
        ))}
      </div>
    </Panel>
  );
}

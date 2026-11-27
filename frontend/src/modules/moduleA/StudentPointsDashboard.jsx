import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";

const TIER_NAMES = ["None", "Bronze", "Silver", "Gold"];

export default function StudentPointsDashboard({ thresholds, refreshKey }) {
  const { account, readContract } = useWeb3();
  const [lookupAddress, setLookupAddress] = useState("");
  const [points, setPoints] = useState(0);
  const [highestTier, setHighestTier] = useState(0);
  const [earnedTiers, setEarnedTiers] = useState({
    bronze: false,
    silver: false,
    gold: false,
  });
  const [loading, setLoading] = useState(false);

  const targetAddress =
    lookupAddress.trim() && ethers.isAddress(lookupAddress.trim())
      ? lookupAddress.trim()
      : account;

  useEffect(() => {
    let cancelled = false;
    async function loadStudentStats() {
      if (!readContract || !targetAddress) {
        setPoints(0);
        setHighestTier(0);
        setEarnedTiers({ bronze: false, silver: false, gold: false });
        return;
      }
      setLoading(true);
      try {
        const [bal, tier, hasBronze, hasSilver, hasGold] = await Promise.all([
          readContract.balanceOf(targetAddress),
          readContract.getStudentHighestTier(targetAddress),
          readContract.hasEarnedTier(targetAddress, 1),
          readContract.hasEarnedTier(targetAddress, 2),
          readContract.hasEarnedTier(targetAddress, 3),
        ]);
        if (!cancelled) {
          setPoints(Number(bal));
          setHighestTier(Number(tier));
          setEarnedTiers({
            bronze: hasBronze,
            silver: hasSilver,
            gold: hasGold,
          });
        }
      } catch {
        // Keep last state if node is offline
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadStudentStats();
    return () => {
      cancelled = true;
    };
  }, [readContract, targetAddress, refreshKey]);

  const bronze = thresholds?.bronze || 100;
  const silver = thresholds?.silver || 300;
  const gold = thresholds?.gold || 600;

  const progressPct = Math.min(100, Math.round((points / gold) * 100));

  let nextTierMessage = "Maximum Gold Tier unlocked!";
  if (points < bronze) {
    nextTierMessage = `${bronze - points} more pts to unlock Bronze Tier`;
  } else if (points < silver) {
    nextTierMessage = `${silver - points} more pts to unlock Silver Tier`;
  } else if (points < gold) {
    nextTierMessage = `${gold - points} more pts to unlock Gold Tier`;
  }

  return (
    <div className="ma-stack">
      <section className="card">
        <div className="ma-points-hero">
          <div>
            <div className="ma-points-label">Soulbound Reward Balance</div>
            <div className="ma-points-value">
              {loading ? "..." : `${points} SBP`}
            </div>
            <small style={{ color: "#475569" }}>
              {targetAddress
                ? `Wallet: ${targetAddress}`
                : "Connect MetaMask or enter a student address below"}
            </small>
          </div>
          <span className={`ma-tier-badge ma-tier-${highestTier}`}>
            Tier: {TIER_NAMES[highestTier] || "None"}
          </span>
        </div>

        <div style={{ marginTop: 18 }}>
          <div className="ma-row" style={{ justifyContent: "space-between" }}>
            <strong style={{ fontSize: "0.9rem" }}>Milestone Progress</strong>
            <span style={{ fontSize: "0.85rem", color: "#475569" }}>
              {nextTierMessage}
            </span>
          </div>

          <div className="ma-progress-track">
            <div
              className="ma-progress-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="ma-milestones">
            <div className={`ma-milestone-card ${earnedTiers.bronze ? "unlocked" : ""}`}>
              <div style={{ fontWeight: 700 }}>Bronze</div>
              <div style={{ fontSize: "0.85rem", color: "#475569" }}>{bronze} pts</div>
              <small>{earnedTiers.bronze ? "Unlocked" : "Locked"}</small>
            </div>
            <div className={`ma-milestone-card ${earnedTiers.silver ? "unlocked" : ""}`}>
              <div style={{ fontWeight: 700 }}>Silver</div>
              <div style={{ fontSize: "0.85rem", color: "#475569" }}>{silver} pts</div>
              <small>{earnedTiers.silver ? "Unlocked" : "Locked"}</small>
            </div>
            <div className={`ma-milestone-card ${earnedTiers.gold ? "unlocked" : ""}`}>
              <div style={{ fontWeight: 700 }}>Gold</div>
              <div style={{ fontSize: "0.85rem", color: "#475569" }}>{gold} pts</div>
              <small>{earnedTiers.gold ? "Unlocked" : "Locked"}</small>
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <label className="ma-label">
          Inspect Another Student Wallet (Optional Read-Only Lookup)
          <input
            className="ma-input"
            type="text"
            placeholder="0x... (leave empty to show connected wallet)"
            value={lookupAddress}
            onChange={(e) => setLookupAddress(e.target.value)}
          />
        </label>
      </section>
    </div>
  );
}

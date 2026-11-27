import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { formatContractError } from "./errorMessages.js";

export default function AdminConsole({ thresholds, onRefresh }) {
  const { writeContract, roles, account } = useWeb3();

  const [issuerAddress, setIssuerAddress] = useState("");
  const [bronze, setBronze] = useState(thresholds?.bronze ?? 100);
  const [silver, setSilver] = useState(thresholds?.silver ?? 300);
  const [gold, setGold] = useState(thresholds?.gold ?? 600);

  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState({ type: "", text: "" });

  useEffect(() => {
    if (thresholds) {
      setBronze(thresholds.bronze);
      setSilver(thresholds.silver);
      setGold(thresholds.gold);
    }
  }, [thresholds]);

  async function handleIssuerAction(action) {
    setStatus({ type: "", text: "" });
    if (!writeContract) {
      setStatus({ type: "error", text: "Connect MetaMask first." });
      return;
    }
    if (!ethers.isAddress(issuerAddress.trim())) {
      setStatus({ type: "error", text: "Please enter a valid Ethereum address." });
      return;
    }

    setPending(true);
    try {
      const addr = issuerAddress.trim();
      const tx =
        action === "add"
          ? await writeContract.addIssuer(addr)
          : await writeContract.removeIssuer(addr);
      setStatus({ type: "info", text: `Transaction submitted (${tx.hash.slice(0, 10)}...)` });
      await tx.wait();
      setStatus({
        type: "success",
        text:
          action === "add"
            ? `Granted ISSUER_ROLE to ${addr}.`
            : `Revoked ISSUER_ROLE from ${addr}.`,
      });
      setIssuerAddress("");
      onRefresh?.();
    } catch (err) {
      setStatus({ type: "error", text: formatContractError(err, writeContract) });
    } finally {
      setPending(false);
    }
  }

  async function handleUpdateThresholds(e) {
    e.preventDefault();
    setStatus({ type: "", text: "" });
    if (!writeContract) {
      setStatus({ type: "error", text: "Connect MetaMask first." });
      return;
    }

    setPending(true);
    try {
      const tx = await writeContract.setTierThresholds(
        BigInt(bronze),
        BigInt(silver),
        BigInt(gold)
      );
      setStatus({ type: "info", text: `Updating thresholds (${tx.hash.slice(0, 10)}...)` });
      await tx.wait();
      setStatus({
        type: "success",
        text: `Updated tier thresholds: Bronze ${bronze}, Silver ${silver}, Gold ${gold}.`,
      });
      onRefresh?.();
    } catch (err) {
      setStatus({ type: "error", text: formatContractError(err, writeContract) });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="ma-stack">
      {!roles.isAdmin && (
        <div className="ma-alert ma-alert-info">
          {account
            ? "Connected wallet does not hold ADMIN_ROLE. Submitting admin transactions will revert on-chain."
            : "Connect an ADMIN_ROLE wallet to manage issuers and tier thresholds."}
        </div>
      )}

      {status.text && (
        <div className={`ma-alert ma-alert-${status.type}`}>{status.text}</div>
      )}

      <div className="ma-grid">
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Authorized Issuers</h3>
          <div className="ma-form">
            <label className="ma-label">
              Club / Issuer Wallet Address
              <input
                className="ma-input"
                type="text"
                placeholder="0x..."
                value={issuerAddress}
                onChange={(e) => setIssuerAddress(e.target.value)}
                disabled={pending}
              />
            </label>
            <div className="ma-row">
              <button
                type="button"
                className="ma-btn"
                disabled={pending}
                onClick={() => handleIssuerAction("add")}
              >
                Add Issuer
              </button>
              <button
                type="button"
                className="ma-btn ma-btn-danger"
                disabled={pending}
                onClick={() => handleIssuerAction("remove")}
              >
                Remove Issuer
              </button>
            </div>
          </div>
        </section>

        <section className="card">
          <h3 style={{ marginTop: 0 }}>Auto-Tier Milestone Thresholds</h3>
          <form className="ma-form" onSubmit={handleUpdateThresholds}>
            <label className="ma-label">
              Bronze Threshold (pts)
              <input
                className="ma-input"
                type="number"
                min="1"
                value={bronze}
                onChange={(e) => setBronze(e.target.value)}
                disabled={pending}
                required
              />
            </label>
            <label className="ma-label">
              Silver Threshold (pts)
              <input
                className="ma-input"
                type="number"
                min="2"
                value={silver}
                onChange={(e) => setSilver(e.target.value)}
                disabled={pending}
                required
              />
            </label>
            <label className="ma-label">
              Gold Threshold (pts)
              <input
                className="ma-input"
                type="number"
                min="3"
                value={gold}
                onChange={(e) => setGold(e.target.value)}
                disabled={pending}
                required
              />
            </label>
            <button type="submit" className="ma-btn" disabled={pending}>
              Save Thresholds
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

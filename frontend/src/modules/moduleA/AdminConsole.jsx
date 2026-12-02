import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Note, Panel, Spinner, useTx } from "../../components/ui.jsx";

export default function AdminConsole({ thresholds, onRefresh }) {
  const { roles, account, readContract } = useWeb3();
  const issuerTx = useTx();
  const tierTx = useTx();
  const [wallet, setWallet] = useState("");
  const [isIssuer, setIsIssuer] = useState(null);
  const [tiers, setTiers] = useState(thresholds);

  useEffect(() => setTiers(thresholds), [thresholds]);

  useEffect(() => {
    const a = wallet.trim();
    if (!readContract || !ethers.isAddress(a)) return setIsIssuer(null);
    readContract.isIssuer(a).then(setIsIssuer).catch(() => setIsIssuer(null));
  }, [wallet, readContract, issuerTx.pending]);

  const setRole = (add) =>
    issuerTx.run((c) => (add ? c.addIssuer(wallet.trim()) : c.removeIssuer(wallet.trim())), () =>
      add ? "Issuer added." : "Issuer removed."
    );

  const saveTiers = (e) => {
    e.preventDefault();
    tierTx.run((c) => c.setTierThresholds(BigInt(tiers.bronze), BigInt(tiers.silver), BigInt(tiers.gold)), () => {
      onRefresh?.();
      return "Tier levels saved.";
    });
  };

  return (
    <>
      {!roles.isAdmin && (
        <Note>{account ? "This wallet is not the admin, so the contract will reject these actions." : "Connect the admin wallet to use this page."}</Note>
      )}

      <div className="columns">
        <Panel title="Issuers">
          {issuerTx.note}
          <label className="field">Wallet
            <input className="input mono" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…" />
          </label>
          {isIssuer !== null && (
            <span className={`status ${isIssuer ? "status-ok" : ""}`}>{isIssuer ? "Already an issuer" : "Not an issuer"}</span>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" disabled={issuerTx.pending || isIssuer !== false} onClick={() => setRole(true)}>
              {issuerTx.pending && <Spinner />}Make issuer
            </button>
            <button className="btn btn-secondary" disabled={issuerTx.pending || isIssuer !== true} onClick={() => setRole(false)}>
              Remove
            </button>
          </div>
        </Panel>

        <Panel title="Tier levels">
          <form style={{ display: "flex", flexDirection: "column", gap: 14 }} onSubmit={saveTiers}>
            {tierTx.note}
            <div className="field-row">
              {["bronze", "silver", "gold"].map((k) => (
                <label key={k} className="field" style={{ textTransform: "capitalize" }}>{k}
                  <input className="input num" type="number" min="1" value={tiers[k]}
                    onChange={(e) => setTiers({ ...tiers, [k]: e.target.value })} required />
                </label>
              ))}
            </div>
            <div><button className="btn" disabled={tierTx.pending}>{tierTx.pending && <Spinner />}Save</button></div>
          </form>
        </Panel>
      </div>
    </>
  );
}

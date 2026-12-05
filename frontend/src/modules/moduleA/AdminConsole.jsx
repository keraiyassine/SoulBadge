import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Address, Note, Panel, Spinner, useTx } from "../../components/ui.jsx";

export default function AdminConsole({ clubs = [], thresholds, onRefresh }) {
  const { roles, account, readContract } = useWeb3();
  const clubTx = useTx();
  const assignTx = useTx();
  const issuerTx = useTx();
  const tierTx = useTx();

  const [clubName, setClubName] = useState("");
  const [clubAdminAddr, setClubAdminAddr] = useState("");
  const [selectedClubId, setSelectedClubId] = useState("");
  const [newClubAdminAddr, setNewClubAdminAddr] = useState("");
  const [issuerWallet, setIssuerWallet] = useState("");
  const [issuerClubId, setIssuerClubId] = useState(null);
  const [tiers, setTiers] = useState(thresholds);

  const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));

  useEffect(() => setTiers(thresholds), [thresholds]);

  useEffect(() => {
    const a = issuerWallet.trim();
    if (!readContract || !ethers.isAddress(a)) return setIssuerClubId(null);
    readContract
      .getIssuerClub(a)
      .then((id) => setIssuerClubId(Number(id)))
      .catch(() => setIssuerClubId(null));
  }, [issuerWallet, readContract, issuerTx.pending]);

  const createClub = (e) => {
    e.preventDefault();
    if (!ethers.isAddress(clubAdminAddr.trim())) {
      return clubTx.setNote({ type: "error", text: "That Club Admin wallet address is not valid." });
    }
    clubTx.run(
      (c) => c.registerClub(clubName.trim(), clubAdminAddr.trim()),
      () => {
        const created = clubName.trim();
        setClubName("");
        setClubAdminAddr("");
        onRefresh?.();
        return `Club "${created}" created.`;
      }
    );
  };

  const replaceClubAdmin = (e) => {
    e.preventDefault();
    if (!ethers.isAddress(newClubAdminAddr.trim())) {
      return assignTx.setNote({ type: "error", text: "That wallet address is not valid." });
    }
    assignTx.run(
      (c) => c.setClubAdmin(BigInt(selectedClubId), newClubAdminAddr.trim()),
      () => {
        setNewClubAdminAddr("");
        onRefresh?.();
        return "Club admin updated.";
      }
    );
  };

  const removeClubAdmin = (club) =>
    clubTx.run(
      (c) => c.removeClubAdmin(BigInt(club.clubId)),
      () => {
        onRefresh?.();
        return `Club admin removed from ${club.name}.`;
      }
    );

  const toggleClub = (club) =>
    clubTx.run(
      (c) => c.setClubActive(BigInt(club.clubId), !club.active),
      () => {
        onRefresh?.();
        return `${club.name} is now ${club.active ? "paused" : "active"}.`;
      }
    );

  const removeAnyIssuer = (e) => {
    e.preventDefault();
    if (!ethers.isAddress(issuerWallet.trim())) {
      return issuerTx.setNote({ type: "error", text: "That wallet address is not valid." });
    }
    issuerTx.run(
      (c) => c.removeIssuer(issuerWallet.trim()),
      () => {
        setIssuerWallet("");
        onRefresh?.();
        return "Issuer removed.";
      }
    );
  };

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
        <Note>
          {account
            ? "This wallet is not the Super Admin, so the contract will reject these actions."
            : "Connect the Super Admin wallet to use this page."}
        </Note>
      )}

      <Panel title="Campus clubs & club admins" flush>
        {clubs.length === 0 ? (
          <div className="panel-empty">No clubs registered yet. Create a club and assign its Club Admin below.</div>
        ) : (
          <table className="table">
            <thead>
              <tr><th>ID</th><th>Club</th><th>Club admin</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {clubs.map((club) => {
                const hasAdmin = club.clubAdmin && club.clubAdmin !== ethers.ZeroAddress;
                return (
                  <tr key={club.clubId}>
                    <td className="num muted">#{club.clubId}</td>
                    <td>{club.name}</td>
                    <td>{hasAdmin ? <Address value={club.clubAdmin} /> : <span className="muted">None assigned</span>}</td>
                    <td>
                      <span className={`status ${club.active ? "status-ok" : "status-bad"}`}>
                        {club.active ? "Active" : "Paused"}
                      </span>
                    </td>
                    <td style={{ textAlign: "right", display: "flex", gap: 12, justifyContent: "flex-end" }}>
                      {hasAdmin && (
                        <button className="link small" disabled={clubTx.pending} onClick={() => removeClubAdmin(club)}>
                          Remove admin
                        </button>
                      )}
                      <button className="link small" disabled={clubTx.pending} onClick={() => toggleClub(club)}>
                        {club.active ? "Pause" : "Activate"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <form className="panel-body" style={{ borderTop: "1px solid var(--line)" }} onSubmit={createClub}>
          {clubTx.note}
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <label className="field" style={{ flex: 2, minWidth: 180 }}>New club name
              <input className="input" value={clubName} onChange={(e) => setClubName(e.target.value)} placeholder="AI Club" required />
            </label>
            <label className="field" style={{ flex: 3, minWidth: 220 }}>Club admin wallet (1 per club)
              <input className="input mono" value={clubAdminAddr} onChange={(e) => setClubAdminAddr(e.target.value)} placeholder="0x…" required />
            </label>
            <button className="btn" disabled={clubTx.pending}>{clubTx.pending && <Spinner />}Create club</button>
          </div>
        </form>

        {clubs.length > 0 && (
          <form className="panel-body" style={{ borderTop: "1px solid var(--line)" }} onSubmit={replaceClubAdmin}>
            {assignTx.note}
            <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
              <label className="field" style={{ flex: 2, minWidth: 160 }}>Assign / replace admin for club
                <select className="input" value={selectedClubId} onChange={(e) => setSelectedClubId(e.target.value)} required>
                  <option value="">Choose…</option>
                  {clubs.map((c) => <option key={c.clubId} value={c.clubId}>#{c.clubId} · {c.name}</option>)}
                </select>
              </label>
              <label className="field" style={{ flex: 3, minWidth: 220 }}>New club admin wallet
                <input className="input mono" value={newClubAdminAddr} onChange={(e) => setNewClubAdminAddr(e.target.value)} placeholder="0x…" required />
              </label>
              <button className="btn btn-secondary" disabled={assignTx.pending}>{assignTx.pending && <Spinner />}Set admin</button>
            </div>
          </form>
        )}
      </Panel>

      <div className="columns">
        <Panel title="Remove any issuer">
          <form style={{ display: "flex", flexDirection: "column", gap: 14 }} onSubmit={removeAnyIssuer}>
            {issuerTx.note}
            <label className="field">Issuer wallet
              <input className="input mono" value={issuerWallet} onChange={(e) => setIssuerWallet(e.target.value)} placeholder="0x…" required />
            </label>
            {issuerClubId !== null && (
              <span className={`status ${issuerClubId > 0 ? "status-ok" : ""}`}>
                {issuerClubId > 0
                  ? `Issuer of ${clubsById[issuerClubId]?.name || `Club #${issuerClubId}`}`
                  : "Not an issuer"}
              </span>
            )}
            <div className="muted small">Super Admin can remove issuers of any club (only Club Admins can add new issuers).</div>
            <div>
              <button className="btn btn-secondary" disabled={issuerTx.pending || !issuerWallet.trim()}>
                {issuerTx.pending && <Spinner />}Remove issuer
              </button>
            </div>
          </form>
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

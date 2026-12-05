import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Note, Panel, Spinner, useTx } from "../../components/ui.jsx";

export default function ClubAdminConsole({ clubs = [], events = [], onRefresh }) {
  const { roles, account, readContract } = useWeb3();
  const issuerTx = useTx();
  const eventTx = useTx();
  const [wallet, setWallet] = useState("");
  const [walletStatus, setWalletStatus] = useState(null);

  const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));
  const myClub = roles.clubAdminClubId ? clubsById[roles.clubAdminClubId] : null;
  const clubEvents = roles.clubAdminClubId ? events.filter((e) => e.clubId === roles.clubAdminClubId) : [];

  useEffect(() => {
    const a = wallet.trim();
    if (!readContract || !ethers.isAddress(a)) return setWalletStatus(null);
    let alive = true;
    Promise.all([readContract.getIssuerClub(a), readContract.getClubAdminClub(a), readContract.isAdmin(a)])
      .then(([issClub, admClub, isSup]) => {
        if (!alive) return;
        setWalletStatus({
          issuerClubId: Number(issClub),
          clubAdminClubId: Number(admClub),
          isSuperAdmin: Boolean(isSup),
        });
      })
      .catch(() => alive && setWalletStatus(null));
    return () => { alive = false; };
  }, [wallet, readContract, issuerTx.pending]);

  const addIssuer = () =>
    issuerTx.run((c) => c.addIssuer(wallet.trim()), () => {
      onRefresh?.();
      return `Issuer added to ${myClub?.name || `Club #${roles.clubAdminClubId}`}.`;
    });

  const removeIssuer = () =>
    issuerTx.run((c) => c.removeIssuer(wallet.trim()), () => {
      onRefresh?.();
      return "Issuer removed.";
    });

  const toggleEvent = (evt) =>
    eventTx.run((c) => c.setEventActive(evt.eventId, !evt.active), () => {
      onRefresh?.();
      return `${evt.name} is now ${evt.active ? "closed" : "open"}.`;
    });

  function renderStatus() {
    if (!walletStatus) return null;
    if (walletStatus.isSuperAdmin) return <span className="status status-bad">Super Admin wallet (cannot be an issuer)</span>;
    if (walletStatus.clubAdminClubId > 0) {
      const name = clubsById[walletStatus.clubAdminClubId]?.name || `Club #${walletStatus.clubAdminClubId}`;
      return <span className="status status-bad">Club Admin of {name}</span>;
    }
    if (walletStatus.issuerClubId > 0) {
      const name = clubsById[walletStatus.issuerClubId]?.name || `Club #${walletStatus.issuerClubId}`;
      const same = walletStatus.issuerClubId === roles.clubAdminClubId;
      return <span className={`status ${same ? "status-ok" : "status-bad"}`}>Issuer of {name}</span>;
    }
    return <span className="status">Available (not assigned to any club)</span>;
  }

  return (
    <>
      {roles.isClubAdmin ? (
        <Note>
          Managing <strong>{myClub?.name || `Club #${roles.clubAdminClubId}`}</strong> (#{roles.clubAdminClubId}).
          You can add/remove issuers and revoke badges strictly for your club.
        </Note>
      ) : (
        <Note>
          {account
            ? "This wallet is not a Club Admin, so the contract will reject these actions."
            : "Connect a Club Admin wallet to manage your club's issuers."}
        </Note>
      )}

      <Panel title={myClub ? `${myClub.name} issuers` : "Club issuers"}>
        {issuerTx.note}
        <label className="field">Issuer wallet
          <input className="input mono" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…" />
        </label>
        {renderStatus()}
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn"
            disabled={
              issuerTx.pending ||
              !ethers.isAddress(wallet.trim()) ||
              walletStatus?.isSuperAdmin ||
              walletStatus?.clubAdminClubId > 0 ||
              walletStatus?.issuerClubId > 0
            }
            onClick={addIssuer}
          >
            {issuerTx.pending && <Spinner />}Add issuer
          </button>
          <button
            className="btn btn-secondary"
            disabled={
              issuerTx.pending ||
              !ethers.isAddress(wallet.trim()) ||
              (roles.isClubAdmin && walletStatus !== null && walletStatus.issuerClubId !== roles.clubAdminClubId)
            }
            onClick={removeIssuer}
          >
            Remove issuer
          </button>
        </div>
      </Panel>

      <Panel title={myClub ? `${myClub.name} events` : "Club events"} flush>
        {eventTx.note && <div className="panel-body">{eventTx.note}</div>}
        {clubEvents.length === 0 ? (
          <div className="panel-empty">No events created by your club's issuers yet.</div>
        ) : (
          <table className="table">
            <thead><tr><th>Event</th><th>Points</th><th>Status</th><th /></tr></thead>
            <tbody>
              {clubEvents.map((evt) => (
                <tr key={evt.eventId}>
                  <td>{evt.name}</td>
                  <td className="num">{evt.pointReward}</td>
                  <td><span className={`status ${evt.active ? "status-ok" : ""}`}>{evt.active ? "Open" : "Closed"}</span></td>
                  <td style={{ textAlign: "right" }}>
                    <button className="link small" disabled={eventTx.pending} onClick={() => toggleEvent(evt)}>
                      {evt.active ? "Close" : "Reopen"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}

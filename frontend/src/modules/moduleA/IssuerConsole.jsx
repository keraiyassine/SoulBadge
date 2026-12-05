import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Note, Panel, Spinner, useTx } from "../../components/ui.jsx";

export default function IssuerConsole({ events, clubs = [], onRefresh }) {
  const { roles, account } = useWeb3();
  const eventTx = useTx();
  const awardTx = useTx();
  const [name, setName] = useState("");
  const [reward, setReward] = useState("50");
  const [wallet, setWallet] = useState("");
  const [eventId, setEventId] = useState("");

  const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));
  const myClub = roles.issuerClubId ? clubsById[roles.issuerClubId] : null;
  const visibleEvents = roles.isIssuer ? events.filter((e) => e.clubId === roles.issuerClubId) : events;

  useEffect(() => {
    setEventId("");
  }, [roles.issuerClubId]);

  const createEvent = (e) => {
    e.preventDefault();
    eventTx.run((c) => c.registerEvent(name.trim(), BigInt(reward)), () => {
      setName("");
      onRefresh?.();
      return `"${name.trim()}" created.`;
    });
  };

  const toggle = (evt) =>
    eventTx.run((c) => c.setEventActive(evt.eventId, !evt.active), () => {
      onRefresh?.();
      return `${evt.name} is now ${evt.active ? "closed" : "open"}.`;
    });

  const award = (e) => {
    e.preventDefault();
    if (!ethers.isAddress(wallet.trim())) return awardTx.setNote({ type: "error", text: "That wallet address is not valid." });
    const evt = events.find((x) => String(x.eventId) === eventId);
    awardTx.run((c) => c.awardPoints(wallet.trim(), BigInt(eventId)), () => {
      setWallet("");
      onRefresh?.();
      return `${evt.pointReward} points sent for ${evt.name}.`;
    });
  };

  return (
    <>
      {roles.isIssuer ? (
        <Note>
          Issuing for <strong>{myClub?.name || `Club #${roles.issuerClubId}`}</strong> (#{roles.issuerClubId}).
          Events, points, and badges created here are scoped strictly to your club.
        </Note>
      ) : (
        <Note>
          {account ? "This wallet is not a Club Issuer, so the contract will reject these actions." : "Connect a Club Issuer wallet to use this page."}
        </Note>
      )}

      <Panel title={myClub ? `${myClub.name} events` : "Events"} flush>
        {visibleEvents.length === 0 ? (
          <div className="panel-empty">No events yet.</div>
        ) : (
          <table className="table">
            <thead><tr><th>Event</th>{!roles.isIssuer && <th>Club</th>}<th>Points</th><th>Status</th><th /></tr></thead>
            <tbody>
              {visibleEvents.map((evt) => (
                <tr key={evt.eventId}>
                  <td>{evt.name}</td>
                  {!roles.isIssuer && <td className="muted">{clubsById[evt.clubId]?.name || `Club #${evt.clubId}`}</td>}
                  <td className="num">{evt.pointReward}</td>
                  <td><span className={`status ${evt.active ? "status-ok" : ""}`}>{evt.active ? "Open" : "Closed"}</span></td>
                  <td style={{ textAlign: "right" }}>
                    <button className="link small" disabled={eventTx.pending} onClick={() => toggle(evt)}>
                      {evt.active ? "Close" : "Reopen"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <form className="panel-body" style={{ borderTop: "1px solid var(--line)" }} onSubmit={createEvent}>
          {eventTx.note}
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <label className="field" style={{ flex: 3, minWidth: 200 }}>New event
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Solidity workshop" required />
            </label>
            <label className="field" style={{ flex: 1, minWidth: 90 }}>Points
              <input className="input num" type="number" min="1" value={reward} onChange={(e) => setReward(e.target.value)} required />
            </label>
            <button className="btn" disabled={eventTx.pending}>{eventTx.pending && <Spinner />}Create</button>
          </div>
        </form>
      </Panel>

      <Panel title="Give points">
        <form className="panel-body" style={{ padding: 0 }} onSubmit={award}>
          {awardTx.note}
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <label className="field" style={{ flex: 3, minWidth: 220 }}>Student wallet
              <input className="input mono" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="0x…" required />
            </label>
            <label className="field" style={{ flex: 2, minWidth: 180 }}>Event
              <select className="input" value={eventId} onChange={(e) => setEventId(e.target.value)} required>
                <option value="">Choose…</option>
                {visibleEvents.filter((e) => e.active).map((e) => (
                  <option key={e.eventId} value={e.eventId}>{e.name} ({e.pointReward})</option>
                ))}
              </select>
            </label>
            <button className="btn" disabled={awardTx.pending}>{awardTx.pending && <Spinner />}Send points</button>
          </div>
        </form>
      </Panel>
    </>
  );
}

import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Panel, Spinner, useTx } from "../../components/ui.jsx";
import { createCertificate, downloadCertificate } from "./certificate.js";
import { badgeIdsFromReceipt, saveCertificates } from "./badgeUtils.js";

const EMPTY = { wallet: "", studentId: "", fullName: "", eventId: "" };

export default function IssueBadgeForm({ events, clubs = [], onRefresh }) {
  const { contractAddress, expectedChainId, roles } = useWeb3();
  const { run, pending, note, setNote } = useTx();
  const [form, setForm] = useState(EMPTY);
  const [last, setLast] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));
  const eligibleEvents = events.filter((e) => e.active && (!roles.isIssuer || e.clubId === roles.issuerClubId));

  useEffect(() => {
    setForm((prev) => (prev.eventId ? { ...prev, eventId: "" } : prev));
  }, [roles.issuerClubId]);

  function submit(e) {
    e.preventDefault();
    if (!ethers.isAddress(form.wallet.trim())) return setNote({ type: "error", text: "That wallet address is not valid." });
    const wallet = ethers.getAddress(form.wallet.trim());
    const event = events.find((x) => String(x.eventId) === form.eventId);
    let built;
    try {
      built = createCertificate({ ...form, eventName: event?.name, recipient: wallet });
    } catch {
      return setNote({ type: "error", text: "Name and student ID cannot be empty." });
    }
    const { certificate, metadataHash } = built;

    run((c) => c.issueBadge(wallet, BigInt(form.eventId), metadataHash), (receipt, c) => {
      const [badgeId] = badgeIdsFromReceipt(receipt, c);
      const cert = { ...certificate, badgeId, contract: contractAddress, chainId: expectedChainId };
      saveCertificates([cert]);
      downloadCertificate(cert);
      setLast(cert);
      setForm(EMPTY);
      onRefresh?.();
      return `Certificate #${badgeId} issued. The file was downloaded: send it to ${cert.fullName}.`;
    });
  }

  return (
    <Panel title="Certificate" action={last && <button className="link small" onClick={() => downloadCertificate(last)}>Download last file again</button>}>
      <form style={{ display: "flex", flexDirection: "column", gap: 14 }} onSubmit={submit}>
        {note}
        <div className="field-row">
          <label className="field">Full name
            <input className="input" value={form.fullName} onChange={set("fullName")} required disabled={pending} />
          </label>
          <label className="field">Student ID
            <input className="input" value={form.studentId} onChange={set("studentId")} required disabled={pending} />
          </label>
        </div>
        <div className="field-row">
          <label className="field">Wallet
            <input className="input mono" value={form.wallet} onChange={set("wallet")} placeholder="0x…" required disabled={pending} />
          </label>
          <label className="field">Event
            <select className="input" value={form.eventId} onChange={set("eventId")} required disabled={pending}>
              <option value="">Choose…</option>
              {eligibleEvents.map((e) => (
                <option key={e.eventId} value={e.eventId}>
                  {e.name}{!roles.isIssuer && clubsById[e.clubId] ? ` · ${clubsById[e.clubId].name}` : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <button className="btn" disabled={pending}>{pending && <Spinner />}Issue certificate</button>
          <span className="muted small">The name and ID stay in the file. The blockchain only keeps its fingerprint.</span>
        </div>
      </form>
    </Panel>
  );
}

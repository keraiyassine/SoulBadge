import React, { useState } from "react";
import { ethers } from "ethers";
import { Download, FileBadge2, Loader2 } from "lucide-react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { formatContractError } from "../../utils/contractErrors.js";
import { Status } from "../../components/ui.jsx";
import { createCertificate, downloadCertificate } from "./certificate.js";
import { badgeIdsFromReceipt, saveCertificates } from "./badgeUtils.js";

const EMPTY = { wallet: "", studentId: "", fullName: "", eventId: "" };

export default function IssueBadgeForm({ events, onRefresh }) {
  const { writeContract, contractAddress, expectedChainId } = useWeb3();
  const [form, setForm] = useState(EMPTY);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState(null);
  const [last, setLast] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setLast(null);
    if (!writeContract) return setStatus({ type: "error", text: "Connect an issuer wallet first." });
    if (!ethers.isAddress(form.wallet.trim())) return setStatus({ type: "error", text: "Enter a valid wallet address." });

    setPending(true);
    setStatus(null);
    try {
      const wallet = ethers.getAddress(form.wallet.trim());
      const event = events.find((x) => String(x.eventId) === form.eventId);
      const { certificate, metadataHash } = createCertificate({ ...form, eventName: event?.name, recipient: wallet });
      const receipt = await (await writeContract.issueBadge(wallet, BigInt(form.eventId), metadataHash)).wait();
      const [badgeId] = badgeIdsFromReceipt(receipt, writeContract);
      const cert = { ...certificate, badgeId, contract: contractAddress, chainId: expectedChainId };
      saveCertificates([cert]);
      downloadCertificate(cert);
      setLast(cert);
      setForm(EMPTY);
      setStatus({ type: "success", text: `Badge #${badgeId} issued. Send the downloaded certificate to the student.` });
      onRefresh?.();
    } catch (err) {
      setStatus({ type: "error", text: err.message?.includes("required") ? err.message : formatContractError(err, writeContract) });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card">
      <div className="card-head"><h3><FileBadge2 size={18} />Issue a certificate</h3></div>
      <p className="sub">Personal data stays in the certificate file. Only its fingerprint goes on-chain.</p>
      <form className="form" onSubmit={submit}>
        <Status value={status} />
        <label className="label">Student wallet
          <input className="input" value={form.wallet} onChange={set("wallet")} placeholder="0x..." required disabled={pending} />
        </label>
        <div className="grid" style={{ gridTemplateColumns: "1fr 1.6fr" }}>
          <label className="label">Student ID
            <input className="input" value={form.studentId} onChange={set("studentId")} required disabled={pending} />
          </label>
          <label className="label">Full name
            <input className="input" value={form.fullName} onChange={set("fullName")} required disabled={pending} />
          </label>
        </div>
        <label className="label">Event
          <select className="input" value={form.eventId} onChange={set("eventId")} required disabled={pending}>
            <option value="">Select an event</option>
            {events.filter((e) => e.active).map((e) => <option key={e.eventId} value={e.eventId}>{e.name}</option>)}
          </select>
        </label>
        <div className="row">
          <button className="btn" disabled={pending}>
            {pending ? <Loader2 size={16} className="spin" /> : <FileBadge2 size={16} />}Issue certificate
          </button>
          {last && (
            <button type="button" className="btn btn-ghost" onClick={() => downloadCertificate(last)}>
              <Download size={16} />Download again
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

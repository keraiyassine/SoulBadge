import React, { useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { formatContractError } from "../moduleA/errorMessages.js";
import { createCertificate, downloadCertificate } from "./certificate.js";
import { badgeIdsFromReceipt, saveCertificateLocally } from "./badgeUtils.js";

/**
 * Issuer form: builds a salted JSON certificate off-chain, anchors only its
 * keccak256 hash on-chain with issueBadge, then hands the JSON file to the issuer.
 */
export default function IssueBadgeForm({ events, onRefresh }) {
  const { writeContract, contractAddress, expectedChainId } = useWeb3();
  const [student, setStudent] = useState("");
  const [studentId, setStudentId] = useState("");
  const [fullName, setFullName] = useState("");
  const [eventId, setEventId] = useState("");
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState({ type: "", text: "" });
  const [lastCert, setLastCert] = useState(null);

  const activeEvents = events.filter((e) => e.active);

  async function handleIssue(e) {
    e.preventDefault();
    setStatus({ type: "", text: "" });
    setLastCert(null);
    if (!writeContract) return setStatus({ type: "error", text: "Connect MetaMask first." });
    const addr = student.trim();
    if (!ethers.isAddress(addr)) {
      return setStatus({ type: "error", text: "Enter a valid student wallet address." });
    }
    if (!eventId) return setStatus({ type: "error", text: "Select an active event." });

    let built;
    try {
      const evt = events.find((x) => String(x.eventId) === String(eventId));
      built = createCertificate({
        studentId,
        fullName,
        eventId,
        eventName: evt?.name,
        recipient: ethers.getAddress(addr),
      });
    } catch (err) {
      return setStatus({ type: "error", text: err.message });
    }

    setPending(true);
    try {
      const tx = await writeContract.issueBadge(addr, BigInt(eventId), built.metadataHash);
      setStatus({ type: "info", text: `Issuing badge (${tx.hash.slice(0, 10)}...)` });
      const receipt = await tx.wait();
      const [badgeId] = badgeIdsFromReceipt(receipt, writeContract);

      const cert = {
        ...built.certificate,
        badgeId,
        contract: contractAddress,
        chainId: expectedChainId,
      };
      saveCertificateLocally(cert);
      downloadCertificate(cert);
      setLastCert(cert);
      setStatus({
        type: "success",
        text: `Badge #${badgeId} issued. Only its hash is on-chain; send the downloaded JSON certificate to the student.`,
      });
      setStudent("");
      setStudentId("");
      setFullName("");
      onRefresh?.();
    } catch (err) {
      setStatus({ type: "error", text: formatContractError(err, writeContract) });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card">
      <h3 style={{ marginTop: 0 }}>Issue Certificate Badge</h3>
      <p className="mb-muted">
        Name and student ID stay in the JSON certificate. The chain only stores a salted
        keccak256 hash of it.
      </p>
      {status.text && <div className={`ma-alert ma-alert-${status.type}`}>{status.text}</div>}
      <form className="ma-form" onSubmit={handleIssue}>
        <label className="ma-label">
          Student Wallet Address
          <input className="ma-input" value={student} onChange={(e) => setStudent(e.target.value)}
            placeholder="0x..." disabled={pending} required />
        </label>
        <div className="ma-row">
          <label className="ma-label" style={{ flex: 1 }}>
            Student ID
            <input className="ma-input" value={studentId} onChange={(e) => setStudentId(e.target.value)}
              placeholder="e.g., 222231234567" disabled={pending} required />
          </label>
          <label className="ma-label" style={{ flex: 2 }}>
            Full Name
            <input className="ma-input" value={fullName} onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Amina Benali" disabled={pending} required />
          </label>
        </div>
        <label className="ma-label">
          Event
          <select className="ma-select" value={eventId} onChange={(e) => setEventId(e.target.value)}
            disabled={pending} required>
            <option value="">Select an active event</option>
            {activeEvents.map((e) => (
              <option key={e.eventId} value={e.eventId}>#{e.eventId} {e.name}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="ma-btn" disabled={pending}>Issue Badge &amp; Download Certificate</button>
      </form>
      {lastCert && (
        <div className="mb-hash-box">
          <div><strong>On-chain hash:</strong> <code>{lastCert.metadataHash}</code></div>
          <button type="button" className="ma-btn ma-btn-secondary" onClick={() => downloadCertificate(lastCert)}>
            Download certificate again
          </button>
        </div>
      )}
    </section>
  );
}

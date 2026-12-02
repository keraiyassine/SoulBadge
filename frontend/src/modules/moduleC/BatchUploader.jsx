import React, { useEffect, useMemo, useState } from "react";
import { strToU8, zipSync } from "fflate";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { formatContractError } from "../../utils/contractErrors.js";
import { createCertificate } from "../moduleB/certificate.js";
import { badgeIdsFromReceipt, saveCertificateLocally } from "../moduleB/badgeUtils.js";
import { TEMPLATE_CSV, chunk, readAttendees } from "./csv.js";

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Issuer tool: upload an attendee CSV, preview and validate every row
 * (format + on-chain duplicate checks), then award points and/or issue hashed
 * certificate badges with batch transactions of at most MAX_BATCH_SIZE rows.
 */
export default function BatchUploader({ events, onRefresh }) {
  const { readContract, writeContract, contractAddress, expectedChainId, roles } = useWeb3();
  const [eventId, setEventId] = useState("");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]);
  const [doPoints, setDoPoints] = useState(true);
  const [doBadges, setDoBadges] = useState(true);
  const [maxBatch, setMaxBatch] = useState(50);
  const [checking, setChecking] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState({ type: "", text: "" });
  const [issued, setIssued] = useState([]); // certificates from the last run

  const activeEvents = events.filter((e) => e.active);
  const event = events.find((e) => String(e.eventId) === String(eventId));

  useEffect(() => {
    readContract?.MAX_BATCH_SIZE().then((n) => setMaxBatch(Number(n))).catch(() => {});
  }, [readContract]);

  // On-chain pre-checks, re-run whenever the file or event changes.
  useEffect(() => {
    let cancelled = false;
    async function check() {
      if (!readContract || !eventId || !rows.length) return;
      setChecking(true);
      try {
        const updated = await Promise.all(
          rows.map(async (r) => {
            if (r.problems.length) return { ...r, claimed: false, hasBadge: false };
            const [claimed, hasBadge] = await Promise.all([
              readContract.hasClaimed(BigInt(eventId), r.wallet),
              readContract.hasEventBadge(BigInt(eventId), r.wallet),
            ]);
            return { ...r, claimed, hasBadge };
          })
        );
        if (!cancelled) setRows(updated);
      } catch {
        if (!cancelled) setStatus({ type: "error", text: "Could not run on-chain checks. Is the node running?" });
      } finally {
        if (!cancelled) setChecking(false);
      }
    }
    check();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readContract, eventId, fileName]);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setStatus({ type: "", text: "" });
    setIssued([]);
    try {
      setRows(readAttendees(await file.text()));
      setFileName(file.name + "@" + Date.now());
    } catch (err) {
      setRows([]);
      setFileName("");
      setStatus({ type: "error", text: err.message });
    }
  }

  const pointRows = useMemo(() => rows.filter((r) => !r.problems.length && !r.claimed), [rows]);
  const badgeRows = useMemo(() => rows.filter((r) => !r.problems.length && !r.hasBadge), [rows]);
  const invalid = rows.filter((r) => r.problems.length).length;

  async function handleSubmit() {
    setStatus({ type: "", text: "" });
    if (!writeContract) return setStatus({ type: "error", text: "Connect an issuer wallet on the local network first." });
    if (!event) return setStatus({ type: "error", text: "Select an active event." });
    if (!doPoints && !doBadges) return setStatus({ type: "error", text: "Choose points, badges, or both." });

    setPending(true);
    const certs = [];
    try {
      if (doPoints && pointRows.length) {
        const groups = chunk(pointRows, maxBatch);
        for (let i = 0; i < groups.length; i++) {
          setStatus({ type: "info", text: `Awarding points: transaction ${i + 1}/${groups.length} (${groups[i].length} students)...` });
          const tx = await writeContract.batchAwardPoints(groups[i].map((r) => r.wallet), BigInt(eventId));
          await tx.wait();
        }
      }
      if (doBadges && badgeRows.length) {
        const groups = chunk(badgeRows, maxBatch);
        for (let i = 0; i < groups.length; i++) {
          setStatus({ type: "info", text: `Issuing badges: transaction ${i + 1}/${groups.length} (${groups[i].length} students)...` });
          const built = groups[i].map((r) =>
            createCertificate({ studentId: r.studentId, fullName: r.fullName, eventId, eventName: event.name, recipient: r.wallet })
          );
          const tx = await writeContract.batchIssueBadges(
            groups[i].map((r) => r.wallet),
            BigInt(eventId),
            built.map((b) => b.metadataHash)
          );
          const receipt = await tx.wait();
          const ids = badgeIdsFromReceipt(receipt, writeContract);
          built.forEach((b, k) => {
            const cert = { ...b.certificate, badgeId: ids[k], contract: contractAddress, chainId: expectedChainId };
            saveCertificateLocally(cert);
            certs.push(cert);
          });
        }
      }
      setIssued(certs);
      const parts = [];
      if (doPoints) parts.push(`${pointRows.length} students got ${event.pointReward} pts`);
      if (doBadges) parts.push(`${certs.length} certificate badges issued`);
      setStatus({ type: "success", text: `Done: ${parts.join(", ")}.${certs.length ? " Download the certificates below and send each student their file." : ""}` });
      if (certs.length) downloadZip(certs);
      setFileName((f) => f + "+"); // re-run on-chain checks
      onRefresh?.();
    } catch (err) {
      setIssued(certs);
      setStatus({
        type: "error",
        text: `${formatContractError(err, writeContract)}${certs.length ? ` (${certs.length} badges were issued before the failure; their certificates are kept below.)` : ""}`,
      });
    } finally {
      setPending(false);
    }
  }

  function downloadZip(certs = issued) {
    const files = {};
    for (const c of certs) files[`badge-${c.badgeId}-${c.studentId}.json`] = strToU8(JSON.stringify(c, null, 2));
    files["manifest.csv"] = strToU8(
      "badgeId,wallet,studentId,fullName,metadataHash\n" +
        certs.map((c) => `${c.badgeId},${c.recipient},${c.studentId},"${c.fullName.replace(/"/g, '""')}",${c.metadataHash}`).join("\n")
    );
    const name = `soulbadge-event-${eventId}-certificates.zip`;
    download(name, new Blob([zipSync(files)], { type: "application/zip" }));
  }

  function rowStatus(r) {
    if (r.problems.length) return <span className="mc-bad">✘ {r.problems.join(", ")}</span>;
    if (!eventId) return <span className="mb-muted">select an event</span>;
    const notes = [];
    if (doPoints && r.claimed) notes.push("already has points");
    if (doBadges && r.hasBadge) notes.push("already has badge");
    if (notes.length) return <span className="mc-warn">skip: {notes.join(", ")}</span>;
    return <span className="mc-ok">✔ ready</span>;
  }

  const willSend = (doPoints ? pointRows.length : 0) + (doBadges ? badgeRows.length : 0);
  const txCount =
    (doPoints ? Math.ceil(pointRows.length / maxBatch) : 0) + (doBadges ? Math.ceil(badgeRows.length / maxBatch) : 0);

  return (
    <section className="card">
      <h3 style={{ marginTop: 0 }}>Batch CSV Issuance</h3>
      <p className="mb-muted">
        Columns: <code>wallet, studentId, fullName</code>. Names and IDs stay off-chain: each row gets a
        salted certificate and only its hash is stored. Up to {maxBatch} students per transaction.{" "}
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE_CSV)}`} download="soulbadge-template.csv">
          Download template
        </a>
      </p>

      {!roles.isIssuer && <div className="ma-alert ma-alert-info">Only ISSUER_ROLE wallets can send batches; you can still preview a file.</div>}
      {status.text && <div className={`ma-alert ma-alert-${status.type}`}>{status.text}</div>}

      <div className="ma-row" style={{ alignItems: "flex-end", flexWrap: "wrap" }}>
        <label className="ma-label" style={{ flex: 1, minWidth: 220 }}>
          Event
          <select className="ma-select" value={eventId} onChange={(e) => setEventId(e.target.value)} disabled={pending}>
            <option value="">Select an active event</option>
            {activeEvents.map((e) => (
              <option key={e.eventId} value={e.eventId}>#{e.eventId} {e.name} ({e.pointReward} pts)</option>
            ))}
          </select>
        </label>
        <label className="ma-label" style={{ flex: 1, minWidth: 220 }}>
          Attendee CSV
          <input className="ma-input" type="file" accept=".csv,text/csv" onChange={handleFile} disabled={pending} />
        </label>
      </div>

      <div className="ma-row" style={{ gap: 18, margin: "10px 0" }}>
        <label><input type="checkbox" checked={doPoints} onChange={(e) => setDoPoints(e.target.checked)} disabled={pending} /> Award event points</label>
        <label><input type="checkbox" checked={doBadges} onChange={(e) => setDoBadges(e.target.checked)} disabled={pending} /> Issue certificate badges</label>
      </div>

      {rows.length > 0 && (
        <>
          <div className="mc-summary">
            <span>{rows.length} rows</span>
            <span className="mc-ok">{rows.length - invalid} valid</span>
            {invalid > 0 && <span className="mc-bad">{invalid} invalid (skipped)</span>}
            {checking && <span className="mb-muted">checking chain...</span>}
          </div>
          <div className="ma-table-wrap mc-preview">
            <table className="ma-table">
              <thead>
                <tr><th>Line</th><th>Wallet</th><th>Student ID</th><th>Full name</th><th>Status</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className={r.problems.length ? "mc-row-bad" : ""}>
                    <td>{r.line}</td>
                    <td><code title={r.wallet}>{r.wallet.length > 14 ? `${r.wallet.slice(0, 8)}...${r.wallet.slice(-4)}` : r.wallet || "—"}</code></td>
                    <td>{r.studentId || "—"}</td>
                    <td>{r.fullName || "—"}</td>
                    <td>{rowStatus(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="ma-btn"
            style={{ marginTop: 12 }}
            onClick={handleSubmit}
            disabled={pending || checking || !eventId || willSend === 0 || !roles.isIssuer}
          >
            {pending ? "Sending..." : `Send ${txCount} transaction${txCount === 1 ? "" : "s"} for event #${eventId || "?"}`}
          </button>
        </>
      )}

      {issued.length > 0 && (
        <div className="mb-hash-box">
          <strong>{issued.length} certificates issued (badge #{issued[0].badgeId}–#{issued[issued.length - 1].badgeId})</strong>
          <button className="ma-btn ma-btn-secondary" onClick={() => downloadZip()}>Download certificates (.zip)</button>
        </div>
      )}
    </section>
  );
}

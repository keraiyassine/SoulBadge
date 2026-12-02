import React, { useEffect, useMemo, useState } from "react";
import { strToU8, zipSync } from "fflate";
import { CheckCircle2, CircleSlash, Download, FileSpreadsheet, Loader2, Send, Upload, XCircle } from "lucide-react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { formatContractError } from "../../utils/contractErrors.js";
import { Address, Alert, Status } from "../../components/ui.jsx";
import { certificateFileName, createCertificate, downloadFile } from "../moduleB/certificate.js";
import { badgeIdsFromReceipt, saveCertificates } from "../moduleB/badgeUtils.js";
import { TEMPLATE_CSV, chunk, readAttendees } from "./csv.js";

function zipCertificates(eventId, certs) {
  const files = Object.fromEntries(certs.map((c) => [certificateFileName(c), strToU8(JSON.stringify(c, null, 2))]));
  files["manifest.csv"] = strToU8(
    "badgeId,wallet,studentId,fullName\n" +
      certs.map((c) => `${c.badgeId},${c.recipient},${c.studentId},"${c.fullName.replace(/"/g, '""')}"`).join("\n")
  );
  downloadFile(`event-${eventId}-certificates.zip`, new Blob([zipSync(files)], { type: "application/zip" }));
}

export default function BatchUploader({ events, onRefresh }) {
  const { readContract, writeContract, contractAddress, expectedChainId, roles } = useWeb3();
  const [eventId, setEventId] = useState("");
  const [rows, setRows] = useState([]);
  const [version, setVersion] = useState(0);
  const [withPoints, setWithPoints] = useState(true);
  const [withBadges, setWithBadges] = useState(true);
  const [maxBatch, setMaxBatch] = useState(50);
  const [checking, setChecking] = useState(false);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState(null);
  const [issued, setIssued] = useState([]);

  const event = events.find((e) => String(e.eventId) === eventId);

  useEffect(() => {
    readContract?.MAX_BATCH_SIZE().then((n) => setMaxBatch(Number(n))).catch(() => {});
  }, [readContract]);

  useEffect(() => {
    if (!readContract || !eventId || !rows.length) return;
    let alive = true;
    setChecking(true);
    Promise.all(
      rows.map(async (r) => {
        if (r.problems.length) return r;
        const [claimed, hasBadge] = await Promise.all([
          readContract.hasClaimed(BigInt(eventId), r.wallet),
          readContract.hasEventBadge(BigInt(eventId), r.wallet),
        ]);
        return { ...r, claimed, hasBadge };
      })
    )
      .then((checked) => alive && setRows(checked))
      .catch(() => alive && setStatus({ type: "error", text: "Could not check the rows on-chain." }))
      .finally(() => alive && setChecking(false));
    return () => { alive = false; };
  }, [readContract, eventId, version]);

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setStatus(null);
    setIssued([]);
    try {
      setRows(readAttendees(await file.text()));
      setVersion((v) => v + 1);
    } catch (err) {
      setRows([]);
      setStatus({ type: "error", text: err.message });
    }
  }

  const valid = rows.filter((r) => !r.problems.length);
  const pointRows = useMemo(() => (withPoints ? valid.filter((r) => !r.claimed) : []), [rows, withPoints]);
  const badgeRows = useMemo(() => (withBadges ? valid.filter((r) => !r.hasBadge) : []), [rows, withBadges]);
  const txCount = Math.ceil(pointRows.length / maxBatch) + Math.ceil(badgeRows.length / maxBatch);

  async function send() {
    setPending(true);
    setStatus(null);
    const certs = [];
    try {
      for (const group of chunk(pointRows, maxBatch)) {
        setStatus({ type: "info", text: `Awarding points to ${group.length} students...` });
        await (await writeContract.batchAwardPoints(group.map((r) => r.wallet), BigInt(eventId))).wait();
      }
      for (const group of chunk(badgeRows, maxBatch)) {
        setStatus({ type: "info", text: `Issuing ${group.length} certificates...` });
        const built = group.map((r) => createCertificate({ ...r, eventId, eventName: event.name, recipient: r.wallet }));
        const receipt = await (
          await writeContract.batchIssueBadges(group.map((r) => r.wallet), BigInt(eventId), built.map((b) => b.metadataHash))
        ).wait();
        const ids = badgeIdsFromReceipt(receipt, writeContract);
        built.forEach((b, i) => certs.push({ ...b.certificate, badgeId: ids[i], contract: contractAddress, chainId: expectedChainId }));
      }
      saveCertificates(certs);
      if (certs.length) zipCertificates(eventId, certs);
      setStatus({ type: "success", text: `Done: ${pointRows.length} students rewarded, ${certs.length} certificates issued.` });
      onRefresh?.();
    } catch (err) {
      saveCertificates(certs);
      setStatus({ type: "error", text: formatContractError(err, writeContract) });
    } finally {
      setIssued(certs);
      setPending(false);
      setVersion((v) => v + 1);
    }
  }

  function rowState(r) {
    if (r.problems.length) return <span className="tag tag-bad"><XCircle size={13} />{r.problems.join(", ")}</span>;
    if (!eventId) return <span className="tag">Choose an event</span>;
    const skip = [withPoints && r.claimed && "has points", withBadges && r.hasBadge && "has certificate"].filter(Boolean);
    if (skip.length) return <span className="tag tag-warn"><CircleSlash size={13} />Skip: {skip.join(", ")}</span>;
    return <span className="tag tag-ok"><CheckCircle2 size={13} />Ready</span>;
  }

  return (
    <section className="card">
      <div className="card-head">
        <h3><FileSpreadsheet size={18} />Batch upload</h3>
        <a className="btn btn-ghost btn-sm" href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE_CSV)}`} download="template.csv">
          <Download size={14} />Template
        </a>
      </div>
      <p className="sub">Reward a whole event from a CSV file with the columns wallet, studentId and fullName.</p>

      <div className="stack">
        {!roles.isIssuer && <Alert>You can preview a file, but only issuer wallets can send it.</Alert>}
        <Status value={status} />

        <div className="grid">
          <label className="label">Event
            <select className="input" value={eventId} onChange={(e) => { setEventId(e.target.value); setVersion((v) => v + 1); }} disabled={pending}>
              <option value="">Select an event</option>
              {events.filter((e) => e.active).map((e) => (
                <option key={e.eventId} value={e.eventId}>{e.name} · {e.pointReward} pts</option>
              ))}
            </select>
          </label>
          <label className="label">Attendees
            <span className="drop" style={{ padding: "9px 14px" }}>
              <Upload size={18} />Choose a CSV file
              <input type="file" accept=".csv,text/csv" onChange={onFile} disabled={pending} />
            </span>
          </label>
        </div>

        <div className="row">
          <div className="segmented">
            <button className={withPoints ? "active" : ""} onClick={() => setWithPoints(!withPoints)}>Points</button>
            <button className={withBadges ? "active" : ""} onClick={() => setWithBadges(!withBadges)}>Certificates</button>
          </div>
          {rows.length > 0 && (
            <div className="stats" style={{ margin: 0 }}>
              <span className="tag">{rows.length} rows</span>
              <span className="tag tag-ok">{valid.length} valid</span>
              {rows.length > valid.length && <span className="tag tag-bad">{rows.length - valid.length} invalid</span>}
              {checking && <Loader2 size={16} className="spin" />}
            </div>
          )}
        </div>

        {rows.length > 0 && (
          <div className="table-wrap" style={{ maxHeight: 340 }}>
            <table className="table">
              <thead><tr><th>#</th><th>Wallet</th><th>Student ID</th><th>Name</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line}>
                    <td>{r.line}</td>
                    <td>{r.wallet.length === 42 ? <Address value={r.wallet} /> : <code>{r.wallet || "-"}</code>}</td>
                    <td>{r.studentId || "-"}</td>
                    <td>{r.fullName || "-"}</td>
                    <td>{rowState(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > 0 && (
          <div className="row">
            <button className="btn" onClick={send} disabled={pending || checking || !event || !txCount || !roles.isIssuer || !writeContract}>
              {pending ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
              Send {txCount} transaction{txCount === 1 ? "" : "s"}
            </button>
            {issued.length > 0 && (
              <button className="btn btn-ghost" onClick={() => zipCertificates(eventId, issued)}>
                <Download size={16} />{issued.length} certificates (.zip)
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

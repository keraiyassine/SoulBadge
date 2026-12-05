import React, { useEffect, useState } from "react";
import { strToU8, zipSync } from "fflate";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { formatContractError } from "../../utils/contractErrors.js";
import { Address, Note, Panel, Spinner } from "../../components/ui.jsx";
import { certificateFileName, createCertificate, downloadFile } from "../moduleB/certificate.js";
import { badgeIdsFromReceipt, saveCertificates } from "../moduleB/badgeUtils.js";
import { TEMPLATE_CSV, chunk, readAttendees } from "./csv.js";

function zipCertificates(eventId, certs) {
  const files = Object.fromEntries(certs.map((c) => [certificateFileName(c), strToU8(JSON.stringify(c, null, 2))]));
  files["list.csv"] = strToU8(
    "badgeId,wallet,studentId,fullName\n" +
      certs.map((c) => `${c.badgeId},${c.recipient},${c.studentId},"${c.fullName.replace(/"/g, '""')}"`).join("\n")
  );
  downloadFile(`event-${eventId}-certificates.zip`, new Blob([zipSync(files)], { type: "application/zip" }));
}

export default function BatchUploader({ events, clubs = [], onRefresh }) {
  const { account, readContract, writeContract, contractAddress, expectedChainId, roles } = useWeb3();
  const [eventId, setEventId] = useState("");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]);
  const [version, setVersion] = useState(0);
  const [withPoints, setWithPoints] = useState(true);
  const [withBadges, setWithBadges] = useState(true);
  const [maxBatch, setMaxBatch] = useState(50);
  const [checking, setChecking] = useState(false);
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState(null);
  const [issued, setIssued] = useState([]);
  const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));
  const eligibleEvents = events.filter((e) => e.active && (!roles.isIssuer || e.clubId === roles.issuerClubId));
  const event = events.find((e) => String(e.eventId) === eventId);

  useEffect(() => {
    readContract?.MAX_BATCH_SIZE().then((n) => setMaxBatch(Number(n))).catch(() => {});
  }, [readContract]);

  useEffect(() => {
    setEventId("");
  }, [roles.issuerClubId]);

  useEffect(() => {
    if (!readContract || !eventId || !rows.length) return;
    let alive = true;
    setChecking(true);
    Promise.all(rows.map(async (r) => {
      if (r.problems.length) return r;
      const [claimed, hasBadge] = await Promise.all([
        readContract.hasClaimed(BigInt(eventId), r.wallet),
        readContract.hasEventBadge(BigInt(eventId), r.wallet),
      ]);
      return { ...r, claimed, hasBadge };
    }))
      .then((checked) => alive && setRows(checked))
      .catch(() => alive && setNote({ type: "error", text: "Could not check the list against the blockchain." }))
      .finally(() => alive && setChecking(false));
    return () => { alive = false; };
  }, [readContract, eventId, version]);

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setNote(null);
    setIssued([]);
    try {
      setRows(readAttendees(await file.text()));
      setFileName(file.name);
      setVersion((v) => v + 1);
    } catch (err) {
      setRows([]);
      setFileName("");
      setNote({ type: "error", text: err.message });
    }
  }

  const isSelf = (r) => Boolean(account && r.wallet.toLowerCase() === account.toLowerCase());
  const valid = rows.filter((r) => !r.problems.length && !isSelf(r));
  const pointRows = withPoints ? valid.filter((r) => !r.claimed) : [];
  const badgeRows = withBadges ? valid.filter((r) => !r.hasBadge) : [];
  const txCount = Math.ceil(pointRows.length / maxBatch) + Math.ceil(badgeRows.length / maxBatch);

  async function send() {
    setPending(true);
    setNote(null);
    const certs = [];
    try {
      for (const group of chunk(pointRows, maxBatch)) {
        await (await writeContract.batchAwardPoints(group.map((r) => r.wallet), BigInt(eventId))).wait();
      }
      for (const group of chunk(badgeRows, maxBatch)) {
        const built = group.map((r) => createCertificate({ ...r, eventId, eventName: event.name, recipient: r.wallet }));
        const receipt = await (
          await writeContract.batchIssueBadges(group.map((r) => r.wallet), BigInt(eventId), built.map((b) => b.metadataHash))
        ).wait();
        const ids = badgeIdsFromReceipt(receipt, writeContract);
        built.forEach((b, i) => certs.push({ ...b.certificate, badgeId: ids[i], contract: contractAddress, chainId: expectedChainId }));
      }
      if (certs.length) zipCertificates(eventId, certs);
      const parts = [pointRows.length && `${pointRows.length} students got ${event.pointReward} points`, certs.length && `${certs.length} certificates were issued`];
      setNote({ type: "success", text: `${parts.filter(Boolean).join(" and ")}.` });
      onRefresh?.();
    } catch (err) {
      setNote({ type: "error", text: formatContractError(err, writeContract) });
    } finally {
      saveCertificates(certs);
      setIssued(certs);
      setPending(false);
      setVersion((v) => v + 1);
    }
  }

  function state(r) {
    if (r.problems.length) return <span className="status status-bad">{r.problems.join(", ")}</span>;
    if (isSelf(r)) return <span className="status status-skip">Skipped, issuer cannot self-award</span>;
    if (!eventId) return <span className="status">Waiting for event</span>;
    const done = [withPoints && r.claimed && "has points", withBadges && r.hasBadge && "has certificate"].filter(Boolean);
    if (done.length) return <span className="status status-skip">Skipped, {done.join(" and ")}</span>;
    return <span className="status status-ok">Ready</span>;
  }

  return (
    <Panel
      title="Upload a list"
      action={<a className="link small" href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE_CSV)}`} download="soulbadge-list.csv">Example file</a>}
      flush
    >
      <div className="panel-body">
        {!roles.isIssuer && <Note>You can preview a list, but only an issuer can send it.</Note>}
        {note && <Note type={note.type}>{note.text}</Note>}
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          <label className="field" style={{ flex: 2, minWidth: 200 }}>Event
            <select className="input" value={eventId} disabled={pending}
              onChange={(e) => { setEventId(e.target.value); setVersion((v) => v + 1); }}>
              <option value="">Choose…</option>
              {eligibleEvents.map((e) => (
                <option key={e.eventId} value={e.eventId}>
                  {e.name} ({e.pointReward}){!roles.isIssuer && clubsById[e.clubId] ? ` · ${clubsById[e.clubId].name}` : ""}
                </option>
              ))}
            </select>
          </label>
          <span className="btn btn-secondary file-pick">
            {fileName || "Choose CSV file"}
            <input type="file" accept=".csv,text/csv" onChange={onFile} disabled={pending} />
          </span>
        </div>
        <div className="checks">
          <label><input type="checkbox" checked={withPoints} onChange={(e) => setWithPoints(e.target.checked)} />Give points</label>
          <label><input type="checkbox" checked={withBadges} onChange={(e) => setWithBadges(e.target.checked)} />Issue certificates</label>
          {rows.length > 0 && (
            <span className="muted" style={{ marginLeft: "auto" }}>
              {checking ? "Checking…" : `${valid.length} of ${rows.length} rows usable`}
            </span>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="table-scroll" style={{ borderTop: "1px solid var(--line)" }}>
          <table className="table">
            <thead><tr><th>Line</th><th>Name</th><th>Student ID</th><th>Wallet</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.line}>
                  <td className="muted num">{r.line}</td>
                  <td>{r.fullName || <span className="muted">missing</span>}</td>
                  <td className="num">{r.studentId || <span className="muted">missing</span>}</td>
                  <td>{r.wallet.length === 42 ? <Address value={r.wallet} /> : <code>{r.wallet || "missing"}</code>}</td>
                  <td>{state(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {rows.length > 0 && (
        <div className="panel-body" style={{ borderTop: "1px solid var(--line)", flexDirection: "row", alignItems: "center" }}>
          <button className="btn" onClick={send} disabled={pending || checking || !event || !txCount || !roles.isIssuer || !writeContract}>
            {pending && <Spinner />}
            {txCount ? `Send (${txCount} transaction${txCount > 1 ? "s" : ""})` : "Nothing to send"}
          </button>
          {issued.length > 0 && (
            <button className="link small" onClick={() => zipCertificates(eventId, issued)}>Download the {issued.length} certificates again</button>
          )}
        </div>
      )}
    </Panel>
  );
}

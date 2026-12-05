import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Address, Note, Panel, Spinner } from "../../components/ui.jsx";
import { Medal } from "./BadgeGallery.jsx";
import { hashFromCertificate } from "./certificate.js";
import { badgeTitle, clubLabel, formatDate, toBadge, TIER_NAMES } from "./badgeUtils.js";

function Facts({ badge, eventsById, clubsById, cert }) {
  return (
    <dl className="facts">
      {cert && <><dt>Name</dt><dd>{cert.fullName}</dd><dt>Student ID</dt><dd>{cert.studentId}</dd></>}
      <dt>Badge</dt><dd>#{badge.badgeId} · {badgeTitle(badge, eventsById)}</dd>
      <dt>Club</dt><dd>{clubLabel(badge.clubId, clubsById)}</dd>
      <dt>Status</dt>
      <dd>
        <span className={`status ${badge.revoked ? "status-bad" : "status-ok"}`}>
          {badge.revoked ? "Revoked" : "Active"}
        </span>
      </dd>
      {badge.revoked && (
        <>
          <dt>Reason</dt><dd>{badge.revocationReason}</dd>
          <dt>Revoked by</dt><dd><Address value={badge.revokedBy} full /></dd>
          <dt>Revoked on</dt><dd>{formatDate(badge.revokedAt)}</dd>
        </>
      )}
      <dt>Type</dt><dd>{badge.isTier ? `${TIER_NAMES[badge.tier]} tier` : "Event certificate"}</dd>
      <dt>Holder</dt><dd><Address value={badge.recipient} full /></dd>
      <dt>Issued by</dt><dd><Address value={badge.issuer} full /></dd>
      <dt>Date</dt><dd>{formatDate(badge.issuedAt)}</dd>
    </dl>
  );
}

const notFound = (err) => /BadgeNotFound/.test(err?.revert?.name || err?.message || "");

export default function PublicVerifier({ events = [], clubs = [], initialBadgeId = "" }) {
  const { readContract, contractAddress } = useWeb3();
  const [query, setQuery] = useState(initialBadgeId);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const eventsById = Object.fromEntries(events.map((e) => [e.eventId, e]));
  const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));

  async function run(task) {
    if (!readContract) return;
    setBusy(true);
    setResult(null);
    try {
      setResult(await task());
    } catch (err) {
      setResult({ error: notFound(err) ? "There is no badge with this number." : "Could not reach the blockchain." });
    } finally {
      setBusy(false);
    }
  }

  const search = (value) => run(async () => {
    const v = String(value).trim();
    if (ethers.isAddress(v)) return { wallet: ethers.getAddress(v), badges: (await readContract.getStudentBadges(v)).map(toBadge) };
    if (!/^\d+$/.test(v)) return { error: "Type a badge number or a wallet address." };
    return { badge: toBadge(await readContract.getBadge(BigInt(v))) };
  });

  useEffect(() => {
    if (initialBadgeId && readContract) search(initialBadgeId);
  }, [initialBadgeId, readContract]);

  function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    run(async () => {
      let cert;
      try { cert = JSON.parse(await file.text()); } catch { return { error: "This file is not a SoulBadge certificate." }; }
      const id = String(cert.badgeId ?? "");
      if (!/^\d+$/.test(id)) return { error: "This file has no badge number." };
      const badge = await readContract.getBadge(BigInt(id)).then(toBadge).catch(() => null);
      if (!badge) return { error: "There is no badge with this number." };
      if (cert.contract && contractAddress && cert.contract.toLowerCase() !== contractAddress.toLowerCase()) {
        return { cert, badge, valid: false, reason: "It was issued by a different SoulBadge contract." };
      }
      let hash;
      try { hash = hashFromCertificate(cert); } catch { return { cert, badge, valid: false, reason: "Some fields are missing from the file." }; }
      if (badge.revoked) {
        const hashMatches = hash.toLowerCase() === badge.metadataHash.toLowerCase();
        return {
          cert,
          badge,
          valid: false,
          revoked: true,
          hashMatches,
          reason: hashMatches
            ? `Revoked on-chain: ${badge.revocationReason}`
            : `Revoked on-chain (${badge.revocationReason}), and this file does not match the original hash.`,
        };
      }
      const valid = await readContract.verifyBadgeHash(BigInt(id), hash);
      return { cert, badge, valid, reason: valid ? "" : "The file was changed after it was issued." };
    });
  }

  return (
    <>
      <Panel title="Check a badge">
        <form style={{ display: "flex", gap: 8 }} onSubmit={(e) => { e.preventDefault(); search(query); }}>
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Badge number or wallet address" />
          <button className="btn" disabled={busy}>{busy && <Spinner />}Check</button>
        </form>
        <div className="small muted">
          Got a certificate file?{" "}
          <span className="file-pick link">Upload it<input type="file" accept=".json" onChange={upload} /></span>
          {" "}and we will compare it with the blockchain. No wallet needed.
        </div>
      </Panel>

      {result?.error && <Note type="error">{result.error}</Note>}

      {result?.valid !== undefined && (
        <Panel>
          <div className={`verdict ${result.valid ? "verdict-ok" : "verdict-bad"}`}>
            {result.valid ? <ShieldCheck size={22} /> : <ShieldAlert size={22} />}
            {result.revoked
              ? "This certificate has been revoked"
              : result.valid
                ? "This certificate is genuine"
                : "This certificate is not genuine"}
          </div>
          {result.reason && <div className="muted">{result.reason}</div>}
          <Facts badge={result.badge} eventsById={eventsById} clubsById={clubsById} cert={result.valid || (result.revoked && result.hashMatches) ? result.cert : null} />
        </Panel>
      )}

      {result?.badge && result.valid === undefined && (
        <Panel>
          <div className={`verdict ${result.badge.revoked ? "verdict-bad" : "verdict-ok"}`}>
            {result.badge.revoked ? <ShieldAlert size={22} /> : <ShieldCheck size={22} />}
            {result.badge.revoked ? `Badge #${result.badge.badgeId} has been revoked` : `Badge #${result.badge.badgeId} exists`}
          </div>
          <Facts badge={result.badge} eventsById={eventsById} clubsById={clubsById} />
          {!result.badge.revoked && (
            <div className="muted small">To confirm who it belongs to, upload the holder's certificate file.</div>
          )}
        </Panel>
      )}

      {result?.wallet && (
        <Panel title={<>Badges of <Address value={result.wallet} /></>} flush>
          {result.badges.length === 0 ? <div className="panel-empty">This wallet has no badges.</div> : (
            <ul className="list">
              {result.badges.map((b) => (
                <li key={b.badgeId} className="item">
                  <Medal badge={b} eventsById={eventsById} />
                  <div className="item-main">
                    <div className="item-title">{badgeTitle(b, eventsById)}</div>
                    <div className="item-sub">
                      #{b.badgeId} · {clubLabel(b.clubId, clubsById)} · {formatDate(b.issuedAt)}
                      {b.revoked ? ` · Revoked: ${b.revocationReason}` : ""}
                    </div>
                  </div>
                  {b.revoked && <span className="status status-bad">Revoked</span>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </>
  );
}

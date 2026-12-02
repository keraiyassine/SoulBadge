import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { BadgeCheck, FileUp, Loader2, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Address, Alert } from "../../components/ui.jsx";
import { hashFromCertificate } from "./certificate.js";
import { badgeTitle, formatDate, toBadge, TIER_NAMES } from "./badgeUtils.js";

function BadgeDetails({ badge, eventsById }) {
  return (
    <dl className="kv">
      <dt>Credential</dt><dd>{badgeTitle(badge, eventsById)}</dd>
      <dt>Type</dt><dd>{badge.isTier ? `${TIER_NAMES[badge.tier]} tier` : "Event certificate"}</dd>
      <dt>Holder</dt><dd><Address value={badge.recipient} full /></dd>
      <dt>Issuer</dt><dd><Address value={badge.issuer} full /></dd>
      <dt>Issued</dt><dd>{formatDate(badge.issuedAt)}</dd>
    </dl>
  );
}

const isNotFound = (err) => err?.revert?.name === "BadgeNotFound" || /BadgeNotFound/.test(err?.message || "");

export default function PublicVerifier({ events = [], initialBadgeId = "" }) {
  const { readContract, contractAddress } = useWeb3();
  const [query, setQuery] = useState(initialBadgeId);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const eventsById = Object.fromEntries(events.map((e) => [e.eventId, e]));

  async function run(task) {
    if (!readContract) return setResult({ error: "No contract is deployed on the local node." });
    setBusy(true);
    setResult(null);
    try {
      setResult(await task());
    } catch (err) {
      setResult({ error: isNotFound(err) ? "This badge does not exist." : err.message || "Could not reach the local node." });
    } finally {
      setBusy(false);
    }
  }

  const lookup = (value) => run(async () => {
    const v = String(value).trim();
    if (ethers.isAddress(v)) {
      const badges = (await readContract.getStudentBadges(v)).map(toBadge);
      return { wallet: ethers.getAddress(v), badges };
    }
    if (!/^\d+$/.test(v)) return { error: "Enter a badge number or a wallet address." };
    return { badge: toBadge(await readContract.getBadge(BigInt(v))) };
  });

  useEffect(() => {
    if (initialBadgeId && readContract) lookup(initialBadgeId);
  }, [initialBadgeId, readContract]);

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    run(async () => {
      let cert;
      try {
        cert = JSON.parse(await file.text());
      } catch {
        return { error: "This file is not a valid certificate." };
      }
      const id = String(cert.badgeId ?? query).trim();
      if (!/^\d+$/.test(id)) return { error: "The certificate has no badge number. Type it in the search box first." };
      if (cert.contract && contractAddress && cert.contract.toLowerCase() !== contractAddress.toLowerCase()) {
        return { cert, valid: false, reason: "This certificate was issued by a different contract." };
      }
      let hash;
      try {
        hash = hashFromCertificate(cert);
      } catch (err) {
        return { cert, valid: false, reason: `The certificate is incomplete: ${err.message}.` };
      }
      const valid = await readContract.verifyBadgeHash(BigInt(id), hash);
      const badge = await readContract.getBadge(BigInt(id)).then(toBadge).catch(() => null);
      const reason = valid ? "" : badge ? "The file was changed after it was issued, or it belongs to another badge." : "This badge does not exist.";
      return { cert, valid, badge, hash, reason };
    });
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head"><h3><BadgeCheck size={18} />Verify a credential</h3></div>
        <p className="sub">Anyone can check a credential. No wallet is needed.</p>
        <form className="row" onSubmit={(e) => { e.preventDefault(); lookup(query); }}>
          <input className="input" style={{ flex: 1 }} value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Badge number or wallet address" />
          <button className="btn" disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" /> : <Search size={16} />}Search
          </button>
        </form>
        <label className="drop" style={{ marginTop: 12 }}>
          <FileUp size={22} />
          <span><strong>Upload a certificate file</strong><br />We recompute its fingerprint and compare it with the blockchain.</span>
          <input type="file" accept=".json,application/json" onChange={upload} disabled={busy} />
        </label>
      </section>

      {result?.error && <Alert type="error">{result.error}</Alert>}

      {result?.badge && result.valid === undefined && (
        <section className="card">
          <Alert type="success">Badge #{result.badge.badgeId} is recorded on the blockchain.</Alert>
          <div style={{ marginTop: 14 }}><BadgeDetails badge={result.badge} eventsById={eventsById} /></div>
        </section>
      )}

      {result?.wallet && (
        <section className="card">
          <div className="card-head"><h3>Credentials of <Address value={result.wallet} /></h3></div>
          {result.badges.length === 0 ? <p className="sub">This wallet has no badges.</p> : (
            <ul className="feed">
              {result.badges.map((b) => (
                <li key={b.badgeId}>
                  <span className="feed-icon feed-badges"><BadgeCheck size={16} /></span>
                  <div>
                    <div className="feed-text">{badgeTitle(b, eventsById)}</div>
                    <div className="feed-meta">Badge #{b.badgeId} · {formatDate(b.issuedAt)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {result?.valid !== undefined && (
        <section className="card">
          <div className={`verdict ${result.valid ? "verdict-ok" : "verdict-bad"}`}>
            {result.valid ? <ShieldCheck size={28} /> : <ShieldAlert size={28} />}
            <div>
              <strong>{result.valid ? "Authentic certificate" : "Not authentic"}</strong>
              {result.reason && <div style={{ fontSize: "0.88rem" }}>{result.reason}</div>}
            </div>
          </div>
          <dl className="kv">
            <dt>Name</dt><dd>{result.cert.fullName}</dd>
            <dt>Student ID</dt><dd>{result.cert.studentId}</dd>
            {result.hash && <><dt>File fingerprint</dt><dd><code>{result.hash}</code></dd></>}
            {result.badge && <><dt>On-chain fingerprint</dt><dd><code>{result.badge.metadataHash}</code></dd></>}
          </dl>
          {result.badge && result.valid && <div style={{ marginTop: 12 }}><BadgeDetails badge={result.badge} eventsById={eventsById} /></div>}
        </section>
      )}
    </div>
  );
}

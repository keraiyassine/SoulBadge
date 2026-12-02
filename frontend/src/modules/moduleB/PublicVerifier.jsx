import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { hashFromCertificate } from "./certificate.js";
import { badgeTitle, formatDate, KIND_NAMES, TIER_NAMES, toBadge } from "./badgeUtils.js";

/**
 * Wallet-free Public Verifier. Uses only the read-only JSON-RPC contract
 * (no MetaMask), so recruiters or professors can check a credential by:
 *   1. opening a QR link (?verify=<badgeId>),
 *   2. entering a badge ID or a wallet address,
 *   3. uploading the student's JSON certificate (hash recomputed in the browser).
 */
export default function PublicVerifier({ events = [], initialBadgeId = "" }) {
  const { readContract, contractAddress } = useWeb3();
  const [query, setQuery] = useState(initialBadgeId ? String(initialBadgeId) : "");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const eventsById = Object.fromEntries(events.map((e) => [e.eventId, e]));

  async function lookup(q) {
    const value = String(q).trim();
    setResult(null);
    if (!readContract) return setResult({ type: "error", text: "No contract deployed / local node unreachable." });
    if (!value) return;
    setBusy(true);
    try {
      if (ethers.isAddress(value)) {
        const list = (await readContract.getStudentBadges(value)).map(toBadge);
        setResult({ type: "wallet", address: ethers.getAddress(value), badges: list });
      } else if (/^\d+$/.test(value)) {
        const badge = toBadge(await readContract.getBadge(BigInt(value)));
        setResult({ type: "badge", badge });
      } else {
        setResult({ type: "error", text: "Enter a numeric badge ID or a 0x wallet address." });
      }
    } catch (err) {
      const notFound = err?.revert?.name === "BadgeNotFound" || /BadgeNotFound/.test(err?.message || "");
      setResult({
        type: "error",
        text: notFound ? `Badge #${value} does not exist on this chain.` : "Could not reach the local blockchain.",
      });
    } finally {
      setBusy(false);
    }
  }

  // Auto-verify when opened from a QR link.
  useEffect(() => {
    if (initialBadgeId && readContract) lookup(initialBadgeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBadgeId, readContract]);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setResult(null);
    let cert;
    try {
      cert = JSON.parse(await file.text());
    } catch {
      return setResult({ type: "error", text: "That file is not valid JSON." });
    }
    const badgeId = cert.badgeId ?? query.trim();
    if (!/^\d+$/.test(String(badgeId))) {
      return setResult({ type: "error", text: "Certificate has no badgeId. Type the badge ID above, then upload again." });
    }
    if (cert.contract && contractAddress && cert.contract.toLowerCase() !== contractAddress.toLowerCase()) {
      return setResult({ type: "error", text: `This certificate was issued by another contract (${cert.contract}).` });
    }

    let recomputed;
    try {
      recomputed = hashFromCertificate(cert);
    } catch (err) {
      return setResult({ type: "certificate", valid: false, reason: `Malformed certificate: ${err.message}` });
    }

    setBusy(true);
    try {
      const valid = await readContract.verifyBadgeHash(BigInt(badgeId), recomputed);
      let badge = null;
      try {
        badge = toBadge(await readContract.getBadge(BigInt(badgeId)));
      } catch {
        // unknown badge: valid is already false
      }
      setResult({
        type: "certificate",
        valid,
        cert,
        recomputed,
        badge,
        reason: valid
          ? ""
          : badge
            ? "The recomputed hash does not match the one on-chain: the certificate was altered or belongs to another badge."
            : `Badge #${badgeId} does not exist on this chain.`,
      });
    } catch {
      setResult({ type: "error", text: "Could not reach the local blockchain." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ma-stack">
      <section className="card">
        <h3 style={{ marginTop: 0 }}>Public Credential Verifier</h3>
        <p className="mb-muted">No wallet needed. Every check is a free read from the blockchain.</p>
        <form className="ma-row" onSubmit={(e) => { e.preventDefault(); lookup(query); }}>
          <input className="ma-input" style={{ flex: 1 }} value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Badge ID (e.g., 3) or student wallet address (0x...)" />
          <button className="ma-btn" type="submit" disabled={busy}>Look up</button>
        </form>
        <label className="mb-upload">
          <input type="file" accept="application/json,.json" onChange={handleFile} disabled={busy} />
          <span>Or upload a JSON certificate to check it has not been altered</span>
        </label>
      </section>

      {busy && <div className="ma-alert ma-alert-info">Checking the chain...</div>}
      {result?.type === "error" && <div className="ma-alert ma-alert-error">{result.text}</div>}

      {result?.type === "badge" && (
        <section className="card">
          <div className="ma-alert ma-alert-success">Badge #{result.badge.badgeId} is recorded on-chain.</div>
          <BadgeDetails badge={result.badge} eventsById={eventsById} />
          <p className="mb-muted">
            To confirm who it belongs to, upload the holder&apos;s JSON certificate: its hash must match.
          </p>
        </section>
      )}

      {result?.type === "wallet" && (
        <section className="card">
          <h4 style={{ marginTop: 0 }}>{result.badges.length} badge(s) held by <code>{result.address}</code></h4>
          {result.badges.map((b) => (
            <div key={b.badgeId} className="mb-verify-row">
              <strong>#{b.badgeId}</strong> {badgeTitle(b, eventsById)}
              <span className="mb-muted"> · {formatDate(b.issuedAt)}</span>
            </div>
          ))}
        </section>
      )}

      {result?.type === "certificate" && (
        <section className="card">
          <div className={`mb-verdict ${result.valid ? "mb-verdict-ok" : "mb-verdict-bad"}`}>
            {result.valid ? "✔ Authentic certificate" : "✘ Not authentic"}
          </div>
          {result.reason && <p>{result.reason}</p>}
          {result.cert && (
            <dl className="mb-meta">
              <dt>Name</dt><dd>{result.cert.fullName}</dd>
              <dt>Student ID</dt><dd>{result.cert.studentId}</dd>
              <dt>Event ID</dt><dd>{result.cert.eventId}</dd>
              <dt>Recomputed hash</dt><dd><code>{result.recomputed}</code></dd>
              {result.badge && (<><dt>On-chain hash</dt><dd><code>{result.badge.metadataHash}</code></dd></>)}
            </dl>
          )}
          {result.badge && <BadgeDetails badge={result.badge} eventsById={eventsById} />}
        </section>
      )}
    </div>
  );
}

function BadgeDetails({ badge, eventsById }) {
  return (
    <dl className="mb-meta">
      <dt>Credential</dt><dd>{badgeTitle(badge, eventsById)}</dd>
      <dt>Type</dt><dd>{KIND_NAMES[badge.kind]}{badge.kind === 1 ? ` (${TIER_NAMES[badge.tier]})` : ""}</dd>
      <dt>Recipient</dt><dd><code>{badge.recipient}</code></dd>
      <dt>Issuer</dt><dd><code>{badge.issuer}</code></dd>
      <dt>Issued</dt><dd>{formatDate(badge.issuedAt)}</dd>
    </dl>
  );
}

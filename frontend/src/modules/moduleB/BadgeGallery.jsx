import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import QRCode from "qrcode";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { downloadCertificate, verificationLink } from "./certificate.js";
import {
  KIND_NAMES, TIER_NAMES, badgeTitle, formatDate, loadCertificates, shortAddr, toBadge,
} from "./badgeUtils.js";

function BadgeQr({ badgeId }) {
  const [src, setSrc] = useState("");
  const link = verificationLink(badgeId);
  useEffect(() => {
    QRCode.toDataURL(link, { width: 140, margin: 1 }).then(setSrc).catch(() => setSrc(""));
  }, [link]);
  if (!src) return null;
  return (
    <a href={src} download={`soulbadge-badge-${badgeId}-qr.png`} title="Download QR code">
      <img className="mb-qr" src={src} alt={`QR code verifying badge ${badgeId}`} />
    </a>
  );
}

/** Student view: every event and tier badge held by a wallet, with QR verification links. */
export default function BadgeGallery({ events = [], refreshKey }) {
  const { account, readContract } = useWeb3();
  const [lookup, setLookup] = useState("");
  const [badges, setBadges] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const target = lookup.trim() && ethers.isAddress(lookup.trim()) ? lookup.trim() : account;
  const eventsById = Object.fromEntries(events.map((e) => [e.eventId, e]));
  const localCerts = loadCertificates();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setError("");
      if (!readContract || !target) return setBadges([]);
      setLoading(true);
      try {
        const raw = await readContract.getStudentBadges(target);
        if (!cancelled) setBadges(raw.map(toBadge).reverse());
      } catch {
        if (!cancelled) setError("Could not read badges. Is the local node running?");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [readContract, target, refreshKey]);

  return (
    <section className="card">
      <div className="ma-row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <h3 style={{ margin: 0 }}>Earned Credentials</h3>
        <span className="mb-muted">{target ? `${badges.length} badge(s) for ${shortAddr(target)}` : ""}</span>
      </div>

      <label className="ma-label" style={{ marginTop: 12 }}>
        View another wallet (read-only)
        <input className="ma-input" value={lookup} onChange={(e) => setLookup(e.target.value)}
          placeholder="0x... (leave empty for the connected wallet)" />
      </label>

      {error && <div className="ma-alert ma-alert-error">{error}</div>}
      {!target && <p className="mb-muted">Connect MetaMask or enter a wallet address to see badges.</p>}
      {target && !loading && !error && badges.length === 0 && (
        <p className="mb-muted">No badges yet. Attend an event or reach 100 points for Bronze.</p>
      )}
      {loading && <p className="mb-muted">Loading badges...</p>}

      <div className="mb-gallery">
        {badges.map((b) => {
          const cert = localCerts[String(b.badgeId)];
          return (
            <article key={b.badgeId} className={`mb-badge ${b.kind === 1 ? `mb-badge-tier mb-tier-${b.tier}` : ""}`}>
              <div className="mb-badge-head">
                <span className="mb-chip">{b.kind === 1 ? TIER_NAMES[b.tier] : KIND_NAMES[b.kind]}</span>
                <span className="mb-muted">#{b.badgeId}</span>
              </div>
              <h4 className="mb-badge-title">{badgeTitle(b, eventsById)}</h4>
              <dl className="mb-meta">
                <dt>Issued</dt><dd>{formatDate(b.issuedAt)}</dd>
                <dt>Issuer</dt><dd title={b.issuer}>{shortAddr(b.issuer)}</dd>
                <dt>Hash</dt><dd title={b.metadataHash}><code>{b.metadataHash.slice(0, 14)}...</code></dd>
              </dl>
              <BadgeQr badgeId={b.badgeId} />
              <div className="mb-actions">
                <a className="mb-link" href={verificationLink(b.badgeId)} target="_blank" rel="noreferrer">
                  Verification link
                </a>
                {cert && (
                  <button type="button" className="ma-btn ma-btn-secondary" onClick={() => downloadCertificate(cert)}>
                    JSON certificate
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

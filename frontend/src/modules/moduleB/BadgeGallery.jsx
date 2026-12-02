import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import QRCode from "qrcode";
import { Award, Download, ExternalLink, Medal, QrCode } from "lucide-react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Address, Alert, Empty } from "../../components/ui.jsx";
import { downloadCertificate, downloadFile, verificationLink } from "./certificate.js";
import { badgeTitle, formatDate, loadCertificates, toBadge, TIER_NAMES } from "./badgeUtils.js";

function BadgeCard({ badge, eventsById, cert }) {
  const [qr, setQr] = useState("");
  const link = verificationLink(badge.badgeId);

  useEffect(() => {
    QRCode.toDataURL(link, { width: 224, margin: 1 }).then(setQr).catch(() => setQr(""));
  }, [link]);

  return (
    <article className="badge">
      <div className="badge-top">
        <span className={`badge-icon ${badge.isTier ? `tier-${badge.tier}` : ""}`}>
          {badge.isTier ? <Medal size={20} /> : <Award size={20} />}
        </span>
        <span className={`tag ${badge.isTier ? `tier-${badge.tier}` : ""}`}>
          {badge.isTier ? TIER_NAMES[badge.tier] : "Event"} · #{badge.badgeId}
        </span>
      </div>
      <h4>{badgeTitle(badge, eventsById)}</h4>
      <dl className="kv">
        <dt>Issued</dt><dd>{formatDate(badge.issuedAt)}</dd>
        <dt>Issuer</dt><dd><Address value={badge.issuer} /></dd>
      </dl>
      {qr && <img className="badge-qr" src={qr} alt={`QR code for badge ${badge.badgeId}`} />}
      <div className="badge-actions">
        <a className="btn btn-ghost btn-sm" href={link} target="_blank" rel="noreferrer"><ExternalLink size={14} />Verify</a>
        {qr && (
          <button className="btn btn-ghost btn-sm" onClick={() => downloadFile(`badge-${badge.badgeId}-qr.png`, dataUrlToBlob(qr))}>
            <QrCode size={14} />QR
          </button>
        )}
        {cert && (
          <button className="btn btn-ghost btn-sm" onClick={() => downloadCertificate(cert)}><Download size={14} />JSON</button>
        )}
      </div>
    </article>
  );
}

function dataUrlToBlob(url) {
  const bytes = atob(url.split(",")[1]);
  return new Blob([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], { type: "image/png" });
}

export default function BadgeGallery({ events = [], refreshKey }) {
  const { account, readContract } = useWeb3();
  const [lookup, setLookup] = useState("");
  const [badges, setBadges] = useState([]);
  const [error, setError] = useState("");

  const target = ethers.isAddress(lookup.trim()) ? lookup.trim() : account;
  const eventsById = Object.fromEntries(events.map((e) => [e.eventId, e]));
  const certs = loadCertificates();

  useEffect(() => {
    let alive = true;
    setError("");
    if (!readContract || !target) return setBadges([]);
    readContract
      .getStudentBadges(target)
      .then((list) => alive && setBadges(list.map(toBadge).reverse()))
      .catch(() => alive && setError("Could not load badges from the local node."));
    return () => { alive = false; };
  }, [readContract, target, refreshKey]);

  return (
    <section className="card">
      <div className="card-head">
        <h3><Award size={18} />Credentials</h3>
        {target && <span className="tag">{badges.length} badges</span>}
      </div>
      <p className="sub">Event certificates and tier milestones held by this wallet.</p>
      <input
        className="input"
        style={{ marginBottom: 16 }}
        value={lookup}
        onChange={(e) => setLookup(e.target.value)}
        placeholder="Look up another wallet (0x...)"
      />
      {error && <Alert type="error">{error}</Alert>}
      {!target ? (
        <Empty icon={Award} title="No wallet selected">Connect your wallet or paste an address.</Empty>
      ) : badges.length === 0 && !error ? (
        <Empty icon={Award} title="No badges yet">Attend an event or reach 100 points to earn Bronze.</Empty>
      ) : (
        <div className="badges">
          {badges.map((b) => <BadgeCard key={b.badgeId} badge={b} eventsById={eventsById} cert={certs[b.badgeId]} />)}
        </div>
      )}
    </section>
  );
}

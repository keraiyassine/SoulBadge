import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, ExternalLink, QrCode } from "lucide-react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Modal, Panel } from "../../components/ui.jsx";
import { downloadCertificate, downloadFile, verificationLink } from "./certificate.js";
import { badgeTitle, clubLabel, formatDate, loadCertificates, toBadge } from "./badgeUtils.js";

export function Medal({ badge, eventsById }) {
  const label = badge.isTier ? "" : (eventsById?.[badge.eventId]?.name || "E").slice(0, 1).toUpperCase();
  return <span className={`medal ${badge.isTier ? `medal-${badge.tier}` : ""}`}>{label}</span>;
}

function QrDialog({ badge, onClose }) {
  const [src, setSrc] = useState("");
  const link = verificationLink(badge.badgeId);
  useEffect(() => { QRCode.toDataURL(link, { width: 440, margin: 1 }).then(setSrc); }, [link]);
  const save = () => fetch(src).then((r) => r.blob()).then((b) => downloadFile(`badge-${badge.badgeId}.png`, b));
  return (
    <Modal onClose={onClose}>
      <div style={{ fontWeight: 600 }}>Badge #{badge.badgeId}</div>
      {src && <img src={src} alt="Verification QR code" />}
      <div className="muted small">Anyone who scans this can check the badge.</div>
      <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <button className="btn btn-secondary btn-sm" onClick={save}>Save image</button>
        <button className="btn btn-sm" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}

export default function BadgeGallery({ events = [], clubs = [], refreshKey }) {
  const { account, readContract } = useWeb3();
  const [badges, setBadges] = useState(null);
  const [qrFor, setQrFor] = useState(null);
  const eventsById = Object.fromEntries(events.map((e) => [e.eventId, e]));
  const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));
  const certs = loadCertificates();

  useEffect(() => {
    let alive = true;
    if (!readContract || !account) return setBadges(null);
    readContract.getStudentBadges(account)
      .then((list) => alive && setBadges(list.map(toBadge).reverse()))
      .catch(() => alive && setBadges([]));
    return () => { alive = false; };
  }, [readContract, account, refreshKey]);

  if (!account) return null;

  return (
    <Panel title="Badges" action={badges?.length ? <span className="muted small">{badges.length}</span> : null} flush>
      {!badges?.length ? (
        <div className="panel-empty">No badges yet. Clubs give certificates for events, and you get a tier badge when you reach Bronze.</div>
      ) : (
        <ul className="list">
          {badges.map((b) => (
            <li key={b.badgeId} className="item">
              <Medal badge={b} eventsById={eventsById} />
              <div className="item-main">
                <div className="item-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span>{badgeTitle(b, eventsById)}</span>
                  {b.revoked && <span className="status status-bad">Revoked</span>}
                </div>
                <div className="item-sub">
                  {b.isTier ? "Tier" : clubLabel(b.clubId, clubsById)} · {formatDate(b.issuedAt)}
                  {b.revoked ? ` · Revoked: ${b.revocationReason}` : ""}
                </div>
              </div>
              <div className="item-side">
                {certs[b.badgeId] && (
                  <button className="icon-btn" title="Download certificate file" onClick={() => downloadCertificate(certs[b.badgeId])}>
                    <Download size={16} />
                  </button>
                )}
                <button className="icon-btn" title="Show QR code" onClick={() => setQrFor(b)}><QrCode size={16} /></button>
                <a className="icon-btn" title="Open verification page" href={verificationLink(b.badgeId)} target="_blank" rel="noreferrer">
                  <ExternalLink size={16} />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
      {qrFor && <QrDialog badge={qrFor} onClose={() => setQrFor(null)} />}
    </Panel>
  );
}

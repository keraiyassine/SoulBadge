import React, { useEffect, useState } from "react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { Address, Note, Panel, Spinner, useTx } from "../../components/ui.jsx";
import { badgeTitle, clubLabel, formatDate, toBadge } from "./badgeUtils.js";

export default function RevokeBadgeForm({ events = [], clubs = [], onRefresh }) {
  const { account, roles, readContract } = useWeb3();
  const { run, pending, note } = useTx();
  const [badgeId, setBadgeId] = useState("");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState(null);
  const [lookupError, setLookupError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const eventsById = Object.fromEntries(events.map((e) => [e.eventId, e]));
  const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));

  useEffect(() => {
    const id = badgeId.trim();
    if (!readContract || !/^\d+$/.test(id) || Number(id) === 0) {
      setPreview(null);
      setLookupError("");
      return;
    }
    let alive = true;
    readContract
      .getBadge(BigInt(id))
      .then((b) => {
        if (!alive) return;
        setPreview(toBadge(b));
        setLookupError("");
      })
      .catch(() => {
        if (!alive) return;
        setPreview(null);
        setLookupError("No badge exists with this number.");
      });
    return () => {
      alive = false;
    };
  }, [badgeId, readContract, reloadTick]);

  const clubIsActive = !preview || preview.clubId === 0 || clubsById[preview.clubId]?.active !== false;
  const isClubAdminForBadge =
    Boolean(preview && preview.clubId > 0 && clubIsActive && roles.isClubAdmin) &&
    roles.clubAdminClubId === preview.clubId;
  const isOriginalIssuer =
    Boolean(account && preview && clubIsActive && roles.isIssuer) &&
    preview.issuer.toLowerCase() === account.toLowerCase() &&
    roles.issuerClubId === preview.clubId;
  const canRevoke = roles.isAdmin || isClubAdminForBadge || isOriginalIssuer;

  function submit(e) {
    e.preventDefault();
    const id = badgeId.trim();
    const text = reason.trim();
    run(
      (c) => c.revokeBadge(BigInt(id), text),
      () => {
        setReason("");
        setReloadTick((t) => t + 1);
        onRefresh?.();
        return `Badge #${id} revoked.`;
      }
    );
  }

  return (
    <Panel title="Revoke badge">
      <form style={{ display: "flex", flexDirection: "column", gap: 14 }} onSubmit={submit}>
        {note}
        {preview && preview.isTier && (
          <Note>
            Badge #{preview.badgeId} is a global milestone tier badge derived from immutable soulbound points and cannot be revoked.
          </Note>
        )}
        {preview && !preview.isTier && !preview.revoked && account && !canRevoke && (
          <Note>
            {clubIsActive
              ? `Only the Super Admin, ${clubLabel(preview.clubId, clubsById)}'s Club Admin, or the original issuer can revoke badge #${preview.badgeId}; the contract will reject this wallet.`
              : `${clubLabel(preview.clubId, clubsById)} is currently paused — only the Super Admin can revoke badge #${preview.badgeId}.`}
          </Note>
        )}
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          <label className="field" style={{ flex: 1, minWidth: 110 }}>Badge ID
            <input
              className="input num"
              type="number"
              min="1"
              value={badgeId}
              onChange={(e) => setBadgeId(e.target.value)}
              placeholder="e.g. 2"
              required
              disabled={pending}
            />
          </label>
          <label className="field" style={{ flex: 3, minWidth: 220 }}>Reason (max 200 chars)
            <input
              className="input"
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Issued to wrong wallet / typo in name"
              required
              disabled={pending}
            />
          </label>
          <button
            className="btn"
            disabled={pending || !badgeId.trim() || !reason.trim() || preview?.revoked || preview?.isTier}
          >
            {pending && <Spinner />}Revoke badge
          </button>
        </div>
        <div className="small muted">
          Revocation reasons are stored publicly on-chain — never include student names, emails, or student IDs.
        </div>

        {lookupError && <div className="small muted">{lookupError}</div>}

        {preview && (
          <div className="note" style={{ flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: 10 }}>
              <strong>#{preview.badgeId} · {badgeTitle(preview, eventsById)}</strong>
              <span className={`status ${preview.revoked ? "status-bad" : "status-ok"}`}>
                {preview.revoked ? "Revoked" : "Active"}
              </span>
            </div>
            <div className="small muted">
              Club: {clubLabel(preview.clubId, clubsById)} · Holder: <Address value={preview.recipient} /> · Issuer: <Address value={preview.issuer} />
            </div>
            {preview.revoked && (
              <div className="small" style={{ color: "var(--red)" }}>
                Reason: {preview.revocationReason} ({formatDate(preview.revokedAt)})
              </div>
            )}
          </div>
        )}
      </form>
    </Panel>
  );
}

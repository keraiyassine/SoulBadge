export const TIER_NAMES = ["None", "Bronze", "Silver", "Gold"];

export const toBadge = (b) => ({
  badgeId: Number(b.badgeId),
  recipient: b.recipient,
  issuer: b.issuer,
  eventId: Number(b.eventId),
  clubId: Number(b.clubId || 0),
  metadataHash: b.metadataHash,
  issuedAt: Number(b.issuedAt),
  isTier: Number(b.kind) === 1,
  tier: Number(b.tier),
  revoked: Boolean(b.revoked),
  revokedAt: Number(b.revokedAt || 0),
  revokedBy: b.revokedBy || "",
  revocationReason: b.revocationReason || "",
});

export const clubLabel = (clubId, clubsById = {}) =>
  clubId ? clubsById[clubId]?.name || `Club #${clubId}` : "Global milestone";

export const badgeTitle = (b, eventsById = {}) =>
  b.isTier ? `${TIER_NAMES[b.tier]} milestone` : eventsById[b.eventId]?.name || `Event #${b.eventId}`;

export const formatDate = (ts) =>
  ts ? new Date(ts * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "";

export function badgeIdsFromReceipt(receipt, contract) {
  return receipt.logs
    .map((log) => {
      try {
        return contract.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .filter((e) => e?.name === "BadgeIssued")
    .map((e) => Number(e.args.badgeId));
}

const STORE_KEY = "soulbadge.certificates";

export function loadCertificates() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
  } catch {
    return {};
  }
}

export function saveCertificates(certs) {
  const all = loadCertificates();
  for (const c of certs) all[c.badgeId] = c;
  localStorage.setItem(STORE_KEY, JSON.stringify(all));
}

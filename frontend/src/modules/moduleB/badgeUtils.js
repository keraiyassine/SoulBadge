/** Module B shared display helpers. */
export const TIER_NAMES = ["None", "Bronze", "Silver", "Gold"];
export const KIND_NAMES = ["Event", "Tier"];

/** Convert an on-chain Badge struct (ethers Result) into a plain object. */
export function toBadge(raw) {
  return {
    badgeId: Number(raw.badgeId),
    recipient: raw.recipient,
    issuer: raw.issuer,
    eventId: Number(raw.eventId),
    metadataHash: raw.metadataHash,
    issuedAt: Number(raw.issuedAt),
    kind: Number(raw.kind),
    tier: Number(raw.tier),
  };
}

export function badgeTitle(badge, eventsById = {}) {
  if (badge.kind === 1) return `${TIER_NAMES[badge.tier]} Tier Milestone`;
  return eventsById[badge.eventId]?.name || `Event #${badge.eventId}`;
}

export function shortAddr(a) {
  return a ? `${a.slice(0, 6)}...${a.slice(-4)}` : "";
}

export function formatDate(ts) {
  return ts ? new Date(ts * 1000).toLocaleString() : "";
}

/** Badge ID from the BadgeIssued event in a transaction receipt. */
export function badgeIdsFromReceipt(receipt, contract) {
  const ids = [];
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === "BadgeIssued") ids.push(Number(parsed.args.badgeId));
    } catch {
      // log from another contract or event
    }
  }
  return ids;
}

/*
 * Issued certificates are saved in this browser's localStorage so the
 * issuer can download them again. This is a convenience only: the chain
 * never holds the certificate, and the student keeps their own copy.
 */
const STORE_KEY = "soulbadge.certificates";

export function saveCertificateLocally(cert) {
  const all = loadCertificates();
  all[String(cert.badgeId)] = cert;
  localStorage.setItem(STORE_KEY, JSON.stringify(all));
}

export function loadCertificates() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
  } catch {
    return {};
  }
}

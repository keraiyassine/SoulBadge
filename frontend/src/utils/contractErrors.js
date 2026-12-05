const ERROR_MESSAGES = {
  UnauthorizedAdmin: "Only the Super Admin (ADMIN_ROLE) can perform this action.",
  UnauthorizedClubAdmin: "Only a Club Admin (CLUB_ADMIN_ROLE) can perform this action.",
  UnauthorizedIssuer: "Only an authorized Club Issuer (ISSUER_ROLE) can perform this action.",
  DirectRoleManagementDisabled: "Direct role changes are disabled; use the club management controls instead.",
  SelfAwardNotAllowed: "Issuers cannot award points or badges to their own wallet.",
  AccessControlUnauthorizedAccount: "Your wallet does not have the role needed for this action.",
  SoulboundNonTransferable: "SoulBadge points are soulbound and cannot be transferred.",
  ZeroAddress: "Address cannot be the zero address (0x000...000).",
  EmptyClubName: "Club name cannot be empty.",
  ClubNotFound: "The selected club does not exist on-chain.",
  ClubInactive: "This club is currently inactive.",
  WalletAlreadyAssigned: "This wallet already has a role or belongs to another club.",
  NotAnIssuer: "This wallet is not currently an issuer.",
  WrongClub: "This belongs to a different club. You can only manage your own club.",
  EmptyEventName: "Event name cannot be empty.",
  InvalidPointReward: "Point reward must be greater than zero.",
  EventNotFound: "The selected event does not exist on-chain.",
  EventInactive: "This event is currently inactive and cannot accept awards.",
  AlreadyClaimed: "This student has already claimed points for this event.",
  InvalidTierThresholds: "Tier thresholds must satisfy: 0 < Bronze < Silver < Gold.",
  InvalidMetadataHash: "The certificate hash cannot be empty.",
  DuplicateBadge: "This student already has a badge for this event, or this certificate hash was already used.",
  BadgeNotFound: "No badge exists with this ID.",
  TierBadgeNotRevocable: "Milestone tier badges are derived from immutable points and cannot be revoked.",
  UnauthorizedRevoker: "Only the Super Admin, this badge's Club Admin, or the original Issuer can revoke it.",
  BadgeAlreadyRevoked: "This badge has already been revoked.",
  EmptyRevocationReason: "Please enter a reason for revoking this badge.",
  ReasonTooLong: "Revocation reason is too long (maximum 200 characters).",
  EmptyBatch: "The batch is empty: add at least one student.",
  BatchTooLarge: "Too many students in one transaction (maximum 50). Split the CSV.",
  ArrayLengthMismatch: "Each student needs exactly one certificate hash.",
  DuplicateStudentInBatch: "The same wallet appears twice in this batch.",
};

function describeArgs(parsed) {
  if (!parsed?.args?.length) return "";
  const shown = [...parsed.args]
    .filter((a) => typeof a === "string" || typeof a === "bigint")
    .map((a) => (typeof a === "string" && a.length === 42 ? `${a.slice(0, 6)}...${a.slice(-4)}` : String(a)));
  return shown.length ? ` (${shown.join(", ")})` : "";
}

function findRevertData(err) {
  return (
    err?.data ||
    err?.info?.error?.data?.data ||
    err?.info?.error?.data ||
    err?.error?.data?.data ||
    err?.error?.data ||
    null
  );
}

export function formatContractError(err, contract) {
  if (!err) return "Transaction failed.";

  if (err.code === "ACTION_REJECTED" || err.code === 4001 || err?.info?.error?.code === 4001) {
    return "Transaction rejected in wallet.";
  }

  let parsed = err.revert?.name ? err.revert : null;
  const data = findRevertData(err);
  if (!parsed && typeof data === "string" && contract?.interface) {
    try {
      parsed = contract.interface.parseError(data);
    } catch {
    }
  }
  if (parsed?.name) {
    const msg = ERROR_MESSAGES[parsed.name];
    return msg ? `${msg}${describeArgs(parsed)}` : `Contract reverted with ${parsed.name}`;
  }

  if (err.code === "NETWORK_ERROR" || /ECONNREFUSED|failed to fetch/i.test(err.message || "")) {
    return "Cannot reach the local blockchain. Is `npm run node` running?";
  }
  if (/nonce/i.test(err.message || "")) {
    return "Wallet nonce is out of sync (the local chain was restarted). In MetaMask: Settings → Advanced → Clear activity tab data.";
  }
  return err.shortMessage || err.reason || err.message || "Transaction failed.";
}

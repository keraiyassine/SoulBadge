/**
 * Decodes common Solidity custom errors from Module A (PointsEngine)
 * into user-friendly messages.
 */
const ERROR_MESSAGES = {
  UnauthorizedAdmin: "Only an account with ADMIN_ROLE can perform this action.",
  UnauthorizedIssuer: "Only an authorized ISSUER_ROLE account can perform this action.",
  SoulboundNonTransferable: "SoulBadge points are soulbound and cannot be transferred.",
  ZeroAddress: "Address cannot be the zero address (0x000...000).",
  EmptyEventName: "Event name cannot be empty.",
  InvalidPointReward: "Point reward must be greater than zero.",
  EventNotFound: "The selected event does not exist on-chain.",
  EventInactive: "This event is currently inactive and cannot accept awards.",
  AlreadyClaimed: "This student has already claimed points for this event.",
  InvalidTierThresholds: "Tier thresholds must satisfy: 0 < Bronze < Silver < Gold.",
  // Module B
  InvalidMetadataHash: "The certificate hash cannot be empty.",
  DuplicateBadge: "This student already has a badge for this event, or this certificate hash was already used.",
  BadgeNotFound: "No badge exists with this ID.",
};

export function formatContractError(err, contract) {
  if (!err) return "Transaction failed.";

  // User rejected in MetaMask
  if (err.code === "ACTION_REJECTED" || err.code === 4001) {
    return "Transaction rejected in wallet.";
  }

  // Try decoding custom error from revert data using contract interface
  const revertData = err?.data || err?.info?.error?.data;
  if (revertData && contract?.interface) {
    try {
      const parsed = contract.interface.parseError(revertData);
      if (parsed?.name && ERROR_MESSAGES[parsed.name]) {
        return `${parsed.name}: ${ERROR_MESSAGES[parsed.name]}`;
      }
      if (parsed?.name) {
        return `Contract reverted with ${parsed.name}`;
      }
    } catch {
      // Fall through to generic message
    }
  }

  // Check errorName directly if populated by ethers v6
  if (err?.revert?.name && ERROR_MESSAGES[err.revert.name]) {
    return `${err.revert.name}: ${ERROR_MESSAGES[err.revert.name]}`;
  }

  return err?.shortMessage || err?.reason || err?.message || "Transaction failed.";
}

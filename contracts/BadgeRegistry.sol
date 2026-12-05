// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {BaseRewardCore} from "./BaseRewardCore.sol";

/**
 * @title BadgeRegistry
 * @notice Module B (Member 2) — Privacy-Preserving Hashed Badge Registry & Verification.
 * @dev Badges are soulbound records (no transfer function exists). Only a bytes32
 *      keccak256 hash of the salted off-chain JSON certificate is stored: names,
 *      student IDs and other personal data never touch the chain.
 *
 *      Badge IDs start at 1, so 0 always means "no badge".
 */
abstract contract BadgeRegistry is BaseRewardCore {
    uint256 public constant MAX_REVOCATION_REASON_LENGTH = 200;

    // =========================================================================
    // Storage
    // =========================================================================

    uint256 internal _badgeCount;

    mapping(uint256 => Badge) internal _badges;
    mapping(address => uint256[]) internal _studentBadgeIds;

    /// @dev One EVENT badge per (eventId, student): a certificate cannot be issued twice.
    mapping(uint256 => mapping(address => bool)) internal _hasEventBadge;

    /// @dev A metadata hash can anchor only one badge, so one JSON file cannot back two badges.
    mapping(bytes32 => bool) internal _hashUsed;

    // =========================================================================
    // Internal Mint Hook (used by Module A auto-tiers and Module C batches)
    // =========================================================================

    function _mintBadge(
        address student,
        uint256 eventId,
        uint256 clubId,
        bytes32 metadataHash,
        BadgeKind kind,
        Tier tier
    ) internal virtual returns (uint256 badgeId) {
        if (student == address(0)) revert ZeroAddress();
        if (metadataHash == bytes32(0)) revert InvalidMetadataHash();
        if (_hashUsed[metadataHash]) revert DuplicateBadge(student, eventId, metadataHash);

        if (kind == BadgeKind.EVENT) {
            if (_hasEventBadge[eventId][student]) {
                revert DuplicateBadge(student, eventId, metadataHash);
            }
            _hasEventBadge[eventId][student] = true;
        }
        // TIER badges are deduplicated by Module A (_hasEarnedTier).

        _hashUsed[metadataHash] = true;
        badgeId = ++_badgeCount;

        _badges[badgeId] = Badge({
            badgeId: badgeId,
            recipient: student,
            issuer: msg.sender,
            eventId: eventId,
            clubId: clubId,
            metadataHash: metadataHash,
            issuedAt: block.timestamp,
            kind: kind,
            tier: tier,
            revoked: false,
            revokedAt: 0,
            revokedBy: address(0),
            revocationReason: ""
        });
        _studentBadgeIds[student].push(badgeId);

        emit BadgeIssued(
            badgeId,
            student,
            msg.sender,
            eventId,
            metadataHash,
            kind,
            tier,
            block.timestamp
        );
    }

    // =========================================================================
    // Issuer Function
    // =========================================================================

    /// @notice Issue a certificate badge for an active event belonging to the issuer's club.
    function issueBadge(
        address student,
        uint256 eventId,
        bytes32 metadataHash
    ) external virtual override onlyIssuer returns (uint256 badgeId) {
        Event storage evt = _requireActiveEventForIssuer(eventId);
        badgeId = _mintBadge(student, eventId, evt.clubId, metadataHash, BadgeKind.EVENT, Tier.NONE);
    }

    /**
     * @notice Auditable revocation for mistakenly issued badges.
     * @dev Allowed for:
     *      - Super Admin (`ADMIN_ROLE`): any badge across all clubs (including tier badges)
     *      - Club Admin (`CLUB_ADMIN_ROLE`): any badge belonging to their own club
     *      - Original active Club Issuer (`ISSUER_ROLE`): badges they issued for their own club
     */
    function revokeBadge(uint256 badgeId, string calldata reason) external virtual override {
        if (badgeId == 0 || badgeId > _badgeCount) revert BadgeNotFound(badgeId);
        Badge storage badge = _badges[badgeId];

        bool isSuperAdmin = hasRole(ADMIN_ROLE, msg.sender);
        bool isClubAdminForBadge = badge.clubId != 0 &&
            hasRole(CLUB_ADMIN_ROLE, msg.sender) &&
            _clubAdminOf[msg.sender] == badge.clubId;
        bool isOriginalIssuer = hasRole(ISSUER_ROLE, msg.sender) &&
            msg.sender == badge.issuer &&
            _issuerClub[msg.sender] == badge.clubId;

        if (!isSuperAdmin && !isClubAdminForBadge && !isOriginalIssuer) {
            revert UnauthorizedRevoker(msg.sender, badgeId);
        }
        if (badge.revoked) revert BadgeAlreadyRevoked(badgeId);

        uint256 reasonLen = bytes(reason).length;
        if (reasonLen == 0) revert EmptyRevocationReason();
        if (reasonLen > MAX_REVOCATION_REASON_LENGTH) {
            revert ReasonTooLong(reasonLen, MAX_REVOCATION_REASON_LENGTH);
        }

        badge.revoked = true;
        badge.revokedAt = block.timestamp;
        badge.revokedBy = msg.sender;
        badge.revocationReason = reason;

        if (badge.kind == BadgeKind.EVENT) {
            _hasEventBadge[badge.eventId][badge.recipient] = false;
        }

        emit BadgeRevoked(badgeId, badge.recipient, msg.sender, reason, block.timestamp);
    }

    // =========================================================================
    // Gas-Free Read Functions (used by the wallet-free Public Verifier)
    // =========================================================================

    function isBadgeRevoked(uint256 badgeId) external view virtual override returns (bool) {
        if (badgeId == 0 || badgeId > _badgeCount) revert BadgeNotFound(badgeId);
        return _badges[badgeId].revoked;
    }

    /// @notice True only if the badge exists, is not revoked, and its stored hash equals `candidateHash`.
    function verifyBadgeHash(
        uint256 badgeId,
        bytes32 candidateHash
    ) external view virtual override returns (bool) {
        if (badgeId == 0 || badgeId > _badgeCount) return false;
        Badge storage badge = _badges[badgeId];
        if (badge.revoked) return false;
        return badge.metadataHash == candidateHash;
    }

    function getBadge(uint256 badgeId) external view virtual override returns (Badge memory) {
        if (badgeId == 0 || badgeId > _badgeCount) revert BadgeNotFound(badgeId);
        return _badges[badgeId];
    }

    function getStudentBadges(
        address student
    ) external view virtual override returns (Badge[] memory list) {
        uint256[] storage ids = _studentBadgeIds[student];
        list = new Badge[](ids.length);
        for (uint256 i = 0; i < ids.length; ) {
            list[i] = _badges[ids[i]];
            unchecked {
                ++i;
            }
        }
    }

    function badgeCount() external view virtual override returns (uint256) {
        return _badgeCount;
    }

    /// @notice Whether `student` already holds a certificate badge for `eventId`.
    function hasEventBadge(uint256 eventId, address student) external view virtual override returns (bool) {
        return _hasEventBadge[eventId][student];
    }
}

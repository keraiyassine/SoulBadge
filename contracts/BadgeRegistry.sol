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
            metadataHash: metadataHash,
            issuedAt: block.timestamp,
            kind: kind,
            tier: tier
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

    /// @notice Issue a certificate badge for an active event, anchored by its salted hash.
    function issueBadge(
        address student,
        uint256 eventId,
        bytes32 metadataHash
    ) external virtual override onlyIssuer returns (uint256 badgeId) {
        _requireActiveEvent(eventId);
        badgeId = _mintBadge(student, eventId, metadataHash, BadgeKind.EVENT, Tier.NONE);
    }

    // =========================================================================
    // Gas-Free Read Functions (used by the wallet-free Public Verifier)
    // =========================================================================

    /// @notice True only if the badge exists and its stored hash equals `candidateHash`.
    function verifyBadgeHash(
        uint256 badgeId,
        bytes32 candidateHash
    ) external view virtual override returns (bool) {
        if (badgeId == 0 || badgeId > _badgeCount) return false;
        return _badges[badgeId].metadataHash == candidateHash;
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

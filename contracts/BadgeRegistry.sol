// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {BaseRewardCore} from "./BaseRewardCore.sol";

/**
 * @title BadgeRegistry
 * @notice Module B (Member 2) — Privacy-Preserving Hashed Badge Registry & Verification.
 * @dev Day-1 skeleton. Member 2 implements storage, event/tier badge minting,
 *      verifyBadgeHash, getBadge, and getStudentBadges here.
 */
abstract contract BadgeRegistry is BaseRewardCore {
    /// @dev Internal hook called by Module A (auto-tier badges) and Module C (batch badges).
    function _mintBadge(
        address student,
        uint256 eventId,
        bytes32 metadataHash,
        BadgeKind kind,
        Tier tier
    ) internal virtual returns (uint256 badgeId) {
        // TODO (Member 2): implement badge storage, duplicate guard, and BadgeIssued event.
        student;
        eventId;
        metadataHash;
        kind;
        tier;
        return 0;
    }

    function issueBadge(
        address student,
        uint256 eventId,
        bytes32 metadataHash
    ) external virtual override onlyIssuer returns (uint256 badgeId) {
        // TODO (Member 2): validate inputs + active event, then call _mintBadge.
        student;
        eventId;
        metadataHash;
        revert("Module B: issueBadge not implemented yet");
    }

    function verifyBadgeHash(
        uint256 badgeId,
        bytes32 candidateHash
    ) external view virtual override returns (bool) {
        // TODO (Member 2): compare candidateHash with stored metadataHash.
        badgeId;
        candidateHash;
        return false;
    }

    function getBadge(uint256 badgeId) external view virtual override returns (Badge memory) {
        // TODO (Member 2): return stored Badge or revert BadgeNotFound.
        revert BadgeNotFound(badgeId);
    }

    function getStudentBadges(
        address student
    ) external view virtual override returns (Badge[] memory) {
        // TODO (Member 2): return all badges owned by student.
        student;
        return new Badge[](0);
    }

    function badgeCount() external view virtual override returns (uint256) {
        // TODO (Member 2): return total minted badge count.
        return 0;
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PointsEngine} from "./PointsEngine.sol";

/**
 * @title RewardSystem
 * @notice Module C (Member 3) — Concrete deployable contract adding Batch CSV Issuance.
 * @dev Day-1 skeleton. Member 3 implements batchAwardPoints and batchIssueBadges here.
 */
contract RewardSystem is PointsEngine {
    function batchAwardPoints(
        address[] calldata students,
        uint256 eventId
    ) external override onlyIssuer {
        // TODO (Member 3): validate batch bounds, duplicates, active event, and award points.
        students;
        eventId;
        revert("Module C: batchAwardPoints not implemented yet");
    }

    function batchIssueBadges(
        address[] calldata students,
        uint256 eventId,
        bytes32[] calldata hashes
    ) external override onlyIssuer returns (uint256[] memory badgeIds) {
        // TODO (Member 3): validate array lengths, batch bounds, duplicates, and call _mintBadge.
        students;
        eventId;
        hashes;
        revert("Module C: batchIssueBadges not implemented yet");
    }
}

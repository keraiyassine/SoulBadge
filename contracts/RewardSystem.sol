// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PointsEngine} from "./PointsEngine.sol";

/**
 * @title RewardSystem
 * @notice Module C (Member 3) — Concrete deployable contract adding Batch CSV Issuance.
 * @dev Batches are all-or-nothing: if any row is invalid (zero address, duplicate
 *      in the batch, already claimed, duplicate badge), the whole transaction
 *      reverts, so a half-applied CSV can never happen. Batches are capped at
 *      MAX_BATCH_SIZE (50) to stay well inside the block gas limit.
 */
contract RewardSystem is PointsEngine {
    /// @notice Award an event's points to up to 50 students in one transaction.
    function batchAwardPoints(
        address[] calldata students,
        uint256 eventId
    ) external override onlyIssuer {
        _checkBatch(students);
        Event storage evt = _requireActiveEventForIssuer(eventId);

        for (uint256 i = 0; i < students.length; ) {
            _awardPointsForEvent(students[i], evt);
            unchecked {
                ++i;
            }
        }
        emit BatchPointsAwarded(eventId, msg.sender, students.length, block.timestamp);
    }

    /// @notice Issue one certificate badge per student; hashes[i] belongs to students[i].
    function batchIssueBadges(
        address[] calldata students,
        uint256 eventId,
        bytes32[] calldata hashes
    ) external override onlyIssuer returns (uint256[] memory badgeIds) {
        if (students.length != hashes.length) {
            revert ArrayLengthMismatch(students.length, hashes.length);
        }
        _checkBatch(students);
        Event storage evt = _requireActiveEventForIssuer(eventId);

        badgeIds = new uint256[](students.length);
        for (uint256 i = 0; i < students.length; ) {
            badgeIds[i] = _mintBadge(students[i], eventId, evt.clubId, hashes[i], BadgeKind.EVENT, Tier.NONE);
            unchecked {
                ++i;
            }
        }
        emit BatchBadgesIssued(eventId, msg.sender, students.length, block.timestamp);
    }

    /// @dev Size bounds, zero addresses, and duplicate rows inside the same batch.
    ///      O(n^2) is fine for n <= 50 and needs no extra storage.
    function _checkBatch(address[] calldata students) internal pure {
        uint256 n = students.length;
        if (n == 0) revert EmptyBatch();
        if (n > MAX_BATCH_SIZE) revert BatchTooLarge(n, MAX_BATCH_SIZE);

        for (uint256 i = 0; i < n; ) {
            address s = students[i];
            if (s == address(0)) revert ZeroAddress();
            for (uint256 j = i + 1; j < n; ) {
                if (students[j] == s) revert DuplicateStudentInBatch(s);
                unchecked {
                    ++j;
                }
            }
            unchecked {
                ++i;
            }
        }
    }
}

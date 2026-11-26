// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {BadgeRegistry} from "./BadgeRegistry.sol";

/**
 * @title PointsEngine
 * @notice Module A (Member 1) — RBAC Management, Soulbound Points, Event Registry & Auto-Tiers.
 * @dev Day-1 skeleton. Member 1 implements Module A logic here.
 */
abstract contract PointsEngine is ERC20, BadgeRegistry {
    mapping(uint256 => Event) internal _events;

    constructor() ERC20("SoulBadge Points", "SBP") {}

    function decimals() public pure override returns (uint8) {
        return 0;
    }

    // TODO (Member 1): Override transfer, approve, transferFrom, and _update for soulbound enforcement.

    function addIssuer(address account) external virtual override onlyAdmin {
        account;
        revert("Module A: addIssuer not implemented yet");
    }

    function removeIssuer(address account) external virtual override onlyAdmin {
        account;
        revert("Module A: removeIssuer not implemented yet");
    }

    function setTierThresholds(
        uint256 bronze,
        uint256 silver,
        uint256 gold
    ) external virtual override onlyAdmin {
        bronze;
        silver;
        gold;
        revert("Module A: setTierThresholds not implemented yet");
    }

    function getTierThresholds() external view virtual override returns (TierThresholds memory) {
        return TierThresholds({bronze: 100, silver: 300, gold: 600});
    }

    function registerEvent(
        string calldata name,
        uint256 pointReward
    ) external virtual override onlyIssuer returns (uint256 eventId) {
        name;
        pointReward;
        revert("Module A: registerEvent not implemented yet");
    }

    function setEventActive(
        uint256 eventId,
        bool active
    ) external virtual override onlyIssuerOrAdmin {
        eventId;
        active;
        revert("Module A: setEventActive not implemented yet");
    }

    function awardPoints(address student, uint256 eventId) external virtual override onlyIssuer {
        student;
        eventId;
        revert("Module A: awardPoints not implemented yet");
    }

    function getEvent(uint256 eventId) external view virtual override returns (Event memory) {
        revert EventNotFound(eventId);
    }

    function getAllEvents() external view virtual override returns (Event[] memory) {
        return new Event[](0);
    }

    function eventCount() external view virtual override returns (uint256) {
        return 0;
    }

    function hasClaimed(
        uint256 eventId,
        address student
    ) external view virtual override returns (bool) {
        eventId;
        student;
        return false;
    }

    function hasEarnedTier(
        address student,
        Tier tier
    ) external view virtual override returns (bool) {
        student;
        tier;
        return false;
    }

    function getStudentHighestTier(address student) external view virtual override returns (Tier) {
        student;
        return Tier.NONE;
    }

    function _requireActiveEvent(
        uint256 eventId
    ) internal view virtual override returns (Event storage) {
        revert EventNotFound(eventId);
    }
}

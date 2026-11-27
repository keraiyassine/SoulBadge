// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {BadgeRegistry} from "./BadgeRegistry.sol";

/**
 * @title PointsEngine
 * @notice Module A (Member 1) — On-Chain RBAC Management, Soulbound Points Ledger,
 *         Anti-Duplicate Event Registry, and Auto-Tier Badge Triggers.
 * @dev Inherits BadgeRegistry (Module B) and calls its internal `_mintBadge` hook
 *      whenever a student crosses a Bronze, Silver, or Gold point milestone.
 */
abstract contract PointsEngine is ERC20, BadgeRegistry {
    // =========================================================================
    // Storage
    // =========================================================================

    uint256 internal _eventCount;
    TierThresholds internal _tierThresholds;

    mapping(uint256 => Event) internal _events;
    mapping(uint256 => mapping(address => bool)) internal _hasClaimed;
    mapping(address => mapping(Tier => bool)) internal _hasEarnedTier;

    // =========================================================================
    // Constructor
    // =========================================================================

    constructor() ERC20("SoulBadge Points", "SBP") {
        _tierThresholds = TierThresholds({
            bronze: 100,
            silver: 300,
            gold: 600
        });
    }

    // =========================================================================
    // Soulbound ERC-20 Overrides (Non-Transferable Points)
    // =========================================================================

    /// @notice Points are whole integers (e.g., 100 points = 100).
    function decimals() public pure override returns (uint8) {
        return 0;
    }

    /// @notice Direct transfers are permanently disabled (soulbound points).
    function transfer(address, uint256) public pure override returns (bool) {
        revert SoulboundNonTransferable();
    }

    /// @notice Spending approvals are permanently disabled (soulbound points).
    function approve(address, uint256) public pure override returns (bool) {
        revert SoulboundNonTransferable();
    }

    /// @notice Delegated transfers are permanently disabled (soulbound points).
    function transferFrom(address, address, uint256) public pure override returns (bool) {
        revert SoulboundNonTransferable();
    }

    /**
     * @dev Defense-in-depth hook: blocks any wallet-to-wallet transfer while
     *      allowing minting (`from == address(0)`).
     */
    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            revert SoulboundNonTransferable();
        }
        super._update(from, to, value);
    }

    // =========================================================================
    // Role & Tier Threshold Management (ADMIN_ROLE)
    // =========================================================================

    function addIssuer(address account) external virtual override onlyAdmin {
        if (account == address(0)) revert ZeroAddress();
        _grantRole(ISSUER_ROLE, account);
        emit IssuerAdded(account, msg.sender);
    }

    function removeIssuer(address account) external virtual override onlyAdmin {
        if (account == address(0)) revert ZeroAddress();
        _revokeRole(ISSUER_ROLE, account);
        emit IssuerRemoved(account, msg.sender);
    }

    function setTierThresholds(
        uint256 bronze,
        uint256 silver,
        uint256 gold
    ) external virtual override onlyAdmin {
        if (bronze == 0 || bronze >= silver || silver >= gold) {
            revert InvalidTierThresholds(bronze, silver, gold);
        }
        _tierThresholds = TierThresholds({
            bronze: bronze,
            silver: silver,
            gold: gold
        });
        emit TierThresholdsUpdated(bronze, silver, gold, msg.sender);
    }

    function getTierThresholds() external view virtual override returns (TierThresholds memory) {
        return _tierThresholds;
    }

    // =========================================================================
    // Extension 1: Anti-Duplicate Event Registry & Points Awarding
    // =========================================================================

    function registerEvent(
        string calldata name,
        uint256 pointReward
    ) external virtual override onlyIssuer returns (uint256 eventId) {
        if (bytes(name).length == 0) revert EmptyEventName();
        if (pointReward == 0) revert InvalidPointReward();

        eventId = ++_eventCount;
        _events[eventId] = Event({
            eventId: eventId,
            name: name,
            pointReward: pointReward,
            active: true,
            creator: msg.sender,
            createdAt: block.timestamp
        });

        emit EventRegistered(eventId, name, pointReward, msg.sender, block.timestamp);
    }

    function setEventActive(
        uint256 eventId,
        bool active
    ) external virtual override onlyIssuerOrAdmin {
        if (eventId == 0 || eventId > _eventCount) revert EventNotFound(eventId);
        _events[eventId].active = active;
        emit EventStatusUpdated(eventId, active, msg.sender);
    }

    function awardPoints(address student, uint256 eventId) external virtual override onlyIssuer {
        if (student == address(0)) revert ZeroAddress();
        Event storage evt = _requireActiveEvent(eventId);
        _awardPointsForEvent(student, evt);
    }

    // =========================================================================
    // Read Helpers
    // =========================================================================

    function getEvent(uint256 eventId) external view virtual override returns (Event memory) {
        if (eventId == 0 || eventId > _eventCount) revert EventNotFound(eventId);
        return _events[eventId];
    }

    function getAllEvents() external view virtual override returns (Event[] memory) {
        uint256 total = _eventCount;
        Event[] memory list = new Event[](total);
        for (uint256 i = 0; i < total; ) {
            list[i] = _events[i + 1];
            unchecked {
                ++i;
            }
        }
        return list;
    }

    function eventCount() external view virtual override returns (uint256) {
        return _eventCount;
    }

    function hasClaimed(
        uint256 eventId,
        address student
    ) external view virtual override returns (bool) {
        return _hasClaimed[eventId][student];
    }

    function hasEarnedTier(
        address student,
        Tier tier
    ) external view virtual override returns (bool) {
        return _hasEarnedTier[student][tier];
    }

    function getStudentHighestTier(address student) external view virtual override returns (Tier) {
        if (_hasEarnedTier[student][Tier.GOLD]) return Tier.GOLD;
        if (_hasEarnedTier[student][Tier.SILVER]) return Tier.SILVER;
        if (_hasEarnedTier[student][Tier.BRONZE]) return Tier.BRONZE;
        return Tier.NONE;
    }

    // =========================================================================
    // Internal Helpers (Shared with Module C)
    // =========================================================================

    function _requireActiveEvent(
        uint256 eventId
    ) internal view virtual override returns (Event storage evt) {
        if (eventId == 0 || eventId > _eventCount) revert EventNotFound(eventId);
        evt = _events[eventId];
        if (!evt.active) revert EventInactive(eventId);
    }

    function _awardPointsForEvent(address student, Event storage evt) internal {
        uint256 eventId = evt.eventId;
        if (_hasClaimed[eventId][student]) {
            revert AlreadyClaimed(student, eventId);
        }

        uint256 amount = evt.pointReward;
        _hasClaimed[eventId][student] = true;
        _mint(student, amount);

        emit PointsAwarded(student, eventId, amount, msg.sender, block.timestamp);

        _checkAndMintTierBadges(student);
    }

    function _checkAndMintTierBadges(address student) internal {
        uint256 balance = balanceOf(student);
        TierThresholds memory t = _tierThresholds;

        if (balance >= t.bronze && !_hasEarnedTier[student][Tier.BRONZE]) {
            _triggerTierBadge(student, Tier.BRONZE);
        }
        if (balance >= t.silver && !_hasEarnedTier[student][Tier.SILVER]) {
            _triggerTierBadge(student, Tier.SILVER);
        }
        if (balance >= t.gold && !_hasEarnedTier[student][Tier.GOLD]) {
            _triggerTierBadge(student, Tier.GOLD);
        }
    }

    function _triggerTierBadge(address student, Tier tier) internal {
        _hasEarnedTier[student][tier] = true;
        bytes32 tierHash = keccak256(abi.encodePacked("SOULBADGE_TIER", student, uint8(tier)));

        uint256 badgeId = _mintBadge(student, 0, tierHash, BadgeKind.TIER, tier);
        emit TierBadgeMinted(student, badgeId, tier, block.timestamp);
    }
}

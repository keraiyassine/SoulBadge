// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IRewardSystem} from "./IRewardSystem.sol";

/**
 * @title RewardSystem
 * @notice SoulBadge — ENSIA Tokenized Reward & Credential System (Project 7).
 * @dev Implements:
 *      - On-chain RBAC via OpenZeppelin AccessControl (ADMIN_ROLE & ISSUER_ROLE)
 *      - Non-transferable (soulbound) ERC-20 points ledger (decimals = 0)
 *      - Extension 1: Anti-duplicate event registry & automatic Bronze/Silver/Gold tier badges
 *      - Extension 2: Privacy-preserving hashed badge registry (keccak256 proofs, zero PII on-chain)
 *      - Extension 3: Gas-safe batch point awarding & batch badge issuance (max 50 per tx)
 *
 *      Built for OpenZeppelin Contracts v5.x and Solidity ^0.8.20.
 */
contract RewardSystem is ERC20, AccessControl, IRewardSystem {
    // =========================================================================
    // Constants & Roles
    // =========================================================================

    bytes32 public constant override ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant override ISSUER_ROLE = keccak256("ISSUER_ROLE");
    uint256 public constant override MAX_BATCH_SIZE = 50;

    // =========================================================================
    // Storage
    // =========================================================================

    uint256 private _eventCount;
    uint256 private _badgeCount;

    TierThresholds private _tierThresholds;

    mapping(uint256 => Event) private _events;
    mapping(uint256 => mapping(address => bool)) private _hasClaimed;
    mapping(address => mapping(Tier => bool)) private _hasEarnedTier;

    mapping(uint256 => Badge) private _badges;
    mapping(address => uint256[]) private _studentBadgeIds;
    mapping(address => mapping(uint256 => mapping(bytes32 => bool))) private _hasBadgeHash;

    // =========================================================================
    // Modifiers
    // =========================================================================

    modifier onlyAdmin() {
        if (!hasRole(ADMIN_ROLE, msg.sender)) {
            revert UnauthorizedAdmin(msg.sender);
        }
        _;
    }

    modifier onlyIssuer() {
        if (!hasRole(ISSUER_ROLE, msg.sender)) {
            revert UnauthorizedIssuer(msg.sender);
        }
        _;
    }

    modifier onlyIssuerOrAdmin() {
        if (!hasRole(ISSUER_ROLE, msg.sender) && !hasRole(ADMIN_ROLE, msg.sender)) {
            revert UnauthorizedIssuer(msg.sender);
        }
        _;
    }

    // =========================================================================
    // Constructor
    // =========================================================================

    /**
     * @notice Initializes the SoulBadge contract with deployer as ADMIN_ROLE
     *         and default milestone thresholds (100 Bronze, 300 Silver, 600 Gold).
     */
    constructor() ERC20("SoulBadge Points", "SBP") {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
        _setRoleAdmin(ISSUER_ROLE, ADMIN_ROLE);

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

    /// @notice Transfers are permanently disabled (soulbound points).
    function transfer(address, uint256) public pure override returns (bool) {
        revert SoulboundNonTransferable();
    }

    /// @notice Approvals are permanently disabled (soulbound points).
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
    // Role & Configuration Management (ADMIN_ROLE)
    // =========================================================================

    function addIssuer(address account) external override onlyAdmin {
        if (account == address(0)) revert ZeroAddress();
        _grantRole(ISSUER_ROLE, account);
        emit IssuerAdded(account, msg.sender);
    }

    function removeIssuer(address account) external override onlyAdmin {
        if (account == address(0)) revert ZeroAddress();
        _revokeRole(ISSUER_ROLE, account);
        emit IssuerRemoved(account, msg.sender);
    }

    function isAdmin(address account) external view override returns (bool) {
        return hasRole(ADMIN_ROLE, account);
    }

    function isIssuer(address account) external view override returns (bool) {
        return hasRole(ISSUER_ROLE, account);
    }

    function setTierThresholds(
        uint256 bronze,
        uint256 silver,
        uint256 gold
    ) external override onlyAdmin {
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

    function getTierThresholds() external view override returns (TierThresholds memory) {
        return _tierThresholds;
    }

    // =========================================================================
    // Extension 1: Event Registry & Points Awarding
    // =========================================================================

    function registerEvent(
        string calldata name,
        uint256 pointReward
    ) external override onlyIssuer returns (uint256 eventId) {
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
    ) external override onlyIssuerOrAdmin {
        if (eventId == 0 || eventId > _eventCount) revert EventNotFound(eventId);
        _events[eventId].active = active;
        emit EventStatusUpdated(eventId, active, msg.sender);
    }

    function awardPoints(address student, uint256 eventId) external override onlyIssuer {
        if (student == address(0)) revert ZeroAddress();
        Event storage evt = _requireActiveEvent(eventId);
        _awardPointsForEvent(student, evt);
    }

    function getEvent(uint256 eventId) external view override returns (Event memory) {
        if (eventId == 0 || eventId > _eventCount) revert EventNotFound(eventId);
        return _events[eventId];
    }

    function getAllEvents() external view override returns (Event[] memory) {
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

    function eventCount() external view override returns (uint256) {
        return _eventCount;
    }

    function hasClaimed(
        uint256 eventId,
        address student
    ) external view override returns (bool) {
        return _hasClaimed[eventId][student];
    }

    function hasEarnedTier(
        address student,
        Tier tier
    ) external view override returns (bool) {
        return _hasEarnedTier[student][tier];
    }

    function getStudentHighestTier(address student) external view override returns (Tier) {
        if (_hasEarnedTier[student][Tier.GOLD]) return Tier.GOLD;
        if (_hasEarnedTier[student][Tier.SILVER]) return Tier.SILVER;
        if (_hasEarnedTier[student][Tier.BRONZE]) return Tier.BRONZE;
        return Tier.NONE;
    }

    // =========================================================================
    // Extension 2: Privacy-Preserving Hashed Badge Registry
    // =========================================================================

    function issueBadge(
        address student,
        uint256 eventId,
        bytes32 metadataHash
    ) external override onlyIssuer returns (uint256 badgeId) {
        if (student == address(0)) revert ZeroAddress();
        if (metadataHash == bytes32(0)) revert InvalidMetadataHash();
        _requireActiveEvent(eventId);

        badgeId = _issueEventBadge(student, eventId, metadataHash);
    }

    function verifyBadgeHash(
        uint256 badgeId,
        bytes32 candidateHash
    ) external view override returns (bool) {
        if (badgeId == 0 || badgeId > _badgeCount || candidateHash == bytes32(0)) {
            return false;
        }
        return _badges[badgeId].metadataHash == candidateHash;
    }

    function getBadge(uint256 badgeId) external view override returns (Badge memory) {
        if (badgeId == 0 || badgeId > _badgeCount) revert BadgeNotFound(badgeId);
        return _badges[badgeId];
    }

    function getStudentBadges(address student) external view override returns (Badge[] memory) {
        uint256[] storage ids = _studentBadgeIds[student];
        uint256 len = ids.length;
        Badge[] memory result = new Badge[](len);
        for (uint256 i = 0; i < len; ) {
            result[i] = _badges[ids[i]];
            unchecked {
                ++i;
            }
        }
        return result;
    }

    function badgeCount() external view override returns (uint256) {
        return _badgeCount;
    }

    // =========================================================================
    // Extension 3: Batch Issuance Functions
    // =========================================================================

    function batchAwardPoints(
        address[] calldata students,
        uint256 eventId
    ) external override onlyIssuer {
        uint256 len = students.length;
        if (len == 0) revert EmptyBatch();
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge(len, MAX_BATCH_SIZE);

        Event storage evt = _requireActiveEvent(eventId);

        for (uint256 i = 0; i < len; ) {
            address student = students[i];
            if (student == address(0)) revert ZeroAddress();

            if (_hasClaimed[eventId][student]) {
                // Distinguish an in-batch duplicate from a prior claim with zero extra gas on the happy path.
                for (uint256 j = 0; j < i; ) {
                    if (students[j] == student) {
                        revert DuplicateStudentInBatch(student);
                    }
                    unchecked {
                        ++j;
                    }
                }
                revert AlreadyClaimed(student, eventId);
            }

            _awardPointsForEvent(student, evt);

            unchecked {
                ++i;
            }
        }

        emit BatchPointsAwarded(eventId, msg.sender, len, block.timestamp);
    }

    function batchIssueBadges(
        address[] calldata students,
        uint256 eventId,
        bytes32[] calldata hashes
    ) external override onlyIssuer returns (uint256[] memory badgeIds) {
        uint256 len = students.length;
        if (len == 0) revert EmptyBatch();
        if (len != hashes.length) revert ArrayLengthMismatch(len, hashes.length);
        if (len > MAX_BATCH_SIZE) revert BatchTooLarge(len, MAX_BATCH_SIZE);

        _requireActiveEvent(eventId);

        badgeIds = new uint256[](len);

        for (uint256 i = 0; i < len; ) {
            address student = students[i];
            bytes32 metadataHash = hashes[i];

            if (student == address(0)) revert ZeroAddress();
            if (metadataHash == bytes32(0)) revert InvalidMetadataHash();

            // Reject duplicate student entries inside the same CSV batch.
            for (uint256 j = 0; j < i; ) {
                if (students[j] == student) {
                    revert DuplicateStudentInBatch(student);
                }
                unchecked {
                    ++j;
                }
            }

            badgeIds[i] = _issueEventBadge(student, eventId, metadataHash);

            unchecked {
                ++i;
            }
        }

        emit BatchBadgesIssued(eventId, msg.sender, len, block.timestamp);
    }

    // =========================================================================
    // Internal Helpers
    // =========================================================================

    function _requireActiveEvent(uint256 eventId) internal view returns (Event storage evt) {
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
            _mintTierBadge(student, Tier.BRONZE);
        }
        if (balance >= t.silver && !_hasEarnedTier[student][Tier.SILVER]) {
            _mintTierBadge(student, Tier.SILVER);
        }
        if (balance >= t.gold && !_hasEarnedTier[student][Tier.GOLD]) {
            _mintTierBadge(student, Tier.GOLD);
        }
    }

    function _mintTierBadge(address student, Tier tier) internal {
        _hasEarnedTier[student][tier] = true;

        uint256 badgeId = ++_badgeCount;
        bytes32 tierHash = keccak256(abi.encodePacked("SOULBADGE_TIER", student, uint8(tier)));

        _badges[badgeId] = Badge({
            badgeId: badgeId,
            recipient: student,
            issuer: msg.sender,
            eventId: 0,
            metadataHash: tierHash,
            issuedAt: block.timestamp,
            kind: BadgeKind.TIER,
            tier: tier
        });
        _studentBadgeIds[student].push(badgeId);

        emit BadgeIssued(
            badgeId,
            student,
            msg.sender,
            0,
            tierHash,
            BadgeKind.TIER,
            tier,
            block.timestamp
        );
        emit TierBadgeMinted(student, badgeId, tier, block.timestamp);
    }

    function _issueEventBadge(
        address student,
        uint256 eventId,
        bytes32 metadataHash
    ) internal returns (uint256 badgeId) {
        if (_hasBadgeHash[student][eventId][metadataHash]) {
            revert DuplicateBadge(student, eventId, metadataHash);
        }

        _hasBadgeHash[student][eventId][metadataHash] = true;
        badgeId = ++_badgeCount;

        _badges[badgeId] = Badge({
            badgeId: badgeId,
            recipient: student,
            issuer: msg.sender,
            eventId: eventId,
            metadataHash: metadataHash,
            issuedAt: block.timestamp,
            kind: BadgeKind.EVENT,
            tier: Tier.NONE
        });
        _studentBadgeIds[student].push(badgeId);

        emit BadgeIssued(
            badgeId,
            student,
            msg.sender,
            eventId,
            metadataHash,
            BadgeKind.EVENT,
            Tier.NONE,
            block.timestamp
        );
    }
}

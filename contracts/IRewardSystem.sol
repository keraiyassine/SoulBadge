// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title IRewardSystem
 * @notice Frozen contract interface for Project 7: SoulBadge (ENSIA Tokenized Reward & Credential System).
 * @dev Shared contract boundary for:
 *      - Member 1: Smart Contract implementation (RewardSystem.sol)
 *      - Member 2: Frontend & Web3 integration (ethers.js v6, ABI, custom error decoding)
 *      - Member 3: Deployment, seed scripts, and automated test suite
 *
 *      Design Summary:
 *      - RBAC: ADMIN_ROLE (manages issuers & tier thresholds) and ISSUER_ROLE (manages events, points, badges).
 *      - Points: Soulbound ERC-20 (decimals = 0); transfer, approve, and transferFrom always revert.
 *      - Extension 1: Anti-duplicate event registry + automatic Bronze/Silver/Gold tier badge minting.
 *      - Extension 2: Unified privacy-preserving hashed badge registry (zero PII on-chain).
 *      - Extension 3: Gas-safe batch point awarding and batch badge issuance (max 50 per tx).
 */
interface IRewardSystem {
    // =========================================================================
    // Enums & Structs
    // =========================================================================

    enum Tier {
        NONE,
        BRONZE,
        SILVER,
        GOLD
    }

    enum BadgeKind {
        EVENT,
        TIER
    }

    struct Event {
        uint256 eventId;
        string name;
        uint256 pointReward;
        bool active;
        address creator;
        uint256 createdAt;
    }

    struct Badge {
        uint256 badgeId;
        address recipient;
        address issuer;
        uint256 eventId; // 0 for auto-minted tier badges
        bytes32 metadataHash; // keccak256 of salted off-chain JSON (or deterministic hash for tier badges)
        uint256 issuedAt;
        BadgeKind kind;
        Tier tier; // Tier.NONE for EVENT badges; BRONZE/SILVER/GOLD for TIER badges
    }

    struct TierThresholds {
        uint256 bronze;
        uint256 silver;
        uint256 gold;
    }

    // =========================================================================
    // Custom Errors (decoded by Frontend & verified by Test Suite)
    // =========================================================================

    error UnauthorizedAdmin(address caller);
    error UnauthorizedIssuer(address caller);
    error SoulboundNonTransferable();
    error ZeroAddress();
    error EmptyEventName();
    error InvalidPointReward();
    error EventNotFound(uint256 eventId);
    error EventInactive(uint256 eventId);
    error AlreadyClaimed(address student, uint256 eventId);
    error InvalidMetadataHash();
    error DuplicateBadge(address student, uint256 eventId, bytes32 metadataHash);
    error BadgeNotFound(uint256 badgeId);
    error EmptyBatch();
    error BatchTooLarge(uint256 provided, uint256 maxAllowed);
    error ArrayLengthMismatch(uint256 studentsLength, uint256 hashesLength);
    error DuplicateStudentInBatch(address student);
    error InvalidTierThresholds(uint256 bronze, uint256 silver, uint256 gold);

    // =========================================================================
    // Events
    // =========================================================================

    event IssuerAdded(address indexed issuer, address indexed admin);
    event IssuerRemoved(address indexed issuer, address indexed admin);

    event EventRegistered(
        uint256 indexed eventId,
        string name,
        uint256 pointReward,
        address indexed creator,
        uint256 timestamp
    );

    event EventStatusUpdated(
        uint256 indexed eventId,
        bool active,
        address indexed updatedBy
    );

    event PointsAwarded(
        address indexed student,
        uint256 indexed eventId,
        uint256 amount,
        address indexed issuer,
        uint256 timestamp
    );

    event TierThresholdsUpdated(
        uint256 bronze,
        uint256 silver,
        uint256 gold,
        address indexed admin
    );

    event TierBadgeMinted(
        address indexed student,
        uint256 indexed badgeId,
        Tier tier,
        uint256 timestamp
    );

    event BadgeIssued(
        uint256 indexed badgeId,
        address indexed recipient,
        address indexed issuer,
        uint256 eventId,
        bytes32 metadataHash,
        BadgeKind kind,
        Tier tier,
        uint256 issuedAt
    );

    event BatchPointsAwarded(
        uint256 indexed eventId,
        address indexed issuer,
        uint256 count,
        uint256 timestamp
    );

    event BatchBadgesIssued(
        uint256 indexed eventId,
        address indexed issuer,
        uint256 count,
        uint256 timestamp
    );

    // =========================================================================
    // Role & Configuration Management (ADMIN_ROLE)
    // =========================================================================

    function ADMIN_ROLE() external view returns (bytes32);

    function ISSUER_ROLE() external view returns (bytes32);

    function MAX_BATCH_SIZE() external view returns (uint256);

    function addIssuer(address account) external;

    function removeIssuer(address account) external;

    function isAdmin(address account) external view returns (bool);

    function isIssuer(address account) external view returns (bool);

    function setTierThresholds(
        uint256 bronze,
        uint256 silver,
        uint256 gold
    ) external;

    function getTierThresholds() external view returns (TierThresholds memory);

    // =========================================================================
    // Extension 1: Event Registry & Points Awarding
    // =========================================================================

    function registerEvent(
        string calldata name,
        uint256 pointReward
    ) external returns (uint256 eventId);

    function setEventActive(uint256 eventId, bool active) external;

    function awardPoints(address student, uint256 eventId) external;

    function getEvent(uint256 eventId) external view returns (Event memory);

    function getAllEvents() external view returns (Event[] memory);

    function eventCount() external view returns (uint256);

    function hasClaimed(
        uint256 eventId,
        address student
    ) external view returns (bool);

    function hasEarnedTier(
        address student,
        Tier tier
    ) external view returns (bool);

    function getStudentHighestTier(address student) external view returns (Tier);

    // =========================================================================
    // Extension 2: Privacy-Preserving Hashed Badge Registry
    // =========================================================================

    function issueBadge(
        address student,
        uint256 eventId,
        bytes32 metadataHash
    ) external returns (uint256 badgeId);

    function verifyBadgeHash(
        uint256 badgeId,
        bytes32 candidateHash
    ) external view returns (bool);

    function getBadge(uint256 badgeId) external view returns (Badge memory);

    function getStudentBadges(
        address student
    ) external view returns (Badge[] memory);

    function badgeCount() external view returns (uint256);

    // =========================================================================
    // Extension 3: Batch Issuance Functions
    // =========================================================================

    function batchAwardPoints(
        address[] calldata students,
        uint256 eventId
    ) external;

    function batchIssueBadges(
        address[] calldata students,
        uint256 eventId,
        bytes32[] calldata hashes
    ) external returns (uint256[] memory badgeIds);
}

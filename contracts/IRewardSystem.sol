// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title IRewardSystem
 * @notice Frozen Day-1 interface for Project 7: SoulBadge (Vertical Module Split).
 * @dev Shared contract boundary across all 3 vertical modules:
 *      - Module A (Member 1): contracts/PointsEngine.sol — RBAC, soulbound points, events, auto-tiers
 *      - Module B (Member 2): contracts/BadgeRegistry.sol — hashed badge registry & verification
 *      - Module C (Member 3): contracts/RewardSystem.sol — batch CSV issuance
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

    struct Club {
        uint256 clubId;
        string name;
        address clubAdmin;
        bool active;
        uint256 createdAt;
    }

    struct Event {
        uint256 eventId;
        uint256 clubId;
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
        uint256 clubId; // 0 for global auto-minted tier badges
        bytes32 metadataHash; // keccak256 of salted off-chain JSON (zero PII on-chain)
        uint256 issuedAt;
        BadgeKind kind;
        Tier tier;
        bool revoked;
        uint256 revokedAt;
        address revokedBy;
        string revocationReason;
    }

    struct TierThresholds {
        uint256 bronze;
        uint256 silver;
        uint256 gold;
    }

    // =========================================================================
    // Custom Errors
    // =========================================================================

    error UnauthorizedAdmin(address caller);
    error UnauthorizedClubAdmin(address caller);
    error UnauthorizedIssuer(address caller);
    error DirectRoleManagementDisabled();
    error SelfAwardNotAllowed(address issuer);
    error SoulboundNonTransferable();
    error ZeroAddress();
    error EmptyClubName();
    error ClubNotFound(uint256 clubId);
    error ClubInactive(uint256 clubId);
    error WalletAlreadyAssigned(address account);
    error NotAnIssuer(address account);
    error WrongClub(address caller, uint256 expectedClubId, uint256 actualClubId);
    error EmptyEventName();
    error InvalidPointReward();
    error EventNotFound(uint256 eventId);
    error EventInactive(uint256 eventId);
    error AlreadyClaimed(address student, uint256 eventId);
    error InvalidMetadataHash();
    error DuplicateBadge(address student, uint256 eventId, bytes32 metadataHash);
    error BadgeNotFound(uint256 badgeId);
    error TierBadgeNotRevocable(uint256 badgeId);
    error UnauthorizedRevoker(address caller, uint256 badgeId);
    error BadgeAlreadyRevoked(uint256 badgeId);
    error EmptyRevocationReason();
    error ReasonTooLong(uint256 length, uint256 maxLength);
    error EmptyBatch();
    error BatchTooLarge(uint256 provided, uint256 maxAllowed);
    error ArrayLengthMismatch(uint256 studentsLength, uint256 hashesLength);
    error DuplicateStudentInBatch(address student);
    error InvalidTierThresholds(uint256 bronze, uint256 silver, uint256 gold);

    // =========================================================================
    // Events
    // =========================================================================

    event ClubRegistered(
        uint256 indexed clubId,
        string name,
        address indexed clubAdmin,
        address indexed admin,
        uint256 timestamp
    );

    event ClubAdminUpdated(
        uint256 indexed clubId,
        address indexed previousAdmin,
        address indexed newAdmin,
        address updatedBy
    );

    event ClubStatusUpdated(
        uint256 indexed clubId,
        bool active,
        address indexed updatedBy
    );

    event IssuerAdded(address indexed issuer, uint256 indexed clubId, address indexed addedBy);
    event IssuerRemoved(address indexed issuer, uint256 indexed clubId, address indexed removedBy);

    event EventRegistered(
        uint256 indexed eventId,
        uint256 indexed clubId,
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

    event BadgeRevoked(
        uint256 indexed badgeId,
        address indexed recipient,
        address indexed revokedBy,
        string reason,
        uint256 timestamp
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
    // Shared Role Constants & Queries
    // =========================================================================

    function ADMIN_ROLE() external view returns (bytes32);

    function CLUB_ADMIN_ROLE() external view returns (bytes32);

    function ISSUER_ROLE() external view returns (bytes32);

    function MAX_BATCH_SIZE() external view returns (uint256);

    function isAdmin(address account) external view returns (bool);

    function isClubAdmin(address account) external view returns (bool);

    function isIssuer(address account) external view returns (bool);

    function getClubAdminClub(address account) external view returns (uint256);

    function getIssuerClub(address account) external view returns (uint256);

    // =========================================================================
    // Multi-Club / Department Registry (Super Admin)
    // =========================================================================

    function registerClub(string calldata name, address clubAdmin) external returns (uint256 clubId);

    function setClubAdmin(uint256 clubId, address newClubAdmin) external;

    function removeClubAdmin(uint256 clubId) external;

    function setClubActive(uint256 clubId, bool active) external;

    function getClub(uint256 clubId) external view returns (Club memory);

    function getAllClubs() external view returns (Club[] memory);

    function clubCount() external view returns (uint256);

    // =========================================================================
    // Module A (Member 1): RBAC, Events & Soulbound Points
    // =========================================================================

    function addIssuer(address account) external;

    function removeIssuer(address account) external;

    function setTierThresholds(uint256 bronze, uint256 silver, uint256 gold) external;

    function getTierThresholds() external view returns (TierThresholds memory);

    function registerEvent(string calldata name, uint256 pointReward) external returns (uint256 eventId);

    function setEventActive(uint256 eventId, bool active) external;

    function awardPoints(address student, uint256 eventId) external;

    function getEvent(uint256 eventId) external view returns (Event memory);

    function getAllEvents() external view returns (Event[] memory);

    function eventCount() external view returns (uint256);

    function hasClaimed(uint256 eventId, address student) external view returns (bool);

    function hasEarnedTier(address student, Tier tier) external view returns (bool);

    function getStudentHighestTier(address student) external view returns (Tier);

    // =========================================================================
    // Module B (Member 2): Hashed Badge Registry & Verification
    // =========================================================================

    function issueBadge(
        address student,
        uint256 eventId,
        bytes32 metadataHash
    ) external returns (uint256 badgeId);

    function revokeBadge(uint256 badgeId, string calldata reason) external;

    function isBadgeRevoked(uint256 badgeId) external view returns (bool);

    function verifyBadgeHash(uint256 badgeId, bytes32 candidateHash) external view returns (bool);

    function getBadge(uint256 badgeId) external view returns (Badge memory);

    function getStudentBadges(address student) external view returns (Badge[] memory);

    function badgeCount() external view returns (uint256);

    function hasEventBadge(uint256 eventId, address student) external view returns (bool);

    // =========================================================================
    // Module C (Member 3): Batch Issuance
    // =========================================================================

    function batchAwardPoints(address[] calldata students, uint256 eventId) external;

    function batchIssueBadges(
        address[] calldata students,
        uint256 eventId,
        bytes32[] calldata hashes
    ) external returns (uint256[] memory badgeIds);
}

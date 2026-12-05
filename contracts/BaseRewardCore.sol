// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IRewardSystem} from "./IRewardSystem.sol";

/**
 * @title BaseRewardCore
 * @notice Shared foundation providing 3-tier RBAC (Super Admin -> Club Admin -> Club Issuer),
 *         multi-club registry, modifiers, and cross-module hooks.
 */
abstract contract BaseRewardCore is AccessControl, IRewardSystem {
    bytes32 public constant override ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant override CLUB_ADMIN_ROLE = keccak256("CLUB_ADMIN_ROLE");
    bytes32 public constant override ISSUER_ROLE = keccak256("ISSUER_ROLE");
    uint256 public constant override MAX_BATCH_SIZE = 50;

    // =========================================================================
    // Club Registry Storage (1-based IDs; 0 means "no club" / global)
    // =========================================================================

    uint256 internal _clubCount;
    mapping(uint256 => Club) internal _clubs;
    mapping(address => uint256) internal _clubAdminOf;
    mapping(address => uint256) internal _issuerClub;

    modifier onlyAdmin() {
        if (!hasRole(ADMIN_ROLE, msg.sender)) {
            revert UnauthorizedAdmin(msg.sender);
        }
        _;
    }

    modifier onlyClubAdmin() {
        if (!hasRole(CLUB_ADMIN_ROLE, msg.sender)) {
            revert UnauthorizedClubAdmin(msg.sender);
        }
        _;
    }

    modifier onlyIssuer() {
        if (!hasRole(ISSUER_ROLE, msg.sender)) {
            revert UnauthorizedIssuer(msg.sender);
        }
        _;
    }

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
        _setRoleAdmin(CLUB_ADMIN_ROLE, ADMIN_ROLE);
        _setRoleAdmin(ISSUER_ROLE, CLUB_ADMIN_ROLE);
    }

    // =========================================================================
    // Disable Direct AccessControl Role Mutations (Preserve Club Scope & Sync)
    // =========================================================================

    function grantRole(bytes32, address) public pure override {
        revert DirectRoleManagementDisabled();
    }

    function revokeRole(bytes32, address) public pure override {
        revert DirectRoleManagementDisabled();
    }

    function renounceRole(bytes32, address) public pure override {
        revert DirectRoleManagementDisabled();
    }

    // =========================================================================
    // Role & Club Queries
    // =========================================================================

    function isAdmin(address account) external view override returns (bool) {
        return hasRole(ADMIN_ROLE, account);
    }

    function isClubAdmin(address account) external view override returns (bool) {
        return hasRole(CLUB_ADMIN_ROLE, account);
    }

    function isIssuer(address account) external view override returns (bool) {
        return hasRole(ISSUER_ROLE, account);
    }

    function getClubAdminClub(address account) external view override returns (uint256) {
        return _clubAdminOf[account];
    }

    function getIssuerClub(address account) external view override returns (uint256) {
        return _issuerClub[account];
    }

    // =========================================================================
    // Multi-Club Management (Super Admin only)
    // =========================================================================

    function registerClub(
        string calldata name,
        address clubAdmin
    ) external virtual override onlyAdmin returns (uint256 clubId) {
        if (bytes(name).length == 0) revert EmptyClubName();
        if (clubAdmin == address(0)) revert ZeroAddress();
        _requireUnassigned(clubAdmin);

        clubId = ++_clubCount;
        _clubs[clubId] = Club({
            clubId: clubId,
            name: name,
            clubAdmin: clubAdmin,
            active: true,
            createdAt: block.timestamp
        });

        _clubAdminOf[clubAdmin] = clubId;
        _grantRole(CLUB_ADMIN_ROLE, clubAdmin);

        emit ClubRegistered(clubId, name, clubAdmin, msg.sender, block.timestamp);
    }

    function setClubAdmin(
        uint256 clubId,
        address newClubAdmin
    ) external virtual override onlyAdmin {
        if (clubId == 0 || clubId > _clubCount) revert ClubNotFound(clubId);
        if (newClubAdmin == address(0)) revert ZeroAddress();
        _requireUnassigned(newClubAdmin);

        Club storage club = _clubs[clubId];
        address prev = club.clubAdmin;
        if (prev != address(0)) {
            _clubAdminOf[prev] = 0;
            _revokeRole(CLUB_ADMIN_ROLE, prev);
        }

        club.clubAdmin = newClubAdmin;
        _clubAdminOf[newClubAdmin] = clubId;
        _grantRole(CLUB_ADMIN_ROLE, newClubAdmin);

        emit ClubAdminUpdated(clubId, prev, newClubAdmin, msg.sender);
    }

    function removeClubAdmin(uint256 clubId) external virtual override onlyAdmin {
        if (clubId == 0 || clubId > _clubCount) revert ClubNotFound(clubId);
        Club storage club = _clubs[clubId];
        address prev = club.clubAdmin;
        if (prev == address(0)) revert ZeroAddress();

        club.clubAdmin = address(0);
        _clubAdminOf[prev] = 0;
        _revokeRole(CLUB_ADMIN_ROLE, prev);

        emit ClubAdminUpdated(clubId, prev, address(0), msg.sender);
    }

    function setClubActive(uint256 clubId, bool active) external virtual override onlyAdmin {
        if (clubId == 0 || clubId > _clubCount) revert ClubNotFound(clubId);
        _clubs[clubId].active = active;
        emit ClubStatusUpdated(clubId, active, msg.sender);
    }

    function getClub(uint256 clubId) external view virtual override returns (Club memory) {
        if (clubId == 0 || clubId > _clubCount) revert ClubNotFound(clubId);
        return _clubs[clubId];
    }

    function getAllClubs() external view virtual override returns (Club[] memory) {
        uint256 total = _clubCount;
        Club[] memory list = new Club[](total);
        for (uint256 i = 0; i < total; ) {
            list[i] = _clubs[i + 1];
            unchecked {
                ++i;
            }
        }
        return list;
    }

    function clubCount() external view virtual override returns (uint256) {
        return _clubCount;
    }

    // =========================================================================
    // Internal Helpers & Cross-Module Hooks
    // =========================================================================

    function _requireUnassigned(address account) internal view {
        if (hasRole(ADMIN_ROLE, account) || _clubAdminOf[account] != 0 || _issuerClub[account] != 0) {
            revert WalletAlreadyAssigned(account);
        }
    }

    function _requireActiveClub(uint256 clubId) internal view returns (Club storage club) {
        if (clubId == 0 || clubId > _clubCount) revert ClubNotFound(clubId);
        club = _clubs[clubId];
        if (!club.active) revert ClubInactive(clubId);
    }

    /// @dev Implemented by Module A (PointsEngine) so Module B & C can validate active events & club scope.
    function _requireActiveEvent(uint256 eventId) internal view virtual returns (Event storage);

    function _requireActiveEventForIssuer(uint256 eventId) internal view virtual returns (Event storage);
}

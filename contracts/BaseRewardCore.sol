// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {IRewardSystem} from "./IRewardSystem.sol";

/**
 * @title BaseRewardCore
 * @notice Shared Day-1 foundation providing role constants, modifiers, and cross-module hooks.
 */
abstract contract BaseRewardCore is AccessControl, IRewardSystem {
    bytes32 public constant override ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant override ISSUER_ROLE = keccak256("ISSUER_ROLE");
    uint256 public constant override MAX_BATCH_SIZE = 50;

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

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
        _setRoleAdmin(ISSUER_ROLE, ADMIN_ROLE);
    }

    function isAdmin(address account) external view override returns (bool) {
        return hasRole(ADMIN_ROLE, account);
    }

    function isIssuer(address account) external view override returns (bool) {
        return hasRole(ISSUER_ROLE, account);
    }

    /// @dev Implemented by Module A (PointsEngine) so Module B & C can validate active events.
    function _requireActiveEvent(uint256 eventId) internal view virtual returns (Event storage);
}

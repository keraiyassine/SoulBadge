# SoulBadge — ENSIA Tokenized Reward & Credential System (Project 7)

Local-network DApp awarding students non-transferable (soulbound) reward points and privacy-preserving blockchain-verified credentials.

## Vertical Team Ownership

| Member | Module | Solidity | Tests | Frontend (`frontend/src/modules/`) |
| :--- | :--- | :--- | :--- | :--- |
| **Member 1** | **Module A** — RBAC, Events & Soulbound Points | `contracts/PointsEngine.sol` | `test/moduleA.test.js` | `moduleA/` (Admin/Issuer Console, Student Points & Tier Progress) |
| **Member 2** | **Module B** — Hashed Badges & Public QR Verifier | `contracts/BadgeRegistry.sol` | `test/moduleB.test.js` | `moduleB/` (JSON Hash Utility, Badge Gallery/QR, Public Verifier) |
| **Member 3** | **Module C** — Batch CSV, Wallet & DevOps | `contracts/RewardSystem.sol` | `test/moduleC.test.js` | `moduleC/` + `context/Web3Context.jsx` (Wallet Guard, CSV Uploader, Timeline) |

### Inheritance Chain
`BaseRewardCore` (Shared RBAC + Soulbound ERC-20) → `BadgeRegistry` (Module B) → `PointsEngine` (Module A) → `RewardSystem` (Module C)

## Quick Start

```bash
# 1. Install root (Hardhat) & frontend (React) dependencies
npm install
npm --prefix frontend install

# 2. Compile contracts & run tests
npm run compile
npm test

# 3. Start local Hardhat blockchain (Terminal 1)
npm run node

# 4. Deploy contract & export ABI to frontend (Terminal 2)
npm run deploy:local

# 5. Start React dev server (Terminal 3)
npm run frontend:dev
```

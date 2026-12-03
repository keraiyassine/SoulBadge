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

# 4. Deploy contract, export ABI to frontend, and seed demo data (Terminal 2)
npm run demo:local        # = deploy:local + seed:local

# 5. Start React dev server (Terminal 3)
npm run frontend:dev
```

## Demo Data (Module C)

`npm run seed:local` (run by `demo:local`) creates:

| Account (Hardhat #) | Role |
| :--- | :--- |
| #0 | Admin (ENSIA) |
| #1 | Issuer: AI Club |
| #2 | Issuer: Cybersecurity Club |
| #3, #4, #5 | Students Amina, Yacine, Lina |

Events #1 and #2 are already used (Amina reaches Bronze). Event #3 "ENSIA Hackathon 2026 Finals" is left
fresh for the CSV demo. Issued certificates are written to `demo/certificates/` (git-ignored), including a
`TAMPERED-...json` copy to show the Public Verifier rejecting it.

Sample CSVs in `demo/csv/`:
- `hackathon_finalists.csv`: 10 valid rows (use with event #3 as issuer #1)
- `solidity_workshop_attendees.csv`: 17 rows
- `broken_example.csv`: bad address, duplicate row and missing ID, to show the preview validation

Import account private keys from the `npm run node` output into MetaMask, and add the network
`http://127.0.0.1:8545`, chain ID 31337 (the app's "Switch to Localhost" button can add it for you).
After restarting the node, clear MetaMask's activity data (Settings → Advanced) to reset nonces.

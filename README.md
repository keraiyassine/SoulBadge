# SoulBadge — Tokenized Reward & Credential System (Project 7)

![Solidity](https://img.shields.io/badge/Solidity-0.8.24-363636?logo=solidity)
![Hardhat](https://img.shields.io/badge/Hardhat-2.22-FFF100?logo=ethereum&logoColor=black)
![OpenZeppelin](https://img.shields.io/badge/OpenZeppelin-v5.1-4E5EE4)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![ethers.js](https://img.shields.io/badge/ethers.js-v6-2535A0)
![Tests](https://img.shields.io/badge/Tests-57%2F57%20Passing-2ea44f)
![License: MIT](https://img.shields.io/badge/License-MIT-green)

**SoulBadge** is a local-network Ethereum decentralized application (DApp) built for **ENSIA** that awards students **non-transferable (soulbound) reward points (`SBP`)** and **privacy-preserving, blockchain-verified credentials** for workshops, hackathons, competitions, and club activities.

---

## Why Blockchain?

In a centralized campus rewards database, an operator can silently alter balances, issue unverified awards, or delete past recognitions. SoulBadge encodes issuance rules directly in a Solidity smart contract so students, clubs, and external verifiers (recruiters, professors, partner institutions) can independently confirm that points and credentials originated from authorized club issuers and have never been tampered with—without storing any personal data (PII) on-chain.

---

## Key Features

- **3-Tier Multi-Club Role-Based Access Control (RBAC):** Powered by OpenZeppelin `AccessControl` with strict on-chain isolation:
  - **Super Admin (`ADMIN_ROLE`):** Registers campus clubs, assigns/removes Club Admins, pauses/activates clubs, removes any issuer, revokes any badge, and configures global milestone thresholds.
  - **Club Admin (`CLUB_ADMIN_ROLE`):** Scoped to a single club (`1 wallet = 1 role/club`); adds/removes issuers, toggles events, and revokes badges strictly for their own club.
  - **Club Issuer (`ISSUER_ROLE`):** Creates club-scoped events, awards points, and issues/revokes credentials strictly within their own club.
- **Soulbound Reward Points (`SBP`):** ERC-20 compatible (`decimals = 0`) with zero monetary value. `transfer`, `approve`, `transferFrom`, and wallet-to-wallet `_update` hooks permanently revert with `SoulboundNonTransferable()`.
- **Anti-Duplicate Event Registry & Auto-Tier Milestones:** Each campus event locks a fixed point cap (`pointReward`) and enforces `hasClaimed[eventId][student]` to block double claims. Crossing configurable milestones (**100 Bronze**, **300 Silver**, **600 Gold**) automatically mints global tier badges in the same transaction.
- **Privacy-Preserving Hashed Certificates & Wallet-Free Public Verifier:** Student PII (`fullName`, `studentId`) stays off-chain inside a salted JSON certificate (`soulbadge-cert-v1` + 32-byte random salt). Only the `keccak256` hash is anchored on-chain. Anyone can verify a badge via QR link (`?verify=<id>`), badge ID, wallet address, or JSON upload—**with no wallet or login required**.
- **Auditable Certificate Revocation with Reason:** Super Admin, the certificate's Club Admin, or the original active Issuer can revoke a mistakenly issued event certificate with an immutable on-chain reason (up to 200 chars) and `BadgeRevoked` event. The original record remains permanently auditable, `verifyBadgeHash` immediately returns `false`, and the Public Verifier flags it as revoked—while allowing a corrected certificate (with a new hash) to be re-issued. Global milestone tier badges are derived from immutable soulbound points and cannot be revoked (`TierBadgeNotRevocable`).
- **Gas-Safe Batch CSV Issuance:** Club organizers can upload attendee CSV lists, preview validation and live on-chain claim status (including self-award skipping), execute atomic batches (capped at **50 students/tx**), and export a `.zip` bundle containing the salted JSON certificates and a `list.csv` summary.
- **Live On-Chain Activity Log:** Real-time chronological audit trail streamed from blockchain event logs with category and wallet filters.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Frontend ["React + Vite + ethers.js v6"]
        UI["Student Dashboard · Issuer · Club Admin · Super Admin · Activity"]
        Verifier["Wallet-Free Public QR & JSON Verifier"]
        CertUtil["Off-Chain Salted keccak256 Certificate Generator"]
    end

    subgraph Chain ["Local Hardhat Node (Chain ID 31337)"]
        direction TB
        Core["BaseRewardCore (3-Tier Multi-Club RBAC & Club Registry)"]
        Badges["BadgeRegistry (Hashed Badges, verifyBadgeHash & Revocation)"]
        Points["PointsEngine (Soulbound ERC-20, Club Events & Auto-Tiers)"]
        Batch["RewardSystem (Atomic Batch CSV Issuance, cap = 50)"]
        Core --> Badges --> Points --> Batch
    end

    UI -- "MetaMask Signed Tx (write)" --> Batch
    UI -- "JSON-RPC (read)" --> Batch
    Verifier -- "Read-Only JSON-RPC (no wallet)" --> Batch
    CertUtil -. "bytes32 metadataHash only (zero PII)" .-> Batch
```

The four Solidity layers compile via inheritance into a **single deployed `RewardSystem` contract**—combining modular maintainability with zero cross-contract call overhead.

---

## Repository Structure

```text
SoulBadge/
├── contracts/
│   ├── IRewardSystem.sol        # Frozen interface (structs, enums, events, 31 custom errors)
│   ├── BaseRewardCore.sol       # 3-tier Multi-Club RBAC, club registry & hardened AccessControl
│   ├── BadgeRegistry.sol        # Privacy-preserving hashed badge registry, verifier & revocation
│   ├── PointsEngine.sol         # Soulbound ERC-20, club-scoped events & auto-tier badges
│   └── RewardSystem.sol         # Deployable contract with atomic batch issuance (max 50)
├── scripts/
│   ├── deploy.js                # Compiles, deploys, and exports ABI + address to frontend
│   └── seed.js                  # Seeds demo clubs, admins, issuers, events, points & certs
├── test/
│   ├── moduleA.test.js          # Multi-club RBAC, soulbound points, events, auto-tiers & security (15 tests)
│   ├── moduleB.test.js          # Hashing, badge registry, verifier & revocation tests (29 tests)
│   └── moduleC.test.js          # Batch issuance edge cases & gas benchmarks (13 tests)
├── demo/
│   ├── csv/                     # Sample attendee CSVs (valid + broken-row demo files)
│   └── certificates/            # Generated valid & tampered JSON certs (created by demo:local)
├── frontend/
│   └── src/
│       ├── context/Web3Context.jsx
│       ├── utils/contractErrors.js
│       └── modules/             # Modular React views (Points/Club/Admin, Badges/Revoke/Verifier, Batch/Log)
├── report/
│   ├── SoulBadge_Report.tex     # IEEE double-column LaTeX source
│   └── SoulBadge_Report.pdf     # Compiled 5-page technical report
├── hardhat.config.js
└── package.json
```

---

## Quick Start (Local Network)

### Prerequisites

- [Node.js](https://nodejs.org/) v18+ (tested on v22)
- [MetaMask](https://metamask.io/) browser extension (optional for read-only verification)

### 1. Install Dependencies

```bash
npm install
npm --prefix frontend install
```

### 2. Start Local Blockchain (Terminal 1)

```bash
npm run node
```

Starts a local Hardhat Ethereum node on `http://127.0.0.1:8545` (Chain ID `31337`) with 20 pre-funded test accounts (`10,000 ETH` each).

### 3. Deploy & Seed Demo Data (Terminal 2)

```bash
npm run demo:local
```

Deploys `RewardSystem`, exports the live contract address and ABI to `frontend/src/config/contract.json`, registers 2 campus clubs (`AI Club` and `Cybersecurity Club`), assigns their Club Admins and Issuers, creates 3 club-scoped events, awards sample points (unlocking Bronze tier for Amina), and writes valid + tampered test certificates under `demo/certificates/`.

_(To deploy a blank contract without seed data, run `npm run deploy:local` instead.)_

### 4. Start the Web Application (Terminal 3)

```bash
npm run frontend:dev
```

Open `http://localhost:5173`.

### 5. MetaMask Local Network Configuration

If MetaMask is on another network, click **Switch** in the wrong-network banner, or add manually:

- **Network Name:** `Hardhat Localhost`
- **RPC URL:** `http://127.0.0.1:8545`
- **Chain ID:** `31337`
- **Currency Symbol:** `ETH`

Import the local test private keys printed in Terminal 1 to explore each role:

| Hardhat Account | Role in Seeded Demo                    | Permissions / What to Try                                                                                    |
| :-------------: | :------------------------------------- | :----------------------------------------------------------------------------------------------------------- |
|    **`#0`**     | **Super Admin** (ENSIA)                | Register/pause clubs, reassign Club Admins, adjust Bronze/Silver/Gold thresholds                             |
|    **`#1`**     | **Club Admin** (`AI Club`)             | Add/remove `AI Club` issuers, toggle club events, revoke `AI Club` certificates                              |
|    **`#2`**     | **Club Admin** (`Cybersecurity Club`)  | Scoped strictly to `Cybersecurity Club` (cannot touch `AI Club`)                                             |
|    **`#13`**    | **Club Issuer** (`AI Club`)            | Create events, award points, batch-upload `demo/csv/hackathon_finalists.csv` for Event `#3`, export `.zip`   |
|    **`#14`**    | **Club Issuer** (`Cybersecurity Club`) | Scoped strictly to `Cybersecurity Club` events & badges                                                      |
|  **`#3`–`#5`**  | **Students** (Amina, Yacine, Lina)     | View Soulbound `SBP` balance, Bronze/Silver/Gold tiers (`#3` Amina starts at Bronze), download QR/JSON certs |

### 6. Quick Demo Walkthrough (2 Minutes)

1. **Wallet-Free Verification (No MetaMask Needed):** Open the **Verify** tab and upload a valid file from `demo/certificates/badge-*.json` (passes with green **Valid** status), then upload `demo/certificates/TAMPERED-*.json` (rejected immediately).
2. **Atomic Batch CSV Issuance:** Connect MetaMask as Account **`#13`** (`AI Club Issuer`), open **Issue → Upload a list**, select **Event `#3` (ENSIA Hackathon 2026 Finals)**, upload `demo/csv/hackathon_finalists.csv`, and send one batch transaction — automatically downloading `event-3-certificates.zip` (salted JSONs + `list.csv`).
3. **Auditable Revocation:** As Account **`#1`** (`AI Club Admin`) or **`#13`**, revoke an event certificate with a reason (1–200 chars), then re-verify the same badge in **Verify** to see the permanent **Revoked** status and audit reason.

> **Tip (MetaMask Nonce Reset):** If you restart `npm run node` and MetaMask reports a nonce mismatch, clear MetaMask's local activity cache (**Settings → Advanced → Clear activity tab data**).

---

## Automated Tests & Gas Benchmarks

Run the full Hardhat test suite (**57 passing tests**):

```bash
npm test
```

### Verified Batch Gas Benchmarks (`test/moduleC.test.js`)

| Batch Size (Students) | `batchAwardPoints` Gas | Gas / Student | `batchIssueBadges` Gas | Gas / Student |
| :-------------------: | :--------------------: | :-----------: | :--------------------: | :-----------: |
|           1           |        123,688         |    123,688    |        323,341         |    323,341    |
|          10           |        587,250         |    58,725     |       2,665,737        |    266,574    |
|          25           |       1,445,620        |    57,825     |       6,655,625        |    266,225    |
|       50 (cap)        |       3,035,207        |  **60,704**   |       13,464,902       |  **269,298**  |

Batching up to 50 students cuts per-student point issuance gas by **50.9%** (10.1% of a 30M block) and badge issuance gas by **16.7%** (44.9% of a 30M block).

---

## Security & Privacy Highlights

- **Hardened 3-Tier Multi-Club RBAC:** All role mutations go strictly through club-aware functions; direct `AccessControl` `grantRole` / `revokeRole` / `renounceRole` calls revert (`DirectRoleManagementDisabled`) to prevent cross-club sabotage or storage desync.
- **Club Pause & Self-Award Protections:** Pausing a club immediately blocks its Club Admin and Issuers from creating/toggling events, awarding points, or issuing/revoking badges (Super Admin retains oversight). Issuers are also blocked from awarding points or badges to their own wallet (`SelfAwardNotAllowed`).
- **Defense-in-Depth Soulbound Guard:** Blocks `transfer`, `approve`, `transferFrom`, and wallet-to-wallet `_update` transfers.
- **Zero-PII Ledger:** No names, emails, or student IDs are ever written on-chain. Off-chain certificates use a canonical JSON schema + 32-byte random salt to prevent preimage guessing against on-chain `keccak256` hashes.
- **Auditable Certificate Revocation & Immutable Milestones:** Revoked event certificates preserve their original record permanently while invalidating `verifyBadgeHash`; global tier badges remain immutable (`TierBadgeNotRevocable`) to stay consistent with non-burnable soulbound points.
- **Atomic Batches:** `batchAwardPoints` and `batchIssueBadges` reject empty arrays, batches > 50, mismatched lengths, zero addresses, zero hashes, and duplicate entries—reverting all-or-nothing.
- **Known Trade-Offs:** Credentials are bound to user wallets, so losing a private key means losing wallet control (no centralized password reset); issuer honesty remains a real-world trust assumption mitigated by public audit logs, club scoping, revocation, and admin oversight.

---

## Available Scripts

| Command                  | Description                                                               |
| :----------------------- | :------------------------------------------------------------------------ |
| `npm run compile`        | Compile Solidity contracts with Hardhat                                   |
| `npm test`               | Run all 57 unit, security, and gas benchmark tests                        |
| `npm run node`           | Start local Hardhat JSON-RPC node on port `8545`                          |
| `npm run deploy:local`   | Deploy `RewardSystem` and export ABI/address to frontend                  |
| `npm run seed:local`     | Seed demo clubs, admins, issuers, events, points, and sample certificates |
| `npm run demo:local`     | Deploy and seed in a single command                                       |
| `npm run frontend:dev`   | Run Vite dev server on `http://localhost:5173`                            |
| `npm run frontend:build` | Build optimized production bundle in `frontend/dist/`                     |

---

## License

MIT

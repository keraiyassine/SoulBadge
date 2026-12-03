# SoulBadge — Tokenized Reward & Credential System

![Solidity](https://img.shields.io/badge/Solidity-0.8.24-363636?logo=solidity)
![Hardhat](https://img.shields.io/badge/Hardhat-2.22-FFF100?logo=ethereum&logoColor=black)
![OpenZeppelin](https://img.shields.io/badge/OpenZeppelin-v5.1-4E5EE4)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![ethers.js](https://img.shields.io/badge/ethers.js-v6-2535A0)
![License: MIT](https://img.shields.io/badge/License-MIT-green)

**SoulBadge** is a local-network decentralized application (DApp) built for **ENSIA (National School of Artificial Intelligence)** that awards students **non-transferable (soulbound) reward points** and **privacy-preserving, blockchain-verified credentials** for workshops, hackathons, competitions, and club activities.

---

## Why Blockchain?

In a centralized campus rewards database, an operator can silently alter balances, issue unverified awards, or delete past recognitions. SoulBadge encodes issuance rules directly in a Solidity smart contract so students, clubs, and external verifiers (recruiters, professors, partner institutions) can independently confirm that points and credentials originated from authorized issuers and have never been tampered with—without storing any personal data (PII) on-chain.

---

## Key Features

- **On-Chain Role-Based Access Control (RBAC):** Powered by OpenZeppelin `AccessControl` with distinct `ADMIN_ROLE` (manages authorized club issuers and tier thresholds) and `ISSUER_ROLE` (registers events, awards points, issues credentials). Unauthorized calls revert on-chain.
- **Soulbound Reward Points (`SBP`):** ERC-20 compatible (`decimals = 0`) with zero monetary value. `transfer`, `approve`, `transferFrom`, and wallet-to-wallet `_update` hooks permanently revert with `SoulboundNonTransferable()`.
- **Anti-Duplicate Event Registry & Auto-Tier Milestones:** Each campus event locks a fixed point cap (`pointReward`) and enforces `hasClaimed[eventId][student]` to block double claims. Crossing configurable milestones (**100 Bronze**, **300 Silver**, **600 Gold**) automatically mints tier badges in the same transaction.
- **Privacy-Preserving Hashed Certificates & Wallet-Free Public Verifier:** Student PII (`fullName`, `studentId`) stays off-chain inside a salted JSON certificate (`soulbadge-cert-v1` + 32-byte random salt). Only the `keccak256` hash is anchored on-chain. Anyone can verify a badge via QR link, badge ID, wallet address, or JSON upload—**with no wallet or login required**.
- **Gas-Safe Batch CSV Issuance:** Club organizers can upload attendee CSV lists, preview validation and on-chain claim status, execute atomic batches (capped at **50 students/tx**), and export a `.zip` bundle of generated JSON certificates.
- **Live On-Chain Activity Log:** Real-time chronological audit trail streamed from blockchain event logs with category and wallet filters.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Frontend ["React + Vite + ethers.js v6"]
        UI["Student Dashboard · Issuer Console · Admin · Activity Log"]
        Verifier["Wallet-Free Public QR & JSON Verifier"]
        CertUtil["Off-Chain Salted keccak256 Certificate Generator"]
    end

    subgraph Chain ["Local Hardhat Node (Chain ID 31337)"]
        direction TB
        Core["BaseRewardCore (OpenZeppelin AccessControl)"]
        Badges["BadgeRegistry (Hashed Badges & verifyBadgeHash)"]
        Points["PointsEngine (Soulbound ERC-20, Events & Auto-Tiers)"]
        Batch["RewardSystem (Batch CSV Issuance, cap = 50)"]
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
│   ├── IRewardSystem.sol        # Frozen interface (structs, enums, events, custom errors)
│   ├── BaseRewardCore.sol       # Shared RBAC roles & modifiers (OpenZeppelin AccessControl)
│   ├── BadgeRegistry.sol        # Privacy-preserving hashed badge registry & verification
│   ├── PointsEngine.sol         # Soulbound ERC-20, anti-duplicate events & auto-tier badges
│   └── RewardSystem.sol         # Deployable contract with atomic batch issuance (max 50)
├── scripts/
│   ├── deploy.js                # Compiles, deploys, and exports ABI + address to frontend
│   └── seed.js                  # Seeds demo issuers, events, points, and valid/tampered certs
├── test/
│   ├── moduleA.test.js          # RBAC, soulbound points, events & auto-tier tests (11 tests)
│   ├── moduleB.test.js          # Hashing, badge registry & verifier tests (21 tests)
│   └── moduleC.test.js          # Batch issuance edge cases & gas benchmarks (13 tests)
├── demo/
│   └── csv/                     # Sample attendee CSVs (valid + broken-row demo files)
├── frontend/
│   └── src/
│       ├── context/Web3Context.jsx
│       ├── utils/contractErrors.js
│       └── modules/             # Modular React views (Points/Admin, Badges/Verifier, Batch/Log)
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
This deploys `RewardSystem`, exports the live contract address and ABI to `frontend/src/config/contract.json`, seeds 2 club issuers, 3 campus events, sample points (including a Bronze-tier student), and generates both valid and intentionally tampered certificates under `demo/certificates/`.

*(To deploy a blank contract without seed data, run `npm run deploy:local` instead.)*

### 4. Start the Web Application (Terminal 3)
```bash
npm run frontend:dev
```
Open `http://localhost:5173`.

### 5. MetaMask Local Network Configuration
If MetaMask prompts you, click **Switch** in the wrong-network banner, or add manually:
- **Network Name:** `Hardhat Localhost`
- **RPC URL:** `http://127.0.0.1:8545`
- **Chain ID:** `31337`
- **Currency Symbol:** `ETH`

Import the local test private keys printed in Terminal 1 to explore each role:
- **Account `#0`:** Admin (ENSIA Administration)
- **Account `#1` / `#2`:** Authorized Club Issuers (AI Club / Cybersecurity Club)
- **Account `#3`–`#5`:** Students (`#3` starts at Bronze tier after `npm run demo:local`)

> **Tip:** If you restart `npm run node` and MetaMask reports a nonce mismatch, clear MetaMask's local activity cache (**Settings → search "activity" → Clear activity tab data**).

---

## Automated Tests & Gas Benchmarks

Run the full Hardhat test suite (**45 passing tests**):
```bash
npm test
```

### Verified Batch Gas Benchmarks (`test/moduleC.test.js`)

| Batch Size (Students) | `batchAwardPoints` Gas | Gas / Student | `batchIssueBadges` Gas | Gas / Student |
| :---: | :---: | :---: | :---: | :---: |
| 1 | 114,676 | 114,676 | 284,525 | 284,525 |
| 10 | 577,866 | 57,787 | 2,358,159 | 235,816 |
| 25 | 1,435,624 | 57,425 | 5,900,060 | 236,002 |
| 50 (cap) | 3,024,211 | **60,484** | 11,962,435 | **239,249** |

Batching up to 50 students cuts per-student point issuance gas by **~47%** while staying comfortably inside the 30M Ethereum block gas limit.

---

## Security & Privacy Highlights

- **On-Chain Enforcement Only:** Every admin and issuer action checks `hasRole` inside Solidity and reverts with custom errors (`UnauthorizedAdmin`, `UnauthorizedIssuer`).
- **Defense-in-Depth Soulbound Guard:** Blocks `transfer`, `approve`, `transferFrom`, and wallet-to-wallet `_update` transfers.
- **Zero-PII Ledger:** No names, emails, or student IDs are ever written on-chain. Off-chain certificates use a canonical JSON schema + 32-byte random salt to prevent preimage/dictionary guessing against on-chain `keccak256` hashes.
- **Atomic Batches:** `batchAwardPoints` and `batchIssueBadges` reject empty arrays, batches > 50, mismatched array lengths, zero addresses, zero hashes, and duplicate entries—reverting all-or-nothing so partial CSV states never occur.
- **Known Trade-Offs:** Because credentials are bound to user wallets, losing a private key means losing wallet control (no centralized password reset); issuer honesty remains a real-world trust assumption mitigated by public audit logs and admin revocation (`removeIssuer`).

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run compile` | Compile Solidity contracts with Hardhat |
| `npm test` | Run all 45 unit, security, and gas benchmark tests |
| `npm run node` | Start local Hardhat JSON-RPC node on port `8545` |
| `npm run deploy:local` | Deploy `RewardSystem` and export ABI/address to frontend |
| `npm run seed:local` | Seed demo issuers, events, points, and sample certificates |
| `npm run demo:local` | Deploy and seed in a single command |
| `npm run frontend:dev` | Run Vite dev server on `http://localhost:5173` |
| `npm run frontend:build` | Build optimized production bundle in `frontend/dist/` |

---

## License

MIT

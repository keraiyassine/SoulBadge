import React, { useState } from "react";
import { useWeb3 } from "./context/Web3Context.jsx";
import ModuleAPlaceholder from "./modules/moduleA/ModuleAPlaceholder.jsx";
import ModuleBPlaceholder from "./modules/moduleB/ModuleBPlaceholder.jsx";
import ModuleCPlaceholder from "./modules/moduleC/ModuleCPlaceholder.jsx";

export default function App() {
  const { account, roles, connectWallet, error } = useWeb3();
  const [activeTab, setActiveTab] = useState("moduleA");

  const roleLabel = roles.isAdmin
    ? "Admin"
    : roles.isIssuer
      ? "Issuer"
      : account
        ? "Student"
        : "Guest (Read-Only)";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1 style={{ margin: 0, fontSize: "1.4rem" }}>SoulBadge — ENSIA</h1>
          <small style={{ color: "#475569" }}>
            Tokenized Reward &amp; Credential System (Local Network)
          </small>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="badge-pill">{roleLabel}</span>
          {account ? (
            <span className="badge-pill">
              {account.slice(0, 6)}...{account.slice(-4)}
            </span>
          ) : (
            <button className="btn-primary" onClick={connectWallet}>
              Connect MetaMask
            </button>
          )}
        </div>
      </header>

      {error && (
        <div
          className="card"
          style={{ borderColor: "#fca5a5", background: "#fef2f2", marginBottom: 16 }}
        >
          {error}
        </div>
      )}

      <nav className="tabs">
        <button
          className={`tab-btn ${activeTab === "moduleA" ? "active" : ""}`}
          onClick={() => setActiveTab("moduleA")}
        >
          Module A: Admin, Events &amp; Points (M1)
        </button>
        <button
          className={`tab-btn ${activeTab === "moduleB" ? "active" : ""}`}
          onClick={() => setActiveTab("moduleB")}
        >
          Module B: Badges &amp; Public QR Verifier (M2)
        </button>
        <button
          className={`tab-btn ${activeTab === "moduleC" ? "active" : ""}`}
          onClick={() => setActiveTab("moduleC")}
        >
          Module C: Batch CSV &amp; Timeline (M3)
        </button>
      </nav>

      <main>
        {activeTab === "moduleA" && <ModuleAPlaceholder />}
        {activeTab === "moduleB" && <ModuleBPlaceholder />}
        {activeTab === "moduleC" && <ModuleCPlaceholder />}
      </main>
    </div>
  );
}

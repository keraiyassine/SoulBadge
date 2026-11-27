import React, { useCallback, useEffect, useState } from "react";
import { useWeb3 } from "./context/Web3Context.jsx";
import StudentPointsDashboard from "./modules/moduleA/StudentPointsDashboard.jsx";
import IssuerConsole from "./modules/moduleA/IssuerConsole.jsx";
import AdminConsole from "./modules/moduleA/AdminConsole.jsx";
import ModuleBPlaceholder from "./modules/moduleB/ModuleBPlaceholder.jsx";
import ModuleCPlaceholder from "./modules/moduleC/ModuleCPlaceholder.jsx";
import "./modules/moduleA/moduleA.css";

export default function App() {
  const {
    account,
    chainId,
    expectedChainId,
    roles,
    readContract,
    connectWallet,
    error,
    contractAddress,
  } = useWeb3();

  const [activeTab, setActiveTab] = useState("dashboard");
  const [events, setEvents] = useState([]);
  const [thresholds, setThresholds] = useState({ bronze: 100, silver: 300, gold: 600 });
  const [refreshKey, setRefreshKey] = useState(0);

  // Automatically land on the most relevant workspace when a wallet connects
  useEffect(() => {
    if (roles.isAdmin) setActiveTab("admin");
    else if (roles.isIssuer) setActiveTab("issuer");
    else if (account) setActiveTab("dashboard");
  }, [account, roles.isAdmin, roles.isIssuer]);

  const loadOnChainData = useCallback(async () => {
    if (!readContract) return;
    try {
      const [rawEvents, rawThresholds] = await Promise.all([
        readContract.getAllEvents(),
        readContract.getTierThresholds(),
      ]);

      setEvents(
        rawEvents.map((e) => ({
          eventId: Number(e.eventId),
          name: e.name,
          pointReward: Number(e.pointReward),
          active: e.active,
          creator: e.creator,
          createdAt: Number(e.createdAt),
        }))
      );

      setThresholds({
        bronze: Number(rawThresholds.bronze),
        silver: Number(rawThresholds.silver),
        gold: Number(rawThresholds.gold),
      });
    } catch {
      // Local chain may not be running yet
    }
  }, [readContract]);

  useEffect(() => {
    loadOnChainData();
  }, [loadOnChainData, refreshKey]);

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  const roleLabel = roles.isAdmin
    ? "Admin"
    : roles.isIssuer
      ? "Issuer"
      : account
        ? "Student"
        : "Guest";

  const wrongNetwork = chainId !== null && chainId !== expectedChainId;

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <div className="brand">
            <div className="brand-icon">SB</div>
            <div>
              <h1 className="brand-title">SoulBadge</h1>
              <span className="brand-sub">ENSIA Tokenized Reward &amp; Credential System</span>
            </div>
          </div>

          <div className="wallet-bar">
            {chainId !== null && (
              <span className={`pill ${wrongNetwork ? "pill-network-warn" : "pill-network"}`}>
                {wrongNetwork ? `Wrong Network (${chainId})` : `Localhost (${chainId})`}
              </span>
            )}
            <span className="pill pill-role">{roleLabel}</span>
            {account ? (
              <span className="pill pill-address" title={account}>
                {account.slice(0, 6)}...{account.slice(-4)}
              </span>
            ) : (
              <button className="btn-connect" onClick={connectWallet}>
                Connect MetaMask
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="app-shell">
        {wrongNetwork && (
          <div className="ma-alert ma-alert-error" style={{ marginBottom: 16 }}>
            Please switch MetaMask to your local Hardhat network (Chain ID {expectedChainId}).
          </div>
        )}

        {error && (
          <div className="ma-alert ma-alert-error" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        {!contractAddress && (
          <div className="ma-alert ma-alert-info" style={{ marginBottom: 16 }}>
            Smart contract not deployed yet. Start your local node (<code>npm run node</code>) and
            deploy (<code>npm run deploy:local</code>) to enable live blockchain interactions.
          </div>
        )}

        <nav className="nav-tabs" aria-label="Primary Navigation">
          <button
            className={`nav-tab ${activeTab === "dashboard" ? "active" : ""}`}
            onClick={() => setActiveTab("dashboard")}
          >
            Student Dashboard
          </button>
          <button
            className={`nav-tab ${activeTab === "issuer" ? "active" : ""}`}
            onClick={() => setActiveTab("issuer")}
          >
            Issuer Console
          </button>
          <button
            className={`nav-tab ${activeTab === "admin" ? "active" : ""}`}
            onClick={() => setActiveTab("admin")}
          >
            Admin Console
          </button>
          <button
            className={`nav-tab ${activeTab === "verify" ? "active" : ""}`}
            onClick={() => setActiveTab("verify")}
          >
            Public Verifier
          </button>
          <button
            className={`nav-tab ${activeTab === "activity" ? "active" : ""}`}
            onClick={() => setActiveTab("activity")}
          >
            Activity Log
          </button>
        </nav>

        <main>
          {activeTab === "dashboard" && (
            <div className="ma-stack">
              <StudentPointsDashboard thresholds={thresholds} refreshKey={refreshKey} />
              <ModuleBPlaceholder mode="gallery" />
            </div>
          )}

          {activeTab === "issuer" && (
            <div className="ma-stack">
              <IssuerConsole events={events} onRefresh={triggerRefresh} />
              <ModuleCPlaceholder mode="batch" />
            </div>
          )}

          {activeTab === "admin" && (
            <AdminConsole thresholds={thresholds} onRefresh={triggerRefresh} />
          )}

          {activeTab === "verify" && <ModuleBPlaceholder mode="verifier" />}

          {activeTab === "activity" && <ModuleCPlaceholder mode="timeline" />}
        </main>
      </div>
    </>
  );
}

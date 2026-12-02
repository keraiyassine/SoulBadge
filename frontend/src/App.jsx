import React, { useCallback, useEffect, useState } from "react";
import { useWeb3 } from "./context/Web3Context.jsx";
import StudentPointsDashboard from "./modules/moduleA/StudentPointsDashboard.jsx";
import IssuerConsole from "./modules/moduleA/IssuerConsole.jsx";
import AdminConsole from "./modules/moduleA/AdminConsole.jsx";
import BadgeGallery from "./modules/moduleB/BadgeGallery.jsx";
import IssueBadgeForm from "./modules/moduleB/IssueBadgeForm.jsx";
import PublicVerifier from "./modules/moduleB/PublicVerifier.jsx";
import BatchUploader from "./modules/moduleC/BatchUploader.jsx";
import ActivityTimeline from "./modules/moduleC/ActivityTimeline.jsx";
import "./modules/moduleA/moduleA.css";
import "./modules/moduleB/moduleB.css";
import "./modules/moduleC/moduleC.css";

// QR links open the app as ?verify=<badgeId>
const VERIFY_PARAM = new URLSearchParams(window.location.search).get("verify") || "";

export default function App() {
  const {
    account,
    chainId,
    expectedChainId,
    roles,
    readContract,
    connectWallet,
    switchToLocalNetwork,
    wrongNetwork,
    nodeOnline,
    contractFound,
    error,
    contractAddress,
  } = useWeb3();

  const [activeTab, setActiveTab] = useState(VERIFY_PARAM ? "verify" : "dashboard");
  const [events, setEvents] = useState([]);
  const [thresholds, setThresholds] = useState({ bronze: 100, silver: 300, gold: 600 });
  const [refreshKey, setRefreshKey] = useState(0);

  // Automatically land on the most relevant workspace when a wallet connects
  useEffect(() => {
    if (VERIFY_PARAM && !account) return;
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
          <div className="ma-alert ma-alert-error mc-banner" style={{ marginBottom: 16 }}>
            <span>
              MetaMask is on chain {chainId}. SoulBadge only runs on the local Hardhat network (chain{" "}
              {expectedChainId}); transactions are disabled until you switch.
            </span>
            <button className="ma-btn" onClick={switchToLocalNetwork}>Switch to Localhost</button>
          </div>
        )}

        {nodeOnline === false && (
          <div className="ma-alert ma-alert-error" style={{ marginBottom: 16 }}>
            Local blockchain unreachable at 127.0.0.1:8545. Start it with <code>npm run node</code>.
          </div>
        )}

        {nodeOnline && contractAddress && contractFound === false && (
          <div className="ma-alert ma-alert-error" style={{ marginBottom: 16 }}>
            No contract at {contractAddress} on this node (it was probably restarted). Run{" "}
            <code>npm run demo:local</code> to redeploy and seed demo data.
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
              <BadgeGallery events={events} refreshKey={refreshKey} />
            </div>
          )}

          {activeTab === "issuer" && (
            <div className="ma-stack">
              <IssuerConsole events={events} onRefresh={triggerRefresh} />
              <IssueBadgeForm events={events} onRefresh={triggerRefresh} />
              <BatchUploader events={events} onRefresh={triggerRefresh} />
            </div>
          )}

          {activeTab === "admin" && (
            <AdminConsole thresholds={thresholds} onRefresh={triggerRefresh} />
          )}

          {activeTab === "verify" && <PublicVerifier events={events} initialBadgeId={VERIFY_PARAM} />}

          {activeTab === "activity" && <ActivityTimeline refreshKey={refreshKey} />}
        </main>
      </div>
    </>
  );
}

import React, { useCallback, useEffect, useState } from "react";
import { Activity, Award, LayoutDashboard, ScanLine, Settings2, ShieldCheck, Wallet } from "lucide-react";
import { useWeb3 } from "./context/Web3Context.jsx";
import { Alert, Avatar, short } from "./components/ui.jsx";
import StudentPointsDashboard from "./modules/moduleA/StudentPointsDashboard.jsx";
import IssuerConsole from "./modules/moduleA/IssuerConsole.jsx";
import AdminConsole from "./modules/moduleA/AdminConsole.jsx";
import BadgeGallery from "./modules/moduleB/BadgeGallery.jsx";
import IssueBadgeForm from "./modules/moduleB/IssueBadgeForm.jsx";
import PublicVerifier from "./modules/moduleB/PublicVerifier.jsx";
import BatchUploader from "./modules/moduleC/BatchUploader.jsx";
import ActivityTimeline from "./modules/moduleC/ActivityTimeline.jsx";

const VERIFY_PARAM = new URLSearchParams(window.location.search).get("verify") || "";

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "issuer", label: "Issue", icon: Award },
  { id: "admin", label: "Admin", icon: Settings2 },
  { id: "verify", label: "Verify", icon: ScanLine },
  { id: "activity", label: "Activity", icon: Activity },
];

export default function App() {
  const {
    account, chainId, expectedChainId, roles, readContract, connectWallet, switchToLocalNetwork,
    wrongNetwork, nodeOnline, contractFound, error, contractAddress,
  } = useWeb3();

  const [tab, setTab] = useState(VERIFY_PARAM ? "verify" : "dashboard");
  const [events, setEvents] = useState([]);
  const [thresholds, setThresholds] = useState({ bronze: 100, silver: 300, gold: 600 });
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    if (VERIFY_PARAM && !account) return;
    if (roles.isAdmin) setTab("admin");
    else if (roles.isIssuer) setTab("issuer");
    else if (account) setTab("dashboard");
  }, [account, roles.isAdmin, roles.isIssuer]);

  const load = useCallback(async () => {
    if (!readContract) return;
    try {
      const [rawEvents, t] = await Promise.all([readContract.getAllEvents(), readContract.getTierThresholds()]);
      setEvents(rawEvents.map((e) => ({
        eventId: Number(e.eventId),
        name: e.name,
        pointReward: Number(e.pointReward),
        active: e.active,
        creator: e.creator,
        createdAt: Number(e.createdAt),
      })));
      setThresholds({ bronze: Number(t.bronze), silver: Number(t.silver), gold: Number(t.gold) });
    } catch {
      setEvents([]);
    }
  }, [readContract]);

  useEffect(() => { load(); }, [load, refreshKey, contractFound]);

  const role = roles.isAdmin ? "Admin" : roles.isIssuer ? "Issuer" : account ? "Student" : null;

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark"><ShieldCheck size={20} /></span>
            <div>SoulBadge<small>ENSIA rewards &amp; credentials</small></div>
          </div>
          <div className="topbar-actions">
            {chainId !== null && (
              <span className={`chip ${wrongNetwork ? "chip-warn" : ""}`}>
                <span className="chip-dot" />
                {wrongNetwork ? `Chain ${chainId}` : "Localhost"}
              </span>
            )}
            {role && <span className="chip chip-role">{role}</span>}
            {account ? (
              <span className="chip" title={account}><Avatar address={account} />{short(account)}</span>
            ) : (
              <button className="btn" onClick={connectWallet}><Wallet size={16} />Connect wallet</button>
            )}
          </div>
        </div>
      </header>

      <div className="page">
        <nav className="tabs">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`tab ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
              <Icon size={17} />{label}
            </button>
          ))}
        </nav>

        <div className="stack" style={{ marginBottom: 16 }}>
          {wrongNetwork && (
            <Alert type="error" action={<button className="btn btn-sm" onClick={switchToLocalNetwork}>Switch network</button>}>
              Your wallet is on chain {chainId}. Switch to the local network (chain {expectedChainId}) to send transactions.
            </Alert>
          )}
          {nodeOnline === false && (
            <Alert type="error">The local blockchain is not running. Start it with <code>npm run node</code>.</Alert>
          )}
          {nodeOnline && (!contractAddress || contractFound === false) && (
            <Alert type="warning">No contract deployed on this node. Run <code>npm run demo:local</code>.</Alert>
          )}
          {error && <Alert type="error">{error}</Alert>}
        </div>

        <main>
          {tab === "dashboard" && (
            <div className="stack">
              <StudentPointsDashboard thresholds={thresholds} refreshKey={refreshKey} />
              <BadgeGallery events={events} refreshKey={refreshKey} />
            </div>
          )}
          {tab === "issuer" && (
            <div className="stack">
              <IssuerConsole events={events} onRefresh={refresh} />
              <div className="grid">
                <IssueBadgeForm events={events} onRefresh={refresh} />
              </div>
              <BatchUploader events={events} onRefresh={refresh} />
            </div>
          )}
          {tab === "admin" && <AdminConsole thresholds={thresholds} onRefresh={refresh} />}
          {tab === "verify" && <PublicVerifier events={events} initialBadgeId={VERIFY_PARAM} />}
          {tab === "activity" && <ActivityTimeline refreshKey={refreshKey} />}
        </main>
      </div>
    </>
  );
}

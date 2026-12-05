import React, { useCallback, useEffect, useState } from "react";
import { useWeb3 } from "./context/Web3Context.jsx";
import { Avatar, Note, short } from "./components/ui.jsx";
import StudentPointsDashboard from "./modules/moduleA/StudentPointsDashboard.jsx";
import IssuerConsole from "./modules/moduleA/IssuerConsole.jsx";
import AdminConsole from "./modules/moduleA/AdminConsole.jsx";
import BadgeGallery from "./modules/moduleB/BadgeGallery.jsx";
import IssueBadgeForm from "./modules/moduleB/IssueBadgeForm.jsx";
import RevokeBadgeForm from "./modules/moduleB/RevokeBadgeForm.jsx";
import PublicVerifier from "./modules/moduleB/PublicVerifier.jsx";
import BatchUploader from "./modules/moduleC/BatchUploader.jsx";
import ActivityTimeline from "./modules/moduleC/ActivityTimeline.jsx";

const VERIFY_PARAM = new URLSearchParams(window.location.search).get("verify") || "";
const PAGES = [
  ["home", "My badges"],
  ["issue", "Issue"],
  ["admin", "Admin"],
  ["verify", "Verify"],
  ["activity", "Activity"],
];

export default function App() {
  const {
    account, chainId, expectedChainId, roles, readContract, connectWallet, switchToLocalNetwork,
    wrongNetwork, nodeOnline, contractFound, error, contractAddress,
  } = useWeb3();
  const [page, setPage] = useState(VERIFY_PARAM ? "verify" : "home");
  const [events, setEvents] = useState([]);
  const [thresholds, setThresholds] = useState({ bronze: 100, silver: 300, gold: 600 });
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    if (VERIFY_PARAM) return;
    setPage(roles.isAdmin ? "admin" : roles.isIssuer ? "issue" : "home");
  }, [account, roles.isAdmin, roles.isIssuer]);

  const load = useCallback(async () => {
    if (!readContract) return;
    try {
      const [list, t] = await Promise.all([readContract.getAllEvents(), readContract.getTierThresholds()]);
      setEvents(list.map((e) => ({ eventId: Number(e.eventId), name: e.name, pointReward: Number(e.pointReward), active: e.active })));
      setThresholds({ bronze: Number(t.bronze), silver: Number(t.silver), gold: Number(t.gold) });
    } catch {
      setEvents([]);
    }
  }, [readContract]);

  useEffect(() => { load(); }, [load, refreshKey, contractFound]);

  const role = roles.isAdmin ? "Admin" : roles.isIssuer ? "Issuer" : "Student";

  return (
    <>
      <header className="header">
        <div className="header-inner">
          <div className="logo">soulbadge<span>.</span></div>
          <nav className="nav">
            {PAGES.map(([id, label]) => (
              <button key={id} className={page === id ? "active" : ""} onClick={() => setPage(id)}>{label}</button>
            ))}
          </nav>
          <div className="header-right">
            {chainId !== null && (
              <span className={`chip ${wrongNetwork ? "chip-bad" : ""}`}>
                <span className="dot" />{wrongNetwork ? "Wrong network" : "Localhost"}
              </span>
            )}
            {account ? (
              <span className="chip" title={account}>
                <Avatar address={account} />{short(account)}<span className="muted">· {role}</span>
              </span>
            ) : (
              <button className="btn btn-sm" onClick={connectWallet}>Connect wallet</button>
            )}
          </div>
        </div>
      </header>

      <main className="main">
        {wrongNetwork && (
          <Note type="error" action={<button className="btn btn-sm" onClick={switchToLocalNetwork}>Switch</button>}>
            Your wallet is on chain {chainId}. SoulBadge runs on the local network (chain {expectedChainId}).
          </Note>
        )}
        {nodeOnline === false && <Note type="error">The local blockchain is off. Start it with <code>npm run node</code>.</Note>}
        {nodeOnline && (!contractAddress || contractFound === false) && (
          <Note type="warning">Nothing is deployed on this node yet. Run <code>npm run demo:local</code>.</Note>
        )}
        {error && <Note type="error">{error}</Note>}

        {page === "home" && (
          <>
            <StudentPointsDashboard thresholds={thresholds} refreshKey={refreshKey} />
            <BadgeGallery events={events} refreshKey={refreshKey} />
          </>
        )}
        {page === "issue" && (
          <>
            <IssuerConsole events={events} onRefresh={refresh} />
            <IssueBadgeForm events={events} onRefresh={refresh} />
            <RevokeBadgeForm events={events} onRefresh={refresh} />
            <BatchUploader events={events} onRefresh={refresh} />
          </>
        )}
        {page === "admin" && (
          <>
            <AdminConsole thresholds={thresholds} onRefresh={refresh} />
            <RevokeBadgeForm events={events} onRefresh={refresh} />
          </>
        )}
        {page === "verify" && <PublicVerifier events={events} initialBadgeId={VERIFY_PARAM} />}
        {page === "activity" && <ActivityTimeline refreshKey={refreshKey} />}
      </main>
    </>
  );
}

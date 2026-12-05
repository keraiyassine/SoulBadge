import React, { useCallback, useEffect, useState } from "react";
import { useWeb3 } from "./context/Web3Context.jsx";
import { Avatar, Note, short } from "./components/ui.jsx";
import StudentPointsDashboard from "./modules/moduleA/StudentPointsDashboard.jsx";
import IssuerConsole from "./modules/moduleA/IssuerConsole.jsx";
import ClubAdminConsole from "./modules/moduleA/ClubAdminConsole.jsx";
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
  ["club", "Club admin"],
  ["admin", "Super admin"],
  ["verify", "Verify"],
  ["activity", "Activity"],
];

export default function App() {
  const {
    account, chainId, expectedChainId, roles, readContract, connectWallet, switchToLocalNetwork,
    wrongNetwork, nodeOnline, contractFound, error, contractAddress,
  } = useWeb3();
  const [page, setPage] = useState(VERIFY_PARAM ? "verify" : "home");
  const [clubs, setClubs] = useState([]);
  const [events, setEvents] = useState([]);
  const [thresholds, setThresholds] = useState({ bronze: 100, silver: 300, gold: 600 });
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    if (VERIFY_PARAM) return;
    setPage(roles.isAdmin ? "admin" : roles.isClubAdmin ? "club" : roles.isIssuer ? "issue" : "home");
  }, [account, roles.isAdmin, roles.isClubAdmin, roles.isIssuer]);

  const load = useCallback(async () => {
    if (!readContract) return;
    try {
      const [clubList, eventList, t] = await Promise.all([
        readContract.getAllClubs(),
        readContract.getAllEvents(),
        readContract.getTierThresholds(),
      ]);
      setClubs(clubList.map((c) => ({ clubId: Number(c.clubId), name: c.name, clubAdmin: c.clubAdmin, active: c.active })));
      setEvents(eventList.map((e) => ({
        eventId: Number(e.eventId),
        clubId: Number(e.clubId),
        name: e.name,
        pointReward: Number(e.pointReward),
        active: e.active,
      })));
      setThresholds({ bronze: Number(t.bronze), silver: Number(t.silver), gold: Number(t.gold) });
    } catch {
      setClubs([]);
      setEvents([]);
    }
  }, [readContract]);

  useEffect(() => { load(); }, [load, refreshKey, contractFound]);

  const clubsById = Object.fromEntries(clubs.map((c) => [c.clubId, c]));
  const myClubId = roles.isClubAdmin ? roles.clubAdminClubId : roles.isIssuer ? roles.issuerClubId : 0;
  const myClubName = myClubId ? clubsById[myClubId]?.name || `Club #${myClubId}` : "";
  const role = roles.isAdmin
    ? "Super Admin"
    : roles.isClubAdmin
      ? `Club Admin · ${myClubName}`
      : roles.isIssuer
        ? `Issuer · ${myClubName}`
        : "Student";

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
            <BadgeGallery events={events} clubs={clubs} refreshKey={refreshKey} />
          </>
        )}
        {page === "issue" && (
          <>
            <IssuerConsole events={events} clubs={clubs} onRefresh={refresh} />
            <IssueBadgeForm events={events} clubs={clubs} onRefresh={refresh} />
            <RevokeBadgeForm events={events} clubs={clubs} onRefresh={refresh} />
            <BatchUploader events={events} clubs={clubs} onRefresh={refresh} />
          </>
        )}
        {page === "club" && (
          <>
            <ClubAdminConsole clubs={clubs} events={events} onRefresh={refresh} />
            <RevokeBadgeForm events={events} clubs={clubs} onRefresh={refresh} />
          </>
        )}
        {page === "admin" && (
          <>
            <AdminConsole clubs={clubs} thresholds={thresholds} onRefresh={refresh} />
            <RevokeBadgeForm events={events} clubs={clubs} onRefresh={refresh} />
          </>
        )}
        {page === "verify" && <PublicVerifier events={events} clubs={clubs} initialBadgeId={VERIFY_PARAM} />}
        {page === "activity" && <ActivityTimeline clubs={clubs} refreshKey={refreshKey} />}
      </main>
    </>
  );
}

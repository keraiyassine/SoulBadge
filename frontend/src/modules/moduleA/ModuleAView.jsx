import React, { useCallback, useEffect, useState } from "react";
import { useWeb3 } from "../../context/Web3Context.jsx";
import AdminConsole from "./AdminConsole.jsx";
import IssuerConsole from "./IssuerConsole.jsx";
import StudentPointsDashboard from "./StudentPointsDashboard.jsx";
import "./moduleA.css";

export default function ModuleAView() {
  const { readContract, roles, contractAddress } = useWeb3();

  const [subTab, setSubTab] = useState("student");
  const [events, setEvents] = useState([]);
  const [thresholds, setThresholds] = useState({ bronze: 100, silver: 300, gold: 600 });
  const [refreshKey, setRefreshKey] = useState(0);

  // Auto-select role-appropriate view when wallet connects/switches
  useEffect(() => {
    if (roles.isAdmin) setSubTab("admin");
    else if (roles.isIssuer) setSubTab("issuer");
    else setSubTab("student");
  }, [roles.isAdmin, roles.isIssuer]);

  const loadModuleAData = useCallback(async () => {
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
    loadModuleAData();
  }, [loadModuleAData, refreshKey]);

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  return (
    <div className="ma-stack">
      {!contractAddress && (
        <div className="ma-alert ma-alert-info">
          Contract not deployed yet. Run <code>npm run node</code> and{" "}
          <code>npm run deploy:local</code> to connect Module A to your local Hardhat chain.
        </div>
      )}

      <div className="ma-subtabs">
        <button
          className={`ma-subtab ${subTab === "student" ? "active" : ""}`}
          onClick={() => setSubTab("student")}
        >
          Student Points &amp; Tiers
        </button>
        <button
          className={`ma-subtab ${subTab === "issuer" ? "active" : ""}`}
          onClick={() => setSubTab("issuer")}
        >
          Issuer Console
        </button>
        <button
          className={`ma-subtab ${subTab === "admin" ? "active" : ""}`}
          onClick={() => setSubTab("admin")}
        >
          Admin Console
        </button>
      </div>

      {subTab === "student" && (
        <StudentPointsDashboard thresholds={thresholds} refreshKey={refreshKey} />
      )}
      {subTab === "issuer" && (
        <IssuerConsole events={events} onRefresh={triggerRefresh} />
      )}
      {subTab === "admin" && (
        <AdminConsole thresholds={thresholds} onRefresh={triggerRefresh} />
      )}
    </div>
  );
}

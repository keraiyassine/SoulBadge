import React, { useState } from "react";
import { ethers } from "ethers";
import { useWeb3 } from "../../context/Web3Context.jsx";
import { formatContractError } from "./errorMessages.js";

export default function IssuerConsole({ events, onRefresh }) {
  const { writeContract, roles, account } = useWeb3();

  const [eventName, setEventName] = useState("");
  const [pointReward, setPointReward] = useState("50");

  const [studentAddress, setStudentAddress] = useState("");
  const [selectedEventId, setSelectedEventId] = useState("");

  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState({ type: "", text: "" });

  async function handleRegisterEvent(e) {
    e.preventDefault();
    setStatus({ type: "", text: "" });
    if (!writeContract) {
      setStatus({ type: "error", text: "Connect MetaMask first." });
      return;
    }

    setPending(true);
    try {
      const tx = await writeContract.registerEvent(
        eventName.trim(),
        BigInt(pointReward)
      );
      setStatus({ type: "info", text: `Registering event (${tx.hash.slice(0, 10)}...)` });
      await tx.wait();
      setStatus({
        type: "success",
        text: `Event "${eventName.trim()}" registered with ${pointReward} pts cap.`,
      });
      setEventName("");
      setPointReward("50");
      onRefresh?.();
    } catch (err) {
      setStatus({ type: "error", text: formatContractError(err, writeContract) });
    } finally {
      setPending(false);
    }
  }

  async function handleAwardPoints(e) {
    e.preventDefault();
    setStatus({ type: "", text: "" });
    if (!writeContract) {
      setStatus({ type: "error", text: "Connect MetaMask first." });
      return;
    }
    if (!ethers.isAddress(studentAddress.trim())) {
      setStatus({ type: "error", text: "Please enter a valid student wallet address." });
      return;
    }
    if (!selectedEventId) {
      setStatus({ type: "error", text: "Please select a registered event." });
      return;
    }

    setPending(true);
    try {
      const addr = studentAddress.trim();
      const tx = await writeContract.awardPoints(addr, BigInt(selectedEventId));
      setStatus({ type: "info", text: `Awarding points (${tx.hash.slice(0, 10)}...)` });
      await tx.wait();
      setStatus({
        type: "success",
        text: `Awarded points for Event #${selectedEventId} to ${addr}.`,
      });
      setStudentAddress("");
      onRefresh?.();
    } catch (err) {
      setStatus({ type: "error", text: formatContractError(err, writeContract) });
    } finally {
      setPending(false);
    }
  }

  async function handleToggleEvent(evt) {
    setStatus({ type: "", text: "" });
    if (!writeContract) {
      setStatus({ type: "error", text: "Connect MetaMask first." });
      return;
    }

    setPending(true);
    try {
      const tx = await writeContract.setEventActive(evt.eventId, !evt.active);
      await tx.wait();
      setStatus({
        type: "success",
        text: `Event #${evt.eventId} is now ${!evt.active ? "Active" : "Inactive"}.`,
      });
      onRefresh?.();
    } catch (err) {
      setStatus({ type: "error", text: formatContractError(err, writeContract) });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="ma-stack">
      {!roles.isIssuer && (
        <div className="ma-alert ma-alert-info">
          {account
            ? "Connected wallet does not hold ISSUER_ROLE. Event creation and point awards will revert on-chain."
            : "Connect an ISSUER_ROLE wallet to register events and award points."}
        </div>
      )}

      {status.text && (
        <div className={`ma-alert ma-alert-${status.type}`}>{status.text}</div>
      )}

      <div className="ma-grid">
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Register Campus Event</h3>
          <form className="ma-form" onSubmit={handleRegisterEvent}>
            <label className="ma-label">
              Event Title
              <input
                className="ma-input"
                type="text"
                placeholder="e.g., AI Club Solidity Workshop"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                disabled={pending}
                required
              />
            </label>
            <label className="ma-label">
              Fixed Point Reward Cap
              <input
                className="ma-input"
                type="number"
                min="1"
                value={pointReward}
                onChange={(e) => setPointReward(e.target.value)}
                disabled={pending}
                required
              />
            </label>
            <button type="submit" className="ma-btn" disabled={pending}>
              Register Event
            </button>
          </form>
        </section>

        <section className="card">
          <h3 style={{ marginTop: 0 }}>Award Single-Student Points</h3>
          <form className="ma-form" onSubmit={handleAwardPoints}>
            <label className="ma-label">
              Student Wallet Address
              <input
                className="ma-input"
                type="text"
                placeholder="0x..."
                value={studentAddress}
                onChange={(e) => setStudentAddress(e.target.value)}
                disabled={pending}
                required
              />
            </label>
            <label className="ma-label">
              Registered Event
              <select
                className="ma-select"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                disabled={pending}
                required
              >
                <option value="">-- Select an event --</option>
                {events.map((evt) => (
                  <option key={evt.eventId} value={evt.eventId}>
                    #{evt.eventId} — {evt.name} ({evt.pointReward} pts)
                    {evt.active ? "" : " [Inactive]"}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="ma-btn" disabled={pending}>
              Award Points
            </button>
          </form>
        </section>
      </div>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Registered Events ({events.length})</h3>
        {events.length === 0 ? (
          <p style={{ color: "#64748b", margin: 0 }}>No campus events registered yet.</p>
        ) : (
          <table className="ma-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Event Name</th>
                <th>Point Cap</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {events.map((evt) => (
                <tr key={evt.eventId}>
                  <td>#{evt.eventId}</td>
                  <td>{evt.name}</td>
                  <td>{evt.pointReward} SBP</td>
                  <td>
                    <span
                      className={`ma-status ${
                        evt.active ? "ma-status-active" : "ma-status-inactive"
                      }`}
                    >
                      {evt.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="ma-btn ma-btn-secondary"
                      disabled={pending}
                      onClick={() => handleToggleEvent(evt)}
                    >
                      {evt.active ? "Deactivate" : "Reactivate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

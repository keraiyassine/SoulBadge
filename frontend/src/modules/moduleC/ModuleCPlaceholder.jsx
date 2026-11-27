import React from "react";

export default function ModuleCPlaceholder({ mode = "timeline" }) {
  if (mode === "batch") {
    return (
      <section className="card">
        <div className="empty-feature">
          <h3>Batch CSV Issuance</h3>
          <p>
            Upload workshop attendee CSV files to validate wallet addresses, generate salted
            off-chain certificates, and award points or badges in a single batch transaction.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <div className="empty-feature">
        <h3>On-Chain Activity Log</h3>
        <p>
          A real-time, chronological audit trail of registered events, point awards, and badge
          issuances read directly from blockchain event logs will appear here.
        </p>
      </div>
    </section>
  );
}

import React from "react";

export default function ModuleBPlaceholder({ mode = "verifier" }) {
  if (mode === "gallery") {
    return (
      <section className="card">
        <div className="empty-feature">
          <h3>Earned Credentials &amp; QR Certificates</h3>
          <p>
            Verified event badges, downloadable off-chain JSON certificates, and shareable QR
            verification codes will appear here once credential issuance is enabled.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <div className="empty-feature">
        <h3>Public Credential Verifier</h3>
        <p>
          Verify any SoulBadge credential without connecting a wallet—scan a QR code, look up a
          badge ID, or upload a student&apos;s JSON certificate to confirm its cryptographic hash
          directly on-chain.
        </p>
      </div>
    </section>
  );
}

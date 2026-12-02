/**
 * Module B (Member 2) — Off-chain certificate hashing utility.
 *
 * Only `hashCertificate(...)` (a bytes32) goes on-chain. The JSON certificate
 * holding the student's personal data stays with the student.
 *
 * Why a salt: student IDs and names are guessable. Without a random 32-byte
 * salt, anyone could hash "S2024001|Alice|event 3" and confirm it against the
 * public ledger. The salt makes the hash impossible to brute-force.
 *
 * Canonical form: the fields are always serialized in the same fixed order with
 * normalized types, so the issuer, the student and the verifier always compute
 * the same hash for the same certificate.
 *
 * Shared by: Issuer single-badge form, Module C batch CSV uploader,
 * Public Verifier (JSON upload), and the Hardhat tests.
 */
import { ethers } from "ethers";

export const CERT_SCHEMA = "soulbadge-cert-v1";

/** Fixed field order: changing it changes every hash. */
const HASHED_FIELDS = ["schema", "studentId", "fullName", "eventId", "salt"];

export function generateSalt() {
  return ethers.hexlify(ethers.randomBytes(32));
}

/** Normalize metadata into the exact object that gets hashed. */
export function canonicalMetadata({ studentId, fullName, eventId, salt }) {
  if (studentId === undefined || String(studentId).trim() === "") {
    throw new Error("studentId is required");
  }
  if (!fullName || String(fullName).trim() === "") throw new Error("fullName is required");
  if (eventId === undefined || eventId === null || String(eventId) === "") {
    throw new Error("eventId is required");
  }
  if (!ethers.isHexString(salt, 32)) throw new Error("salt must be a 32-byte hex string");

  return {
    schema: CERT_SCHEMA,
    studentId: String(studentId).trim(),
    fullName: String(fullName).trim().replace(/\s+/g, " "),
    eventId: String(eventId),
    salt: salt.toLowerCase(),
  };
}

export function canonicalString(metadata) {
  const m = canonicalMetadata(metadata);
  return JSON.stringify(m, HASHED_FIELDS);
}

/** keccak256 of the canonical JSON string, the value stored on-chain. */
export function hashCertificate(metadata) {
  return ethers.keccak256(ethers.toUtf8Bytes(canonicalString(metadata)));
}

/**
 * Build a new certificate (fresh salt) and its hash, ready for issueBadge /
 * batchIssueBadges. `badgeId` is filled in after the transaction is mined.
 */
export function createCertificate({ studentId, fullName, eventId, eventName, recipient }) {
  const metadata = canonicalMetadata({ studentId, fullName, eventId, salt: generateSalt() });
  const metadataHash = hashCertificate(metadata);
  return {
    certificate: {
      ...metadata,
      // Context fields: shown to people, NOT part of the hash.
      eventName: eventName || "",
      recipient: recipient || "",
      badgeId: null,
      contract: "",
      chainId: null,
      metadataHash,
    },
    metadataHash,
  };
}

/** Recompute the hash from an uploaded certificate (ignores context fields). */
export function hashFromCertificate(cert) {
  return hashCertificate({
    studentId: cert.studentId,
    fullName: cert.fullName,
    eventId: cert.eventId,
    salt: cert.salt,
  });
}

/** Trigger a browser download of a certificate JSON file. */
export function downloadCertificate(cert) {
  const blob = new Blob([JSON.stringify(cert, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `soulbadge-certificate-${cert.badgeId ?? "pending"}-${cert.studentId}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Public link encoded in the QR code; the verifier tab reads ?verify=<badgeId>. */
export function verificationLink(badgeId) {
  const base = typeof window !== "undefined" ? window.location.origin + window.location.pathname : "";
  return `${base}?verify=${badgeId}`;
}

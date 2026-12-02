import { ethers } from "ethers";

export const CERT_SCHEMA = "soulbadge-cert-v1";
const HASHED_FIELDS = ["schema", "studentId", "fullName", "eventId", "salt"];

export const generateSalt = () => ethers.hexlify(ethers.randomBytes(32));

export function canonicalMetadata({ studentId, fullName, eventId, salt }) {
  if (!String(studentId ?? "").trim()) throw new Error("studentId is required");
  if (!String(fullName ?? "").trim()) throw new Error("fullName is required");
  if (eventId === undefined || eventId === null || String(eventId) === "") throw new Error("eventId is required");
  if (!ethers.isHexString(salt, 32)) throw new Error("salt must be a 32-byte hex string");
  return {
    schema: CERT_SCHEMA,
    studentId: String(studentId).trim(),
    fullName: String(fullName).trim().replace(/\s+/g, " "),
    eventId: String(eventId),
    salt: salt.toLowerCase(),
  };
}

export const hashCertificate = (metadata) =>
  ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(canonicalMetadata(metadata), HASHED_FIELDS)));

export const hashFromCertificate = ({ studentId, fullName, eventId, salt }) =>
  hashCertificate({ studentId, fullName, eventId, salt });

export function createCertificate({ studentId, fullName, eventId, eventName = "", recipient = "" }) {
  const metadata = canonicalMetadata({ studentId, fullName, eventId, salt: generateSalt() });
  const metadataHash = hashCertificate(metadata);
  return {
    metadataHash,
    certificate: { ...metadata, eventName, recipient, badgeId: null, contract: "", chainId: null, metadataHash },
  };
}

export function downloadFile(name, data, type = "application/json") {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export const certificateFileName = (c) => `soulbadge-${c.badgeId ?? "pending"}-${c.studentId}.json`;

export const downloadCertificate = (c) => downloadFile(certificateFileName(c), JSON.stringify(c, null, 2));

export const verificationLink = (badgeId) => `${window.location.origin}${window.location.pathname}?verify=${badgeId}`;

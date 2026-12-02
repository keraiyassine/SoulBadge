/**
 * Module C — CSV parsing and row validation for batch issuance.
 * Expected header: wallet,studentId,fullName (order free, case-insensitive).
 */
import { ethers } from "ethers";

export const TEMPLATE_CSV =
  "wallet,studentId,fullName\n0x90F79bf6EB2c4f870365E785982E1f101E93b906,222231234500,Amina Benali\n";

/** Minimal RFC-4180 parser: quoted fields, escaped quotes, CRLF. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

const ALIASES = {
  wallet: ["wallet", "address", "walletaddress", "account"],
  studentId: ["studentid", "id", "matricule", "student_id"],
  fullName: ["fullname", "name", "full_name", "studentname"],
};

/** Map raw CSV text to row objects with a list of problems per row. */
export function readAttendees(text) {
  const table = parseCsv(text.replace(/^﻿/, ""));
  if (table.length < 2) throw new Error("The CSV needs a header row and at least one student.");

  const header = table[0].map((h) => h.trim().toLowerCase().replace(/[\s-]/g, ""));
  const col = {};
  for (const [key, names] of Object.entries(ALIASES)) {
    col[key] = header.findIndex((h) => names.includes(h));
  }
  if (col.wallet < 0 || col.studentId < 0 || col.fullName < 0) {
    throw new Error("Header must contain the columns: wallet, studentId, fullName.");
  }

  const seen = new Map();
  return table.slice(1).map((cells, i) => {
    const raw = (k) => (cells[col[k]] ?? "").trim();
    const r = { line: i + 2, wallet: raw("wallet"), studentId: raw("studentId"), fullName: raw("fullName"), problems: [] };

    if (!ethers.isAddress(r.wallet)) r.problems.push("invalid wallet address");
    else if (r.wallet === ethers.ZeroAddress) r.problems.push("zero address");
    else r.wallet = ethers.getAddress(r.wallet);
    if (!r.studentId) r.problems.push("missing studentId");
    if (!r.fullName) r.problems.push("missing fullName");

    // Duplicate check last: only a row that is otherwise valid claims its wallet,
    // so a broken row never blocks a later correct row for the same student.
    if (!r.problems.length) {
      const key = r.wallet.toLowerCase();
      if (seen.has(key)) r.problems.push(`duplicate of line ${seen.get(key)}`);
      else seen.set(key, r.line);
    }
    return r;
  });
}

export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

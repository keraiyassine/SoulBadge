import { ethers } from "ethers";

export const TEMPLATE_CSV = "wallet,studentId,fullName\n0x90F79bf6EB2c4f870365E785982E1f101E93b906,222231234500,Amina Benali\n";

const COLUMNS = {
  wallet: ["wallet", "address", "account"],
  studentId: ["studentid", "id", "matricule"],
  fullName: ["fullname", "name"],
};

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') cell += text[++i];
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

export function readAttendees(text) {
  const [header, ...body] = parseCsv(text.replace(/^﻿/, ""));
  if (!body.length) throw new Error("The file needs a header row and at least one student.");

  const names = header.map((h) => h.trim().toLowerCase().replace(/[\s_-]/g, ""));
  const index = Object.fromEntries(Object.entries(COLUMNS).map(([k, aliases]) => [k, names.findIndex((n) => aliases.includes(n))]));
  if (Object.values(index).some((i) => i < 0)) throw new Error("Columns must be: wallet, studentId, fullName.");

  const seen = new Map();
  return body.map((cells, i) => {
    const get = (k) => (cells[index[k]] ?? "").trim();
    const row = { line: i + 2, wallet: get("wallet"), studentId: get("studentId"), fullName: get("fullName"), problems: [] };

    if (!ethers.isAddress(row.wallet) || /^0x0{40}$/i.test(row.wallet)) row.problems.push("invalid wallet");
    else row.wallet = ethers.getAddress(row.wallet);
    if (!row.studentId) row.problems.push("missing student ID");
    if (!row.fullName) row.problems.push("missing name");

    if (!row.problems.length) {
      const key = row.wallet.toLowerCase();
      if (seen.has(key)) row.problems.push(`same wallet as line ${seen.get(key)}`);
      else seen.set(key, row.line);
    }
    return row;
  });
}

export const chunk = (list, size) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

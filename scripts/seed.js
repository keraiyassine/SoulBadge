/**
 * Module C — demo seed data. Run after deploy:  npm run seed:local
 *
 *   Admin    : Hardhat account #0 (ENSIA administration)
 *   Issuer 1 : account #1 (AI Club)
 *   Issuer 2 : account #2 (Cybersecurity Club)
 *   Students : accounts #3, #4, #5 (same wallets as the first rows of demo/csv/*.csv)
 *   Events   : 2 workshops already used + 1 fresh hackathon left for the CSV demo
 *
 * Certificates issued here are written to demo/certificates/ so they can be
 * uploaded to the Public Verifier during the demo.
 */
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const hre = require("hardhat");

async function main() {
  const cert = await import(
    pathToFileURL(path.join(__dirname, "..", "frontend", "src", "modules", "moduleB", "certificate.js")).href
  );
  const config = require(path.join(__dirname, "..", "frontend", "src", "config", "contract.json"));
  if (!config.address) throw new Error("Deploy first: npm run deploy:local");

  const [admin, aiClub, cyberClub, amina, yacine, lina] = await hre.ethers.getSigners();
  const c = await hre.ethers.getContractAt("RewardSystem", config.address, admin);
  const send = async (p) => (await p).wait();

  console.log("Granting ISSUER_ROLE to the two clubs...");
  await send(c.addIssuer(aiClub.address));
  await send(c.addIssuer(cyberClub.address));

  console.log("Registering events...");
  await send(c.connect(aiClub).registerEvent("AI Club Solidity Workshop", 60)); // #1
  await send(c.connect(cyberClub).registerEvent("CyberSec CTF Night", 80)); // #2
  await send(c.connect(aiClub).registerEvent("ENSIA Hackathon 2026 Finals", 120)); // #3, left for the CSV demo

  console.log("Awarding points...");
  await send(c.connect(aiClub).batchAwardPoints([amina.address, yacine.address, lina.address], 1));
  await send(c.connect(cyberClub).awardPoints(amina.address, 2)); // Amina: 140 pts -> Bronze

  console.log("Issuing certificate badges...");
  const outDir = path.join(__dirname, "..", "demo", "certificates");
  fs.mkdirSync(outDir, { recursive: true });
  const people = [
    [amina, "222231234500", "Amina Benali"],
    [yacine, "222231234501", "Yacine Haddad"],
  ];
  for (const [signer, studentId, fullName] of people) {
    const { certificate, metadataHash } = cert.createCertificate({
      studentId, fullName, eventId: 1, eventName: "AI Club Solidity Workshop", recipient: signer.address,
    });
    const receipt = await send(c.connect(aiClub).issueBadge(signer.address, 1, metadataHash));
    const log = receipt.logs.map((l) => { try { return c.interface.parseLog(l); } catch { return null; } })
      .find((p) => p?.name === "BadgeIssued");
    const full = { ...certificate, badgeId: Number(log.args.badgeId), contract: config.address, chainId: config.chainId };
    const file = path.join(outDir, `badge-${full.badgeId}-${studentId}.json`);
    fs.writeFileSync(file, JSON.stringify(full, null, 2));
    console.log(`  badge #${full.badgeId} -> ${path.relative(process.cwd(), file)}`);
  }

  // A tampered copy to show the verifier rejecting it.
  const first = fs.readdirSync(outDir).find((f) => f.startsWith("badge-") && f.endsWith(".json"));
  if (first) {
    const t = JSON.parse(fs.readFileSync(path.join(outDir, first)));
    t.fullName = t.fullName + " (edited)";
    fs.writeFileSync(path.join(outDir, `TAMPERED-${first}`), JSON.stringify(t, null, 2));
  }

  console.log("\nDemo ready. Accounts (import their keys from the `npm run node` output into MetaMask):");
  console.log("  Admin            #0", admin.address);
  console.log("  AI Club issuer   #1", aiClub.address);
  console.log("  Cyber Club issuer#2", cyberClub.address);
  console.log("  Amina (Bronze)   #3", amina.address);
  console.log("  Yacine           #4", yacine.address);
  console.log("  Lina             #5", lina.address);
  console.log("CSV demo: upload demo/csv/hackathon_finalists.csv for event #3 as the AI Club issuer.");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

/**
 * Module C — demo seed data (Multi-Club 3-tier RBAC). Run after deploy:  npm run seed:local
 *
 *   Super Admin      : Hardhat account #0 (ENSIA administration)
 *   AI Club Admin    : account #1 (manages AI Club issuers & revocations)
 *   Cyber Club Admin : account #2 (manages Cyber Club issuers & revocations)
 *   AI Club Issuer   : account #13 (creates AI Club events, awards points & badges)
 *   Cyber Club Issuer: account #14 (creates Cyber Club events, awards points & badges)
 *   Students         : accounts #3, #4, #5 (same wallets as first rows of demo/csv/*.csv)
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

  const signers = await hre.ethers.getSigners();
  const [admin, aiClubAdmin, cyberClubAdmin, amina, yacine, lina] = signers;
  const aiIssuer = signers[13];
  const cyberIssuer = signers[14];

  const c = await hre.ethers.getContractAt("RewardSystem", config.address, admin);
  const send = async (p) => (await p).wait();

  console.log("Registering campus clubs and Club Admins...");
  await send(c.registerClub("AI Club", aiClubAdmin.address)); // clubId #1
  await send(c.registerClub("Cybersecurity Club", cyberClubAdmin.address)); // clubId #2

  console.log("Each Club Admin adding their own Club Issuer...");
  await send(c.connect(aiClubAdmin).addIssuer(aiIssuer.address));
  await send(c.connect(cyberClubAdmin).addIssuer(cyberIssuer.address));

  console.log("Registering club-scoped events...");
  await send(c.connect(aiIssuer).registerEvent("AI Club Solidity Workshop", 60)); // #1 (AI Club)
  await send(c.connect(cyberIssuer).registerEvent("CyberSec CTF Night", 80)); // #2 (Cyber Club)
  await send(c.connect(aiIssuer).registerEvent("ENSIA Hackathon 2026 Finals", 120)); // #3 (AI Club, for CSV demo)

  console.log("Awarding points...");
  await send(c.connect(aiIssuer).batchAwardPoints([amina.address, yacine.address, lina.address], 1));
  await send(c.connect(cyberIssuer).awardPoints(amina.address, 2)); // Amina: 140 pts -> Bronze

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
    const receipt = await send(c.connect(aiIssuer).issueBadge(signer.address, 1, metadataHash));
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

  console.log("\nDemo ready. Accounts (import their keys from `npm run node` into MetaMask):");
  console.log("  Super Admin       #0 ", admin.address);
  console.log("  AI Club Admin     #1 ", aiClubAdmin.address);
  console.log("  Cyber Club Admin  #2 ", cyberClubAdmin.address);
  console.log("  AI Club Issuer    #13", aiIssuer.address);
  console.log("  Cyber Club Issuer #14", cyberIssuer.address);
  console.log("  Amina (Bronze)    #3 ", amina.address);
  console.log("  Yacine            #4 ", yacine.address);
  console.log("  Lina              #5 ", lina.address);
  console.log("CSV demo: upload demo/csv/hackathon_finalists.csv for event #3 as the AI Club Issuer (#13).");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

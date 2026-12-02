const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const path = require("path");
const { pathToFileURL } = require("url");

// The same hashing helper the React frontend uses (ES module).
let cert;
before(async function () {
  const file = path.join(__dirname, "..", "frontend", "src", "modules", "moduleB", "certificate.js");
  cert = await import(pathToFileURL(file).href);
});

const BadgeKind = { EVENT: 0n, TIER: 1n };
const Tier = { NONE: 0n, BRONZE: 1n, SILVER: 2n, GOLD: 3n };

async function deployFixture() {
  const [admin, issuer, outsider, alice, bob] = await ethers.getSigners();
  const RewardSystem = await ethers.getContractFactory("RewardSystem");
  const contract = await RewardSystem.deploy();
  await contract.waitForDeployment();

  await contract.addIssuer(issuer.address);
  await contract.connect(issuer).registerEvent("AI Club Workshop", 50); // eventId 1
  await contract.connect(issuer).registerEvent("Hackathon 2026", 200); // eventId 2
  return { contract, admin, issuer, outsider, alice, bob };
}

function newCert(eventId, studentId = "S2026001", fullName = "Alice Benali") {
  return cert.createCertificate({ studentId, fullName, eventId });
}

describe("Module B — Hashed Badges & Verification (Member 2)", function () {
  describe("Off-chain certificate hashing", function () {
    it("produces a deterministic bytes32 hash for the same metadata", function () {
      const salt = cert.generateSalt();
      const m = { studentId: "S1", fullName: "Alice", eventId: 1, salt };
      expect(cert.hashCertificate(m)).to.match(/^0x[0-9a-f]{64}$/);
      expect(cert.hashCertificate(m)).to.equal(cert.hashCertificate({ ...m, eventId: "1" }));
    });

    it("normalizes whitespace but changes the hash when any field or the salt changes", function () {
      const salt = cert.generateSalt();
      const base = { studentId: "S1", fullName: "Alice Benali", eventId: 1, salt };
      const h = cert.hashCertificate(base);
      expect(cert.hashCertificate({ ...base, fullName: "  Alice   Benali " })).to.equal(h);
      expect(cert.hashCertificate({ ...base, fullName: "Alice Benalii" })).to.not.equal(h);
      expect(cert.hashCertificate({ ...base, studentId: "S2" })).to.not.equal(h);
      expect(cert.hashCertificate({ ...base, eventId: 2 })).to.not.equal(h);
      expect(cert.hashCertificate({ ...base, salt: cert.generateSalt() })).to.not.equal(h);
    });

    it("gives two certificates with identical data different hashes (fresh salt)", function () {
      expect(newCert(1).metadataHash).to.not.equal(newCert(1).metadataHash);
    });

    it("rejects missing fields and malformed salts", function () {
      const salt = cert.generateSalt();
      expect(() => cert.hashCertificate({ studentId: "", fullName: "A", eventId: 1, salt })).to.throw();
      expect(() => cert.hashCertificate({ studentId: "S", fullName: "", eventId: 1, salt })).to.throw();
      expect(() => cert.hashCertificate({ studentId: "S", fullName: "A", eventId: 1, salt: "0x12" })).to.throw();
    });
  });

  describe("Issuer-only badge minting", function () {
    it("starts with zero badges", async function () {
      const { contract } = await loadFixture(deployFixture);
      expect(await contract.badgeCount()).to.equal(0n);
    });

    it("lets an issuer mint an EVENT badge and emits BadgeIssued", async function () {
      const { contract, issuer, alice } = await loadFixture(deployFixture);
      const { metadataHash } = newCert(1);

      await expect(contract.connect(issuer).issueBadge(alice.address, 1, metadataHash))
        .to.emit(contract, "BadgeIssued")
        .withArgs(1n, alice.address, issuer.address, 1n, metadataHash, BadgeKind.EVENT, Tier.NONE, (t) => t > 0n);

      const b = await contract.getBadge(1);
      expect(b.badgeId).to.equal(1n);
      expect(b.recipient).to.equal(alice.address);
      expect(b.issuer).to.equal(issuer.address);
      expect(b.eventId).to.equal(1n);
      expect(b.metadataHash).to.equal(metadataHash);
      expect(b.kind).to.equal(BadgeKind.EVENT);
      expect(b.tier).to.equal(Tier.NONE);
      expect(await contract.badgeCount()).to.equal(1n);
      expect(await contract.hasEventBadge(1, alice.address)).to.equal(true);
    });

    it("reverts for non-issuers, including the admin and removed issuers", async function () {
      const { contract, admin, issuer, outsider, alice } = await loadFixture(deployFixture);
      const { metadataHash } = newCert(1);

      await expect(contract.connect(outsider).issueBadge(alice.address, 1, metadataHash))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(outsider.address);
      await expect(contract.connect(admin).issueBadge(alice.address, 1, metadataHash))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer");

      await contract.removeIssuer(issuer.address);
      await expect(contract.connect(issuer).issueBadge(alice.address, 1, metadataHash))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer");
    });

    it("validates recipient, hash and event", async function () {
      const { contract, issuer, alice } = await loadFixture(deployFixture);
      const { metadataHash } = newCert(1);

      await expect(contract.connect(issuer).issueBadge(ethers.ZeroAddress, 1, metadataHash))
        .to.be.revertedWithCustomError(contract, "ZeroAddress");
      await expect(contract.connect(issuer).issueBadge(alice.address, 1, ethers.ZeroHash))
        .to.be.revertedWithCustomError(contract, "InvalidMetadataHash");
      await expect(contract.connect(issuer).issueBadge(alice.address, 99, metadataHash))
        .to.be.revertedWithCustomError(contract, "EventNotFound")
        .withArgs(99n);

      await contract.connect(issuer).setEventActive(1, false);
      await expect(contract.connect(issuer).issueBadge(alice.address, 1, metadataHash))
        .to.be.revertedWithCustomError(contract, "EventInactive")
        .withArgs(1n);
    });

    it("blocks a second certificate for the same student and event", async function () {
      const { contract, issuer, alice } = await loadFixture(deployFixture);
      await contract.connect(issuer).issueBadge(alice.address, 1, newCert(1).metadataHash);

      const second = newCert(1).metadataHash;
      await expect(contract.connect(issuer).issueBadge(alice.address, 1, second))
        .to.be.revertedWithCustomError(contract, "DuplicateBadge")
        .withArgs(alice.address, 1n, second);
    });

    it("blocks reusing one metadata hash for another badge", async function () {
      const { contract, issuer, alice, bob } = await loadFixture(deployFixture);
      const { metadataHash } = newCert(1);
      await contract.connect(issuer).issueBadge(alice.address, 1, metadataHash);

      await expect(contract.connect(issuer).issueBadge(bob.address, 2, metadataHash))
        .to.be.revertedWithCustomError(contract, "DuplicateBadge");
    });

    it("has no way to transfer a badge (soulbound by design)", async function () {
      const { contract } = await loadFixture(deployFixture);
      const names = contract.interface.fragments.filter((f) => f.type === "function").map((f) => f.name);
      expect(names).to.not.include("transferBadge");
      expect(names).to.not.include("safeTransferFrom");
    });
  });

  describe("Badge queries", function () {
    it("returns each student's badges in issue order and nothing for others", async function () {
      const { contract, issuer, outsider, alice, bob } = await loadFixture(deployFixture);
      await contract.connect(issuer).issueBadge(alice.address, 1, newCert(1).metadataHash);
      await contract.connect(issuer).issueBadge(bob.address, 1, newCert(1, "S2", "Bob").metadataHash);
      await contract.connect(issuer).issueBadge(alice.address, 2, newCert(2).metadataHash);

      const aliceBadges = await contract.getStudentBadges(alice.address);
      expect(aliceBadges.map((b) => b.badgeId)).to.deep.equal([1n, 3n]);
      expect(aliceBadges.map((b) => b.eventId)).to.deep.equal([1n, 2n]);

      const bobBadges = await contract.getStudentBadges(bob.address);
      expect(bobBadges.map((b) => b.badgeId)).to.deep.equal([2n]);

      expect(await contract.getStudentBadges(outsider.address)).to.have.length(0);
      expect(await contract.badgeCount()).to.equal(3n);
    });

    it("reverts getBadge for unknown IDs, including 0", async function () {
      const { contract } = await loadFixture(deployFixture);
      await expect(contract.getBadge(0)).to.be.revertedWithCustomError(contract, "BadgeNotFound").withArgs(0n);
      await expect(contract.getBadge(7)).to.be.revertedWithCustomError(contract, "BadgeNotFound").withArgs(7n);
    });

    it("can be read by anyone without a role", async function () {
      const { contract, issuer, outsider, alice } = await loadFixture(deployFixture);
      await contract.connect(issuer).issueBadge(alice.address, 1, newCert(1).metadataHash);
      const asOutsider = contract.connect(outsider);
      expect((await asOutsider.getBadge(1)).recipient).to.equal(alice.address);
      expect(await asOutsider.getStudentBadges(alice.address)).to.have.length(1);
    });
  });

  describe("verifyBadgeHash", function () {
    async function issued() {
      const ctx = await loadFixture(deployFixture);
      const { certificate, metadataHash } = newCert(1);
      await ctx.contract.connect(ctx.issuer).issueBadge(ctx.alice.address, 1, metadataHash);
      return { ...ctx, certificate };
    }

    it("returns true for the genuine salted certificate", async function () {
      const { contract, certificate } = await issued();
      // Round-trip through JSON, as when a student uploads the downloaded file.
      const uploaded = JSON.parse(JSON.stringify(certificate));
      expect(await contract.verifyBadgeHash(1, cert.hashFromCertificate(uploaded))).to.equal(true);
    });

    it("ignores the display-only fields that are not hashed", async function () {
      const { contract, certificate } = await issued();
      const edited = { ...certificate, eventName: "renamed", recipient: "0xabc", badgeId: 1 };
      expect(await contract.verifyBadgeHash(1, cert.hashFromCertificate(edited))).to.equal(true);
    });

    it("returns false for tampered metadata", async function () {
      const { contract, certificate } = await issued();
      for (const change of [
        { fullName: "Mallory Benali" },
        { studentId: "S9999999" },
        { eventId: "2" },
      ]) {
        const tampered = { ...certificate, ...change };
        expect(await contract.verifyBadgeHash(1, cert.hashFromCertificate(tampered))).to.equal(false);
      }
    });

    it("returns false for an altered salt", async function () {
      const { contract, certificate } = await issued();
      const flipped = certificate.salt.slice(0, -1) + (certificate.salt.endsWith("0") ? "1" : "0");
      expect(await contract.verifyBadgeHash(1, cert.hashFromCertificate({ ...certificate, salt: flipped }))).to.equal(false);
    });

    it("returns false for the right hash under the wrong badge ID, or unknown IDs", async function () {
      const { contract, issuer, bob, certificate } = await issued();
      await contract.connect(issuer).issueBadge(bob.address, 1, newCert(1, "S2", "Bob").metadataHash);
      const h = cert.hashFromCertificate(certificate);
      expect(await contract.verifyBadgeHash(2, h)).to.equal(false);
      expect(await contract.verifyBadgeHash(0, h)).to.equal(false);
      expect(await contract.verifyBadgeHash(42, h)).to.equal(false);
    });

    it("stores no personal data on-chain", async function () {
      const { contract, certificate } = await issued();
      const b = await contract.getBadge(1);
      const onChain = JSON.stringify(b.toObject(), (_, v) => (typeof v === "bigint" ? v.toString() : v));
      expect(onChain).to.not.include(certificate.fullName);
      expect(onChain).to.not.include(certificate.studentId);
    });
  });

  describe("Auto-tier badges from Module A", function () {
    it("records Bronze/Silver/Gold as TIER badges with eventId 0 alongside event badges", async function () {
      const { contract, issuer, alice } = await loadFixture(deployFixture);
      await contract.connect(issuer).registerEvent("National Contest", 400); // eventId 3

      await contract.connect(issuer).awardPoints(alice.address, 2); // 200 -> Bronze
      await contract.connect(issuer).issueBadge(alice.address, 2, newCert(2).metadataHash);
      await contract.connect(issuer).awardPoints(alice.address, 3); // 600 -> Silver + Gold

      const badges = await contract.getStudentBadges(alice.address);
      expect(badges.map((b) => [b.kind, b.tier, b.eventId])).to.deep.equal([
        [BadgeKind.TIER, Tier.BRONZE, 0n],
        [BadgeKind.EVENT, Tier.NONE, 2n],
        [BadgeKind.TIER, Tier.SILVER, 0n],
        [BadgeKind.TIER, Tier.GOLD, 0n],
      ]);

      const goldHash = ethers.solidityPackedKeccak256(
        ["string", "address", "uint8"],
        ["SOULBADGE_TIER", alice.address, 3]
      );
      expect(await contract.verifyBadgeHash(badges[3].badgeId, goldHash)).to.equal(true);
    });
  });
});

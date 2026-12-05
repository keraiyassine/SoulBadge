const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const path = require("path");
const { pathToFileURL } = require("url");

let cert;
before(async function () {
  const file = path.join(__dirname, "..", "frontend", "src", "modules", "moduleB", "certificate.js");
  cert = await import(pathToFileURL(file).href);
});

async function deployFixture() {
  const signers = await ethers.getSigners();
  const [admin, clubAdmin1, clubAdmin2, issuer, issuer2, outsider] = signers;
  const students = signers.slice(6, 11); // 5 real accounts
  const RewardSystem = await ethers.getContractFactory("RewardSystem");
  const contract = await RewardSystem.deploy();
  await contract.waitForDeployment();

  await contract.registerClub("AI Club", clubAdmin1.address); // clubId 1
  await contract.registerClub("Cyber Club", clubAdmin2.address); // clubId 2
  await contract.connect(clubAdmin1).addIssuer(issuer.address);
  await contract.connect(clubAdmin2).addIssuer(issuer2.address);
  await contract.connect(issuer).registerEvent("Solidity Workshop", 50); // eventId 1 (club 1)
  await contract.connect(issuer).registerEvent("Hackathon", 120); // eventId 2 (club 1)
  return { contract, admin, clubAdmin1, clubAdmin2, issuer, issuer2, outsider, students };
}

/** n distinct random wallet addresses (no keys needed: they only receive). */
function randomAddresses(n) {
  return Array.from({ length: n }, () => ethers.Wallet.createRandom().address);
}

function hashesFor(addrs, eventId) {
  return addrs.map((_, i) =>
    cert.createCertificate({ studentId: `S${i}`, fullName: `Student ${i}`, eventId }).metadataHash
  );
}

describe("Module C — Batch CSV Issuance (Member 3)", function () {
  it("exposes MAX_BATCH_SIZE = 50", async function () {
    const { contract } = await loadFixture(deployFixture);
    expect(await contract.MAX_BATCH_SIZE()).to.equal(50n);
  });

  describe("batchAwardPoints", function () {
    it("awards every student once and emits per-student and batch events", async function () {
      const { contract, issuer, students } = await loadFixture(deployFixture);
      const addrs = students.map((s) => s.address);

      const tx = contract.connect(issuer).batchAwardPoints(addrs, 1);
      await expect(tx)
        .to.emit(contract, "BatchPointsAwarded")
        .withArgs(1n, issuer.address, 5n, (t) => t > 0n);
      await expect(tx).to.emit(contract, "PointsAwarded");

      for (const a of addrs) {
        expect(await contract.balanceOf(a)).to.equal(50n);
        expect(await contract.hasClaimed(1, a)).to.equal(true);
      }
    });

    it("triggers Module A auto-tier badges inside a batch", async function () {
      const { contract, issuer, students } = await loadFixture(deployFixture);
      await contract.connect(issuer).registerEvent("Big Contest", 100); // eventId 3
      const addrs = students.slice(0, 2).map((s) => s.address);
      await contract.connect(issuer).batchAwardPoints(addrs, 3);
      for (const a of addrs) expect(await contract.getStudentHighestTier(a)).to.equal(1n); // Bronze
    });

    it("rejects non-issuers and wrong-club issuers", async function () {
      const { contract, admin, clubAdmin1, issuer2, outsider, students } = await loadFixture(deployFixture);
      const addrs = students.map((s) => s.address);
      await expect(contract.connect(outsider).batchAwardPoints(addrs, 1))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(outsider.address);
      await expect(contract.connect(admin).batchAwardPoints(addrs, 1))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer");
      await expect(contract.connect(clubAdmin1).batchAwardPoints(addrs, 1))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer");
      await expect(contract.connect(issuer2).batchAwardPoints(addrs, 1))
        .to.be.revertedWithCustomError(contract, "WrongClub")
        .withArgs(issuer2.address, 1n, 2n);
    });

    it("rejects empty and oversized batches, and accepts exactly 50", async function () {
      const { contract, issuer } = await loadFixture(deployFixture);
      await expect(contract.connect(issuer).batchAwardPoints([], 1))
        .to.be.revertedWithCustomError(contract, "EmptyBatch");
      await expect(contract.connect(issuer).batchAwardPoints(randomAddresses(51), 1))
        .to.be.revertedWithCustomError(contract, "BatchTooLarge")
        .withArgs(51n, 50n);
      await expect(contract.connect(issuer).batchAwardPoints(randomAddresses(50), 1)).to.not.be.reverted;
    });

    it("rejects duplicate rows and zero addresses in the same batch", async function () {
      const { contract, issuer, students } = await loadFixture(deployFixture);
      const [a, b] = students.map((s) => s.address);
      await expect(contract.connect(issuer).batchAwardPoints([a, b, a], 1))
        .to.be.revertedWithCustomError(contract, "DuplicateStudentInBatch")
        .withArgs(a);
      await expect(contract.connect(issuer).batchAwardPoints([a, ethers.ZeroAddress], 1))
        .to.be.revertedWithCustomError(contract, "ZeroAddress");
    });

    it("is all-or-nothing when one student already claimed", async function () {
      const { contract, issuer, students } = await loadFixture(deployFixture);
      const addrs = students.map((s) => s.address);
      await contract.connect(issuer).awardPoints(addrs[2], 1);

      await expect(contract.connect(issuer).batchAwardPoints(addrs, 1))
        .to.be.revertedWithCustomError(contract, "AlreadyClaimed")
        .withArgs(addrs[2], 1n);
      // nobody else got points from the failed batch
      expect(await contract.balanceOf(addrs[0])).to.equal(0n);
      expect(await contract.hasClaimed(1, addrs[4])).to.equal(false);
    });

    it("rejects unknown and inactive events", async function () {
      const { contract, issuer, students } = await loadFixture(deployFixture);
      const addrs = students.map((s) => s.address);
      await expect(contract.connect(issuer).batchAwardPoints(addrs, 9))
        .to.be.revertedWithCustomError(contract, "EventNotFound");
      await contract.connect(issuer).setEventActive(1, false);
      await expect(contract.connect(issuer).batchAwardPoints(addrs, 1))
        .to.be.revertedWithCustomError(contract, "EventInactive");
    });
  });

  describe("batchIssueBadges", function () {
    it("issues one hashed badge per student in order and emits BatchBadgesIssued", async function () {
      const { contract, issuer, students } = await loadFixture(deployFixture);
      const addrs = students.map((s) => s.address);
      const hashes = hashesFor(addrs, 1);

      const ids = await contract.connect(issuer).batchIssueBadges.staticCall(addrs, 1, hashes);
      expect(ids).to.deep.equal([1n, 2n, 3n, 4n, 5n]);

      await expect(contract.connect(issuer).batchIssueBadges(addrs, 1, hashes))
        .to.emit(contract, "BatchBadgesIssued")
        .withArgs(1n, issuer.address, 5n, (t) => t > 0n);

      for (let i = 0; i < addrs.length; i++) {
        const b = await contract.getBadge(i + 1);
        expect(b.recipient).to.equal(addrs[i]);
        expect(b.metadataHash).to.equal(hashes[i]);
        expect(await contract.verifyBadgeHash(i + 1, hashes[i])).to.equal(true);
      }
      expect(await contract.badgeCount()).to.equal(5n);
    });

    it("rejects mismatched array lengths", async function () {
      const { contract, issuer, students } = await loadFixture(deployFixture);
      const addrs = students.map((s) => s.address);
      await expect(contract.connect(issuer).batchIssueBadges(addrs, 1, hashesFor(addrs, 1).slice(0, 3)))
        .to.be.revertedWithCustomError(contract, "ArrayLengthMismatch")
        .withArgs(5n, 3n);
    });

    it("rejects empty, oversized, duplicate, wrong-club and unauthorized batches", async function () {
      const { contract, issuer, issuer2, outsider, students } = await loadFixture(deployFixture);
      await expect(contract.connect(issuer).batchIssueBadges([], 1, []))
        .to.be.revertedWithCustomError(contract, "EmptyBatch");

      const many = randomAddresses(51);
      await expect(contract.connect(issuer).batchIssueBadges(many, 1, hashesFor(many, 1)))
        .to.be.revertedWithCustomError(contract, "BatchTooLarge");

      const [a, b] = students.map((s) => s.address);
      await expect(contract.connect(issuer).batchIssueBadges([a, b, a], 1, hashesFor([a, b, a], 1)))
        .to.be.revertedWithCustomError(contract, "DuplicateStudentInBatch")
        .withArgs(a);

      await expect(contract.connect(outsider).batchIssueBadges([a], 1, hashesFor([a], 1)))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer");

      await expect(contract.connect(issuer2).batchIssueBadges([a], 1, hashesFor([a], 1)))
        .to.be.revertedWithCustomError(contract, "WrongClub")
        .withArgs(issuer2.address, 1n, 2n);
    });

    it("rejects a zero hash, a reused hash, and students who already hold the event badge", async function () {
      const { contract, issuer, students } = await loadFixture(deployFixture);
      const [a, b, c] = students.map((s) => s.address);

      await expect(contract.connect(issuer).batchIssueBadges([a, b], 1, [hashesFor([a], 1)[0], ethers.ZeroHash]))
        .to.be.revertedWithCustomError(contract, "InvalidMetadataHash");

      const same = hashesFor([a], 1)[0];
      await expect(contract.connect(issuer).batchIssueBadges([a, b], 1, [same, same]))
        .to.be.revertedWithCustomError(contract, "DuplicateBadge");

      await contract.connect(issuer).issueBadge(c, 1, hashesFor([c], 1)[0]);
      await expect(contract.connect(issuer).batchIssueBadges([a, c], 1, hashesFor([a, c], 1)))
        .to.be.revertedWithCustomError(contract, "DuplicateBadge");
      expect(await contract.badgeCount()).to.equal(1n); // failed batch minted nothing
    });
  });

  describe("Gas benchmarks", function () {
    it("batching is cheaper per student than one transaction each", async function () {
      const { contract, issuer } = await loadFixture(deployFixture);
      const rows = [];

      for (const n of [1, 10, 25, 50]) {
        await contract.connect(issuer).registerEvent(`Gas run ${n}`, 10);
        const eventId = await contract.eventCount();
        const addrs = randomAddresses(n);

        const pts = await (await contract.connect(issuer).batchAwardPoints(addrs, eventId)).wait();
        const bdg = await (await contract.connect(issuer).batchIssueBadges(addrs, eventId, hashesFor(addrs, eventId))).wait();
        rows.push({
          students: n,
          pointsGas: Number(pts.gasUsed),
          pointsPerStudent: Math.round(Number(pts.gasUsed) / n),
          badgesGas: Number(bdg.gasUsed),
          badgesPerStudent: Math.round(Number(bdg.gasUsed) / n),
        });
      }
      console.table(rows);

      const one = rows[0];
      const fifty = rows[rows.length - 1];
      expect(fifty.pointsPerStudent).to.be.lessThan(one.pointsPerStudent);
      expect(fifty.badgesPerStudent).to.be.lessThan(one.badgesPerStudent);
      // A full batch must fit comfortably in a 30M block.
      expect(fifty.pointsGas + fifty.badgesGas).to.be.lessThan(30_000_000);
    });
  });
});

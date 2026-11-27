const { expect } = require("chai");
const { ethers } = require("hardhat");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("Module A — RBAC, Events & Soulbound Points (Member 1)", function () {
  const TIER = {
    NONE: 0n,
    BRONZE: 1n,
    SILVER: 2n,
    GOLD: 3n,
  };

  async function deployFixture() {
    const [admin, issuer, issuer2, student1, student2, stranger] =
      await ethers.getSigners();
    const RewardSystem = await ethers.getContractFactory("RewardSystem");
    const contract = await RewardSystem.deploy();
    await contract.waitForDeployment();

    return { contract, admin, issuer, issuer2, student1, student2, stranger };
  }

  describe("Deployment & Defaults", function () {
    it("sets deployer as ADMIN_ROLE with default token metadata and tier thresholds", async function () {
      const { contract, admin, student1 } = await deployFixture();

      expect(await contract.isAdmin(admin.address)).to.equal(true);
      expect(await contract.isIssuer(admin.address)).to.equal(false);
      expect(await contract.isAdmin(student1.address)).to.equal(false);

      expect(await contract.name()).to.equal("SoulBadge Points");
      expect(await contract.symbol()).to.equal("SBP");
      expect(await contract.decimals()).to.equal(0n);

      const thresholds = await contract.getTierThresholds();
      expect(thresholds.bronze).to.equal(100n);
      expect(thresholds.silver).to.equal(300n);
      expect(thresholds.gold).to.equal(600n);
    });
  });

  describe("On-Chain RBAC", function () {
    it("allows ADMIN_ROLE to add and remove issuers", async function () {
      const { contract, admin, issuer } = await deployFixture();

      await expect(contract.connect(admin).addIssuer(issuer.address))
        .to.emit(contract, "IssuerAdded")
        .withArgs(issuer.address, admin.address);
      expect(await contract.isIssuer(issuer.address)).to.equal(true);

      await expect(contract.connect(admin).removeIssuer(issuer.address))
        .to.emit(contract, "IssuerRemoved")
        .withArgs(issuer.address, admin.address);
      expect(await contract.isIssuer(issuer.address)).to.equal(false);
    });

    it("reverts zero-address issuer management", async function () {
      const { contract, admin } = await deployFixture();

      await expect(
        contract.connect(admin).addIssuer(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(contract, "ZeroAddress");

      await expect(
        contract.connect(admin).removeIssuer(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(contract, "ZeroAddress");
    });

    it("blocks non-admins from admin-only functions", async function () {
      const { contract, admin, issuer, student1, stranger } = await deployFixture();
      await contract.connect(admin).addIssuer(issuer.address);

      await expect(
        contract.connect(issuer).addIssuer(stranger.address)
      )
        .to.be.revertedWithCustomError(contract, "UnauthorizedAdmin")
        .withArgs(issuer.address);

      await expect(
        contract.connect(student1).removeIssuer(issuer.address)
      )
        .to.be.revertedWithCustomError(contract, "UnauthorizedAdmin")
        .withArgs(student1.address);

      await expect(
        contract.connect(issuer).setTierThresholds(50, 150, 300)
      )
        .to.be.revertedWithCustomError(contract, "UnauthorizedAdmin")
        .withArgs(issuer.address);
    });

    it("blocks non-issuers (including plain admin and revoked issuers) from issuer functions", async function () {
      const { contract, admin, issuer, student1 } = await deployFixture();

      await expect(
        contract.connect(admin).registerEvent("AI Workshop", 50)
      )
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(admin.address);

      await expect(
        contract.connect(student1).registerEvent("Fake Event", 1000)
      )
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(student1.address);

      await contract.connect(admin).addIssuer(issuer.address);
      await contract.connect(issuer).registerEvent("AI Workshop", 50);

      await contract.connect(admin).removeIssuer(issuer.address);

      await expect(
        contract.connect(issuer).awardPoints(student1.address, 1)
      )
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(issuer.address);
    });

    it("validates tier threshold ordering when updated by admin", async function () {
      const { contract, admin } = await deployFixture();

      await expect(contract.connect(admin).setTierThresholds(0, 200, 400))
        .to.be.revertedWithCustomError(contract, "InvalidTierThresholds")
        .withArgs(0, 200, 400);

      await expect(contract.connect(admin).setTierThresholds(200, 200, 400))
        .to.be.revertedWithCustomError(contract, "InvalidTierThresholds")
        .withArgs(200, 200, 400);

      await expect(contract.connect(admin).setTierThresholds(100, 500, 400))
        .to.be.revertedWithCustomError(contract, "InvalidTierThresholds")
        .withArgs(100, 500, 400);

      await expect(contract.connect(admin).setTierThresholds(50, 150, 350))
        .to.emit(contract, "TierThresholdsUpdated")
        .withArgs(50, 150, 350, admin.address);

      const t = await contract.getTierThresholds();
      expect(t.bronze).to.equal(50n);
      expect(t.silver).to.equal(150n);
      expect(t.gold).to.equal(350n);
    });
  });

  describe("Soulbound Non-Transferable Points", function () {
    it("reverts transfer, approve, and transferFrom for students holding points", async function () {
      const { contract, admin, issuer, student1, student2 } = await deployFixture();
      await contract.connect(admin).addIssuer(issuer.address);
      await contract.connect(issuer).registerEvent("Solidity 101", 80);
      await contract.connect(issuer).awardPoints(student1.address, 1);

      expect(await contract.balanceOf(student1.address)).to.equal(80n);

      await expect(
        contract.connect(student1).transfer(student2.address, 10)
      ).to.be.revertedWithCustomError(contract, "SoulboundNonTransferable");

      await expect(
        contract.connect(student1).approve(student2.address, 10)
      ).to.be.revertedWithCustomError(contract, "SoulboundNonTransferable");

      await expect(
        contract
          .connect(student2)
          .transferFrom(student1.address, student2.address, 10)
      ).to.be.revertedWithCustomError(contract, "SoulboundNonTransferable");

      expect(await contract.balanceOf(student1.address)).to.equal(80n);
      expect(await contract.balanceOf(student2.address)).to.equal(0n);
    });
  });

  describe("Extension 1 — Anti-Duplicate Event Registry", function () {
    it("registers events, validates inputs, and supports getAllEvents", async function () {
      const { contract, admin, issuer } = await deployFixture();
      await contract.connect(admin).addIssuer(issuer.address);

      await expect(
        contract.connect(issuer).registerEvent("", 50)
      ).to.be.revertedWithCustomError(contract, "EmptyEventName");

      await expect(
        contract.connect(issuer).registerEvent("Zero Event", 0)
      ).to.be.revertedWithCustomError(contract, "InvalidPointReward");

      await expect(contract.connect(issuer).registerEvent("AI Workshop", 50))
        .to.emit(contract, "EventRegistered")
        .withArgs(1n, "AI Workshop", 50n, issuer.address, anyValue);

      await contract.connect(issuer).registerEvent("Cyber Hackathon", 150);

      expect(await contract.eventCount()).to.equal(2n);

      const evt1 = await contract["getEvent(uint256)"](1);
      expect(evt1.name).to.equal("AI Workshop");
      expect(evt1.pointReward).to.equal(50n);
      expect(evt1.active).to.equal(true);
      expect(evt1.creator).to.equal(issuer.address);

      const all = await contract.getAllEvents();
      expect(all.length).to.equal(2);
      expect(all[1].name).to.equal("Cyber Hackathon");

      await expect(contract["getEvent(uint256)"](0))
        .to.be.revertedWithCustomError(contract, "EventNotFound")
        .withArgs(0);
      await expect(contract["getEvent(uint256)"](99))
        .to.be.revertedWithCustomError(contract, "EventNotFound")
        .withArgs(99);
    });

    it("prevents duplicate claims for the same eventId and enforces active status", async function () {
      const { contract, admin, issuer, student1, student2 } = await deployFixture();
      await contract.connect(admin).addIssuer(issuer.address);
      await contract.connect(issuer).registerEvent("Web3 Lab", 60);

      await expect(contract.connect(issuer).awardPoints(ethers.ZeroAddress, 1))
        .to.be.revertedWithCustomError(contract, "ZeroAddress");

      await expect(contract.connect(issuer).awardPoints(student1.address, 1))
        .to.emit(contract, "PointsAwarded")
        .withArgs(student1.address, 1n, 60n, issuer.address, anyValue);

      expect(await contract.hasClaimed(1, student1.address)).to.equal(true);
      expect(await contract.balanceOf(student1.address)).to.equal(60n);

      // Duplicate claim for same student & event must revert
      await expect(contract.connect(issuer).awardPoints(student1.address, 1))
        .to.be.revertedWithCustomError(contract, "AlreadyClaimed")
        .withArgs(student1.address, 1n);

      // Student cannot toggle event status
      await expect(contract.connect(student1).setEventActive(1, false))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(student1.address);

      // Admin or Issuer can deactivate event
      await expect(contract.connect(admin).setEventActive(1, false))
        .to.emit(contract, "EventStatusUpdated")
        .withArgs(1n, false, admin.address);

      await expect(contract.connect(issuer).awardPoints(student2.address, 1))
        .to.be.revertedWithCustomError(contract, "EventInactive")
        .withArgs(1n);

      // Reactivating allows student2 to claim
      await contract.connect(issuer).setEventActive(1, true);
      await contract.connect(issuer).awardPoints(student2.address, 1);
      expect(await contract.balanceOf(student2.address)).to.equal(60n);
    });
  });

  describe("Extension 1 — Auto-Tier Badges (Bronze / Silver / Gold)", function () {
    it("mints Bronze, Silver, and Gold exactly once upon crossing thresholds", async function () {
      const { contract, admin, issuer, student1 } = await deployFixture();
      await contract.connect(admin).addIssuer(issuer.address);

      await contract.connect(issuer).registerEvent("Event 1", 60); // total 60
      await contract.connect(issuer).registerEvent("Event 2", 50); // total 110 -> Bronze
      await contract.connect(issuer).registerEvent("Event 3", 40); // total 150 -> no new tier
      await contract.connect(issuer).registerEvent("Event 4", 160); // total 310 -> Silver
      await contract.connect(issuer).registerEvent("Event 5", 300); // total 610 -> Gold

      // 60 pts: below Bronze
      await expect(
        contract.connect(issuer).awardPoints(student1.address, 1)
      ).to.not.emit(contract, "TierBadgeMinted");
      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.NONE);

      // 110 pts: crosses Bronze (100)
      await expect(contract.connect(issuer).awardPoints(student1.address, 2))
        .to.emit(contract, "TierBadgeMinted")
        .withArgs(student1.address, anyValue, TIER.BRONZE, anyValue);
      expect(await contract.hasEarnedTier(student1.address, TIER.BRONZE)).to.equal(true);
      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.BRONZE);

      // 150 pts: still below Silver, Bronze must NOT mint again
      await expect(
        contract.connect(issuer).awardPoints(student1.address, 3)
      ).to.not.emit(contract, "TierBadgeMinted");

      // 310 pts: crosses Silver (300)
      await expect(contract.connect(issuer).awardPoints(student1.address, 4))
        .to.emit(contract, "TierBadgeMinted")
        .withArgs(student1.address, anyValue, TIER.SILVER, anyValue);
      expect(await contract.hasEarnedTier(student1.address, TIER.SILVER)).to.equal(true);
      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.SILVER);

      // 610 pts: crosses Gold (600)
      await expect(contract.connect(issuer).awardPoints(student1.address, 5))
        .to.emit(contract, "TierBadgeMinted")
        .withArgs(student1.address, anyValue, TIER.GOLD, anyValue);
      expect(await contract.hasEarnedTier(student1.address, TIER.GOLD)).to.equal(true);
      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.GOLD);
    });

    it("mints all crossed tiers when a single event jumps across multiple thresholds", async function () {
      const { contract, admin, issuer, student1 } = await deployFixture();
      await contract.connect(admin).addIssuer(issuer.address);
      await contract.connect(issuer).registerEvent("National Hackathon Winner", 650);

      const tx = await contract.connect(issuer).awardPoints(student1.address, 1);

      await expect(tx)
        .to.emit(contract, "TierBadgeMinted")
        .withArgs(student1.address, anyValue, TIER.BRONZE, anyValue);
      await expect(tx)
        .to.emit(contract, "TierBadgeMinted")
        .withArgs(student1.address, anyValue, TIER.SILVER, anyValue);
      await expect(tx)
        .to.emit(contract, "TierBadgeMinted")
        .withArgs(student1.address, anyValue, TIER.GOLD, anyValue);

      expect(await contract.hasEarnedTier(student1.address, TIER.BRONZE)).to.equal(true);
      expect(await contract.hasEarnedTier(student1.address, TIER.SILVER)).to.equal(true);
      expect(await contract.hasEarnedTier(student1.address, TIER.GOLD)).to.equal(true);
      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.GOLD);
    });
  });
});

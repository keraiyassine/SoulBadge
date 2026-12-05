const { expect } = require("chai");
const { ethers } = require("hardhat");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("Module A — Multi-Club RBAC, Events & Soulbound Points (Member 1)", function () {
  const TIER = {
    NONE: 0n,
    BRONZE: 1n,
    SILVER: 2n,
    GOLD: 3n,
  };

  async function deployFixture() {
    const [admin, clubAdmin1, clubAdmin2, issuer1, issuer2, student1, student2, stranger] =
      await ethers.getSigners();
    const RewardSystem = await ethers.getContractFactory("RewardSystem");
    const contract = await RewardSystem.deploy();
    await contract.waitForDeployment();

    return { contract, admin, clubAdmin1, clubAdmin2, issuer1, issuer2, student1, student2, stranger };
  }

  async function deployWithClubsFixture() {
    const ctx = await deployFixture();
    await ctx.contract.connect(ctx.admin).registerClub("AI Club", ctx.clubAdmin1.address); // clubId 1
    await ctx.contract.connect(ctx.admin).registerClub("Cybersecurity Club", ctx.clubAdmin2.address); // clubId 2
    await ctx.contract.connect(ctx.clubAdmin1).addIssuer(ctx.issuer1.address);
    await ctx.contract.connect(ctx.clubAdmin2).addIssuer(ctx.issuer2.address);
    return ctx;
  }

  describe("Deployment & Defaults", function () {
    it("sets deployer as Super Admin with default token metadata and tier thresholds", async function () {
      const { contract, admin, student1 } = await deployFixture();

      expect(await contract.isAdmin(admin.address)).to.equal(true);
      expect(await contract.isClubAdmin(admin.address)).to.equal(false);
      expect(await contract.isIssuer(admin.address)).to.equal(false);
      expect(await contract.isAdmin(student1.address)).to.equal(false);
      expect(await contract.clubCount()).to.equal(0n);

      expect(await contract.name()).to.equal("SoulBadge Points");
      expect(await contract.symbol()).to.equal("SBP");
      expect(await contract.decimals()).to.equal(0n);

      const thresholds = await contract.getTierThresholds();
      expect(thresholds.bronze).to.equal(100n);
      expect(thresholds.silver).to.equal(300n);
      expect(thresholds.gold).to.equal(600n);
    });
  });

  describe("Multi-Club 3-Tier RBAC (Super Admin -> Club Admin -> Club Issuer)", function () {
    it("lets Super Admin register clubs, replace/remove club admins, and toggle club status", async function () {
      const { contract, admin, clubAdmin1, stranger } = await deployFixture();

      await expect(contract.connect(admin).registerClub("", clubAdmin1.address))
        .to.be.revertedWithCustomError(contract, "EmptyClubName");
      await expect(contract.connect(admin).registerClub("AI Club", ethers.ZeroAddress))
        .to.be.revertedWithCustomError(contract, "ZeroAddress");
      await expect(contract.connect(admin).registerClub("AI Club", admin.address))
        .to.be.revertedWithCustomError(contract, "WalletAlreadyAssigned")
        .withArgs(admin.address);

      await expect(contract.connect(admin).registerClub("AI Club", clubAdmin1.address))
        .to.emit(contract, "ClubRegistered")
        .withArgs(1n, "AI Club", clubAdmin1.address, admin.address, anyValue);

      expect(await contract.clubCount()).to.equal(1n);
      expect(await contract.isClubAdmin(clubAdmin1.address)).to.equal(true);
      expect(await contract.getClubAdminClub(clubAdmin1.address)).to.equal(1n);

      const club = await contract.getClub(1);
      expect(club.name).to.equal("AI Club");
      expect(club.clubAdmin).to.equal(clubAdmin1.address);
      expect(club.active).to.equal(true);

      // One club per wallet: clubAdmin1 cannot lead a second club
      await expect(contract.connect(admin).registerClub("Robotics Club", clubAdmin1.address))
        .to.be.revertedWithCustomError(contract, "WalletAlreadyAssigned")
        .withArgs(clubAdmin1.address);

      // Replace clubAdmin1 with stranger
      await expect(contract.connect(admin).setClubAdmin(1, stranger.address))
        .to.emit(contract, "ClubAdminUpdated")
        .withArgs(1n, clubAdmin1.address, stranger.address, admin.address);
      expect(await contract.isClubAdmin(clubAdmin1.address)).to.equal(false);
      expect(await contract.getClubAdminClub(clubAdmin1.address)).to.equal(0n);
      expect(await contract.isClubAdmin(stranger.address)).to.equal(true);
      expect(await contract.getClubAdminClub(stranger.address)).to.equal(1n);

      // Remove club admin
      await expect(contract.connect(admin).removeClubAdmin(1))
        .to.emit(contract, "ClubAdminUpdated")
        .withArgs(1n, stranger.address, ethers.ZeroAddress, admin.address);
      expect(await contract.isClubAdmin(stranger.address)).to.equal(false);
      expect((await contract.getClub(1)).clubAdmin).to.equal(ethers.ZeroAddress);

      // Toggle club active status
      await expect(contract.connect(admin).setClubActive(1, false))
        .to.emit(contract, "ClubStatusUpdated")
        .withArgs(1n, false, admin.address);
      expect((await contract.getClub(1)).active).to.equal(false);
    });

    it("lets each Club Admin add/remove only their own issuers, while Super Admin can remove any issuer", async function () {
      const { contract, admin, clubAdmin1, clubAdmin2, issuer1, issuer2, stranger } = await deployFixture();
      await contract.connect(admin).registerClub("AI Club", clubAdmin1.address);
      await contract.connect(admin).registerClub("Cyber Club", clubAdmin2.address);

      // Super Admin cannot add issuers directly (strict 3-tier separation)
      await expect(contract.connect(admin).addIssuer(issuer1.address))
        .to.be.revertedWithCustomError(contract, "UnauthorizedClubAdmin")
        .withArgs(admin.address);

      // Club Admin 1 adds issuer1 to club 1
      await expect(contract.connect(clubAdmin1).addIssuer(issuer1.address))
        .to.emit(contract, "IssuerAdded")
        .withArgs(issuer1.address, 1n, clubAdmin1.address);
      expect(await contract.isIssuer(issuer1.address)).to.equal(true);
      expect(await contract.getIssuerClub(issuer1.address)).to.equal(1n);

      // Wallet already assigned to club 1 cannot also join club 2
      await expect(contract.connect(clubAdmin2).addIssuer(issuer1.address))
        .to.be.revertedWithCustomError(contract, "WalletAlreadyAssigned")
        .withArgs(issuer1.address);

      // Club Admin 2 adds issuer2 to club 2
      await contract.connect(clubAdmin2).addIssuer(issuer2.address);

      // Cross-club removal blocked: Club Admin 2 cannot remove Club 1's issuer
      await expect(contract.connect(clubAdmin2).removeIssuer(issuer1.address))
        .to.be.revertedWithCustomError(contract, "WrongClub")
        .withArgs(clubAdmin2.address, 1n, 2n);

      // Outsider/issuer cannot remove issuers
      await expect(contract.connect(stranger).removeIssuer(issuer1.address))
        .to.be.revertedWithCustomError(contract, "UnauthorizedClubAdmin");

      // Club Admin 1 removes their own issuer1
      await expect(contract.connect(clubAdmin1).removeIssuer(issuer1.address))
        .to.emit(contract, "IssuerRemoved")
        .withArgs(issuer1.address, 1n, clubAdmin1.address);
      expect(await contract.isIssuer(issuer1.address)).to.equal(false);
      expect(await contract.getIssuerClub(issuer1.address)).to.equal(0n);

      // Super Admin CAN remove any club's issuer (issuer2 from club 2)
      await expect(contract.connect(admin).removeIssuer(issuer2.address))
        .to.emit(contract, "IssuerRemoved")
        .withArgs(issuer2.address, 2n, admin.address);
      expect(await contract.isIssuer(issuer2.address)).to.equal(false);
    });

    it("enforces strict role separation: Super Admin & Club Admins cannot create events or award points", async function () {
      const { contract, admin, clubAdmin1, issuer1, student1 } = await deployWithClubsFixture();

      await expect(contract.connect(admin).registerEvent("Admin Event", 50))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(admin.address);

      await expect(contract.connect(clubAdmin1).registerEvent("ClubAdmin Event", 50))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(clubAdmin1.address);

      await expect(contract.connect(student1).registerEvent("Fake Event", 1000))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(student1.address);

      await contract.connect(issuer1).registerEvent("AI Workshop", 50);

      await expect(contract.connect(clubAdmin1).awardPoints(student1.address, 1))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(clubAdmin1.address);

      // Removed issuer immediately loses access
      await contract.connect(clubAdmin1).removeIssuer(issuer1.address);
      await expect(contract.connect(issuer1).awardPoints(student1.address, 1))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(issuer1.address);
    });

    it("blocks non-admins from Super Admin functions", async function () {
      const { contract, clubAdmin1, issuer1, student1, stranger } = await deployWithClubsFixture();

      await expect(contract.connect(clubAdmin1).registerClub("Rogue Club", stranger.address))
        .to.be.revertedWithCustomError(contract, "UnauthorizedAdmin")
        .withArgs(clubAdmin1.address);

      await expect(contract.connect(clubAdmin1).removeClubAdmin(2))
        .to.be.revertedWithCustomError(contract, "UnauthorizedAdmin")
        .withArgs(clubAdmin1.address);

      await expect(contract.connect(issuer1).setTierThresholds(50, 150, 300))
        .to.be.revertedWithCustomError(contract, "UnauthorizedAdmin")
        .withArgs(issuer1.address);

      await expect(contract.connect(student1).setClubActive(1, false))
        .to.be.revertedWithCustomError(contract, "UnauthorizedAdmin")
        .withArgs(student1.address);
    });

    it("validates tier threshold ordering when updated by Super Admin", async function () {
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

  describe("Cross-Club Isolation", function () {
    it("blocks issuers and admins of Club 2 from operating on Club 1 events", async function () {
      const { contract, admin, clubAdmin1, clubAdmin2, issuer1, issuer2, student1 } =
        await deployWithClubsFixture();

      await contract.connect(issuer1).registerEvent("AI Workshop", 60); // event 1 (club 1)

      // Club 2 issuer cannot award points for Club 1's event
      await expect(contract.connect(issuer2).awardPoints(student1.address, 1))
        .to.be.revertedWithCustomError(contract, "WrongClub")
        .withArgs(issuer2.address, 1n, 2n);

      // Club 2 issuer and Club 2 admin cannot close Club 1's event
      await expect(contract.connect(issuer2).setEventActive(1, false))
        .to.be.revertedWithCustomError(contract, "WrongClub")
        .withArgs(issuer2.address, 1n, 2n);
      await expect(contract.connect(clubAdmin2).setEventActive(1, false))
        .to.be.revertedWithCustomError(contract, "WrongClub")
        .withArgs(clubAdmin2.address, 1n, 2n);

      // Club 1 admin CAN close Club 1's event
      await expect(contract.connect(clubAdmin1).setEventActive(1, false))
        .to.emit(contract, "EventStatusUpdated")
        .withArgs(1n, false, clubAdmin1.address);

      // Reopen via Super Admin, then deactivate Club 1 -> blocks new events & awards
      await contract.connect(admin).setEventActive(1, true);
      await contract.connect(admin).setClubActive(1, false);

      await expect(contract.connect(issuer1).registerEvent("Blocked", 20))
        .to.be.revertedWithCustomError(contract, "ClubInactive")
        .withArgs(1n);
      await expect(contract.connect(issuer1).awardPoints(student1.address, 1))
        .to.be.revertedWithCustomError(contract, "ClubInactive")
        .withArgs(1n);
    });
  });

  describe("Soulbound Non-Transferable Points", function () {
    it("reverts transfer, approve, and transferFrom for students holding points", async function () {
      const { contract, issuer1, student1, student2 } = await deployWithClubsFixture();
      await contract.connect(issuer1).registerEvent("Solidity 101", 80);
      await contract.connect(issuer1).awardPoints(student1.address, 1);

      expect(await contract.balanceOf(student1.address)).to.equal(80n);

      await expect(
        contract.connect(student1).transfer(student2.address, 10)
      ).to.be.revertedWithCustomError(contract, "SoulboundNonTransferable");

      await expect(
        contract.connect(student1).approve(student2.address, 10)
      ).to.be.revertedWithCustomError(contract, "SoulboundNonTransferable");

      await expect(
        contract.connect(student2).transferFrom(student1.address, student2.address, 10)
      ).to.be.revertedWithCustomError(contract, "SoulboundNonTransferable");

      expect(await contract.balanceOf(student1.address)).to.equal(80n);
      expect(await contract.balanceOf(student2.address)).to.equal(0n);
    });
  });

  describe("Extension 1 — Anti-Duplicate Event Registry", function () {
    it("registers club-scoped events, validates inputs, and supports getAllEvents", async function () {
      const { contract, issuer1, issuer2 } = await deployWithClubsFixture();

      await expect(contract.connect(issuer1).registerEvent("", 50))
        .to.be.revertedWithCustomError(contract, "EmptyEventName");

      await expect(contract.connect(issuer1).registerEvent("Zero Event", 0))
        .to.be.revertedWithCustomError(contract, "InvalidPointReward");

      await expect(contract.connect(issuer1).registerEvent("AI Workshop", 50))
        .to.emit(contract, "EventRegistered")
        .withArgs(1n, 1n, "AI Workshop", 50n, issuer1.address, anyValue);

      await contract.connect(issuer2).registerEvent("Cyber Hackathon", 150);

      expect(await contract.eventCount()).to.equal(2n);

      const evt1 = await contract["getEvent(uint256)"](1);
      expect(evt1.name).to.equal("AI Workshop");
      expect(evt1.clubId).to.equal(1n);
      expect(evt1.pointReward).to.equal(50n);
      expect(evt1.active).to.equal(true);
      expect(evt1.creator).to.equal(issuer1.address);

      const all = await contract.getAllEvents();
      expect(all.length).to.equal(2);
      expect(all[1].name).to.equal("Cyber Hackathon");
      expect(all[1].clubId).to.equal(2n);

      await expect(contract["getEvent(uint256)"](0))
        .to.be.revertedWithCustomError(contract, "EventNotFound")
        .withArgs(0);
      await expect(contract["getEvent(uint256)"](99))
        .to.be.revertedWithCustomError(contract, "EventNotFound")
        .withArgs(99);
    });

    it("prevents duplicate claims for the same eventId and enforces active status", async function () {
      const { contract, admin, issuer1, student1, student2 } = await deployWithClubsFixture();
      await contract.connect(issuer1).registerEvent("Web3 Lab", 60);

      await expect(contract.connect(issuer1).awardPoints(ethers.ZeroAddress, 1))
        .to.be.revertedWithCustomError(contract, "ZeroAddress");

      await expect(contract.connect(issuer1).awardPoints(student1.address, 1))
        .to.emit(contract, "PointsAwarded")
        .withArgs(student1.address, 1n, 60n, issuer1.address, anyValue);

      expect(await contract.hasClaimed(1, student1.address)).to.equal(true);
      expect(await contract.balanceOf(student1.address)).to.equal(60n);

      await expect(contract.connect(issuer1).awardPoints(student1.address, 1))
        .to.be.revertedWithCustomError(contract, "AlreadyClaimed")
        .withArgs(student1.address, 1n);

      await expect(contract.connect(student1).setEventActive(1, false))
        .to.be.revertedWithCustomError(contract, "UnauthorizedIssuer")
        .withArgs(student1.address);

      await expect(contract.connect(admin).setEventActive(1, false))
        .to.emit(contract, "EventStatusUpdated")
        .withArgs(1n, false, admin.address);

      await expect(contract.connect(issuer1).awardPoints(student2.address, 1))
        .to.be.revertedWithCustomError(contract, "EventInactive")
        .withArgs(1n);

      await contract.connect(issuer1).setEventActive(1, true);
      await contract.connect(issuer1).awardPoints(student2.address, 1);
      expect(await contract.balanceOf(student2.address)).to.equal(60n);
    });
  });

  describe("Extension 1 — Auto-Tier Badges (Bronze / Silver / Gold)", function () {
    it("mints Bronze, Silver, and Gold exactly once upon crossing thresholds", async function () {
      const { contract, issuer1, student1 } = await deployWithClubsFixture();

      await contract.connect(issuer1).registerEvent("Event 1", 60);
      await contract.connect(issuer1).registerEvent("Event 2", 50);
      await contract.connect(issuer1).registerEvent("Event 3", 40);
      await contract.connect(issuer1).registerEvent("Event 4", 160);
      await contract.connect(issuer1).registerEvent("Event 5", 300);

      await expect(contract.connect(issuer1).awardPoints(student1.address, 1)).to.not.emit(contract, "TierBadgeMinted");
      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.NONE);

      await expect(contract.connect(issuer1).awardPoints(student1.address, 2))
        .to.emit(contract, "TierBadgeMinted")
        .withArgs(student1.address, anyValue, TIER.BRONZE, anyValue);
      expect(await contract.hasEarnedTier(student1.address, TIER.BRONZE)).to.equal(true);
      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.BRONZE);

      await expect(contract.connect(issuer1).awardPoints(student1.address, 3)).to.not.emit(contract, "TierBadgeMinted");

      await expect(contract.connect(issuer1).awardPoints(student1.address, 4))
        .to.emit(contract, "TierBadgeMinted")
        .withArgs(student1.address, anyValue, TIER.SILVER, anyValue);
      expect(await contract.hasEarnedTier(student1.address, TIER.SILVER)).to.equal(true);
      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.SILVER);

      await expect(contract.connect(issuer1).awardPoints(student1.address, 5))
        .to.emit(contract, "TierBadgeMinted")
        .withArgs(student1.address, anyValue, TIER.GOLD, anyValue);
      expect(await contract.hasEarnedTier(student1.address, TIER.GOLD)).to.equal(true);
      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.GOLD);
    });

    it("mints all crossed tiers when a single event jumps across multiple thresholds", async function () {
      const { contract, issuer1, student1 } = await deployWithClubsFixture();
      await contract.connect(issuer1).registerEvent("National Hackathon Winner", 650);

      const tx = await contract.connect(issuer1).awardPoints(student1.address, 1);

      await expect(tx).to.emit(contract, "TierBadgeMinted").withArgs(student1.address, anyValue, TIER.BRONZE, anyValue);
      await expect(tx).to.emit(contract, "TierBadgeMinted").withArgs(student1.address, anyValue, TIER.SILVER, anyValue);
      await expect(tx).to.emit(contract, "TierBadgeMinted").withArgs(student1.address, anyValue, TIER.GOLD, anyValue);

      expect(await contract.getStudentHighestTier(student1.address)).to.equal(TIER.GOLD);
    });
  });

  describe("Security Hardening (AccessControl bypass, paused clubs, self-award)", function () {
    it("blocks direct AccessControl grantRole, revokeRole, and renounceRole calls", async function () {
      const { contract, admin, clubAdmin1, issuer1, issuer2, stranger } = await deployWithClubsFixture();
      const ISSUER_ROLE = await contract.ISSUER_ROLE();
      const CLUB_ADMIN_ROLE = await contract.CLUB_ADMIN_ROLE();

      // Club Admin 1 cannot sabotage Club 2's issuer via AccessControl.revokeRole
      await expect(contract.connect(clubAdmin1).revokeRole(ISSUER_ROLE, issuer2.address))
        .to.be.revertedWithCustomError(contract, "DirectRoleManagementDisabled");

      // Club Admin 1 cannot bypass addIssuer checks via AccessControl.grantRole
      await expect(contract.connect(clubAdmin1).grantRole(ISSUER_ROLE, stranger.address))
        .to.be.revertedWithCustomError(contract, "DirectRoleManagementDisabled");

      // Super Admin cannot desync club storage via AccessControl.grantRole
      await expect(contract.connect(admin).grantRole(CLUB_ADMIN_ROLE, stranger.address))
        .to.be.revertedWithCustomError(contract, "DirectRoleManagementDisabled");

      // Roles cannot be renounced directly without clearing club mappings
      await expect(contract.connect(issuer1).renounceRole(ISSUER_ROLE, issuer1.address))
        .to.be.revertedWithCustomError(contract, "DirectRoleManagementDisabled");
    });

    it("blocks issuers from awarding points to themselves", async function () {
      const { contract, issuer1 } = await deployWithClubsFixture();
      await contract.connect(issuer1).registerEvent("Self Award Attempt", 100);

      await expect(contract.connect(issuer1).awardPoints(issuer1.address, 1))
        .to.be.revertedWithCustomError(contract, "SelfAwardNotAllowed")
        .withArgs(issuer1.address);

      await expect(contract.connect(issuer1).batchAwardPoints([issuer1.address], 1))
        .to.be.revertedWithCustomError(contract, "SelfAwardNotAllowed")
        .withArgs(issuer1.address);
    });

    it("prevents paused club admins and issuers from mutating events or issuers, while allowing Super Admin", async function () {
      const { contract, admin, clubAdmin1, issuer1 } = await deployWithClubsFixture();
      await contract.connect(issuer1).registerEvent("AI Lab", 50);
      await contract.connect(admin).setClubActive(1, false);

      await expect(contract.connect(issuer1).setEventActive(1, false))
        .to.be.revertedWithCustomError(contract, "ClubInactive")
        .withArgs(1n);

      await expect(contract.connect(clubAdmin1).setEventActive(1, false))
        .to.be.revertedWithCustomError(contract, "ClubInactive")
        .withArgs(1n);

      await expect(contract.connect(clubAdmin1).removeIssuer(issuer1.address))
        .to.be.revertedWithCustomError(contract, "ClubInactive")
        .withArgs(1n);

      // Super Admin can still close events and remove issuers of a paused club
      await expect(contract.connect(admin).setEventActive(1, false))
        .to.emit(contract, "EventStatusUpdated")
        .withArgs(1n, false, admin.address);
      await expect(contract.connect(admin).removeIssuer(issuer1.address))
        .to.emit(contract, "IssuerRemoved")
        .withArgs(issuer1.address, 1n, admin.address);
    });
  });
});

const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Module B — Hashed Badges & Verification (Member 2)", function () {
  it("starts with zero minted badges", async function () {
    const RewardSystem = await ethers.getContractFactory("RewardSystem");
    const contract = await RewardSystem.deploy();
    await contract.waitForDeployment();

    expect(await contract.badgeCount()).to.equal(0n);
  });
});

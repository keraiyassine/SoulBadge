const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Module C — Batch CSV Issuance (Member 3)", function () {
  it("exposes MAX_BATCH_SIZE = 50", async function () {
    const RewardSystem = await ethers.getContractFactory("RewardSystem");
    const contract = await RewardSystem.deploy();
    await contract.waitForDeployment();

    expect(await contract.MAX_BATCH_SIZE()).to.equal(50n);
  });
});

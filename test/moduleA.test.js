const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Module A — RBAC, Events & Soulbound Points (Member 1)", function () {
  it("deploys with deployer as ADMIN_ROLE", async function () {
    const [admin, other] = await ethers.getSigners();
    const RewardSystem = await ethers.getContractFactory("RewardSystem");
    const contract = await RewardSystem.deploy();
    await contract.waitForDeployment();

    expect(await contract.isAdmin(admin.address)).to.equal(true);
    expect(await contract.isAdmin(other.address)).to.equal(false);
  });
});

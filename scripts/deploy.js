const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const [admin, issuer1, issuer2, student1, student2, student3] =
    await hre.ethers.getSigners();

  console.log("Deploying RewardSystem with Admin:", admin.address);

  const RewardSystem = await hre.ethers.getContractFactory("RewardSystem");
  const rewardSystem = await RewardSystem.deploy();
  await rewardSystem.waitForDeployment();

  const contractAddress = await rewardSystem.getAddress();
  console.log("RewardSystem deployed to:", contractAddress);

  // Export ABI + address for the React frontend
  const artifact = await hre.artifacts.readArtifact("RewardSystem");
  const frontendConfigDir = path.join(__dirname, "..", "frontend", "src", "config");
  fs.mkdirSync(frontendConfigDir, { recursive: true });

  const configPayload = {
    address: contractAddress,
    chainId: hre.network.config.chainId || 31337,
    rpcUrl: "http://127.0.0.1:8545",
    abi: artifact.abi,
  };

  fs.writeFileSync(
    path.join(frontendConfigDir, "contract.json"),
    JSON.stringify(configPayload, null, 2)
  );
  console.log("Exported ABI & address to frontend/src/config/contract.json");

  console.log("\nLocal demo accounts:");
  console.log("  Admin   :", admin.address);
  console.log("  Issuer 1:", issuer1.address);
  console.log("  Issuer 2:", issuer2.address);
  console.log("  Student1:", student1.address);
  console.log("  Student2:", student2.address);
  console.log("  Student3:", student3.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

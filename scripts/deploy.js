const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const signers = await hre.ethers.getSigners();
  const [admin, aiClubAdmin, cyberClubAdmin, student1, student2, student3] = signers;
  const aiIssuer = signers[13];
  const cyberIssuer = signers[14];

  console.log("Deploying RewardSystem with Super Admin:", admin.address);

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
  console.log("  Super Admin       #0 :", admin.address);
  console.log("  AI Club Admin     #1 :", aiClubAdmin.address);
  console.log("  Cyber Club Admin  #2 :", cyberClubAdmin.address);
  console.log("  AI Club Issuer    #13:", aiIssuer.address);
  console.log("  Cyber Club Issuer #14:", cyberIssuer.address);
  console.log("  Student 1 (Amina) #3 :", student1.address);
  console.log("  Student 2 (Yacine)#4 :", student2.address);
  console.log("  Student 3 (Lina)  #5 :", student3.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

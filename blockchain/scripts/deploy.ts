import { network } from "hardhat";
import "dotenv/config";

async function main() {
  const { ethers } = await network.connect();
  const signers = await ethers.getSigners();
  const owner = signers[0];
  const chainNetwork = await ethers.provider.getNetwork();
  const isLocal = chainNetwork.chainId === 31337n;

  console.log(`Deploying AgentWallet on chainId ${chainNetwork.chainId}...`);
  console.log(`Owner address: ${owner.address}`);

  const factory = await ethers.getContractFactory("AgentWallet");
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();
  console.log(`AgentWallet deployed at: ${contractAddress}`);

  // Configure AI/automation agent address (never the owner key in server/.env)
  const agentAddress =
    process.env.AGENT_ADDRESS?.trim() ||
    (isLocal && signers[4] ? signers[4].address : "");

  if (agentAddress) {
    if (!ethers.isAddress(agentAddress)) {
      throw new Error(`Invalid AGENT_ADDRESS: ${agentAddress}`);
    }
    await (await contract.changeAgent(agentAddress)).wait();
    console.log(`Agent configured: ${agentAddress}`);
  } else {
    console.log("No AGENT_ADDRESS provided; call changeAgent() from owner wallet later.");
  }

  // Configure allowlist wallets
  const envAllowed = process.env.ALLOWED_WALLETS?.trim();
  const allowedWallets = envAllowed
    ? envAllowed.split(",").map((addr) => addr.trim()).filter(Boolean)
    : isLocal
      ? signers.slice(1, 4).map((s) => s.address)
      : [];

  for (const wallet of allowedWallets) {
    if (!ethers.isAddress(wallet)) {
      throw new Error(`Invalid wallet in ALLOWED_WALLETS: ${wallet}`);
    }
    await (await contract.addAllowed(wallet)).wait();
    console.log(`Allowed wallet added: ${wallet}`);
  }

  // Optional initial funding (defaults to 0 on live testnets, 10 ETH on local Hardhat)
  const initialFundEth =
    process.env.INITIAL_FUND_ETH?.trim() || (isLocal ? "10" : "0");

  if (Number(initialFundEth) > 0) {
    const value = ethers.parseEther(initialFundEth);
    await (await owner.sendTransaction({ to: contractAddress, value })).wait();
    console.log(`Contract funded with ${initialFundEth} ETH`);
  } else {
    console.log("Skipping initial funding (INITIAL_FUND_ETH=0).");
  }

  console.log("================================");
  console.log("Deployment complete");
  console.log(`CONTRACT_ADDRESS=${contractAddress}`);
  if (agentAddress) {
    console.log(`AGENT_ADDRESS=${agentAddress}`);
  }
  console.log("================================");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

const { ethers } = require("ethers");
require("dotenv").config();

let contract = null;
const rpcUrl = process.env.RPC_URL;

if (rpcUrl && rpcUrl !== "http://127.0.0.1:8545") {
  try {
    const contractJson = require("../../blockchain/artifacts/contracts/AgentWallet.sol/AgentWallet.json");
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const PRIVATE_KEY = process.env.PRIVATE_KEY || "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
    const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
    contract = new ethers.Contract(
        process.env.CONTRACT_ADDRESS || "0x5FbDB2315678afecb367f032d93F642f64180aa3",
        contractJson.abi,
        wallet
    );
  } catch (e) {
    console.warn("⚠️ Blockchain contract not loaded — using mock blockchain");
  }
} else {
  console.log("ℹ️ No custom RPC_URL configured — running in secure simulated blockchain mode");
}

const mockContract = new Proxy({}, {
  get: (_, prop) => {
    if (prop === 'runner') {
      return {
        provider: {
          getBalance: async () => ethers.parseEther("100")
        }
      };
    }
    return async () => {
      if (prop === 'frozen') return false;
      if (prop === 'dailyLimit') return ethers.parseEther("10");
      if (prop === 'owner') return "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92265";
      if (prop === 'changeLimit' || prop === 'freeze' || prop === 'secureTransfer' || prop === 'unfreeze') {
        return { wait: async () => ({ hash: "0x1234567890abcdef" }) };
      }
      return null;
    };
  }
});

module.exports = contract || mockContract;
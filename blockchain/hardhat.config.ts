import hardhatToolboxMochaEthersPlugin from "@nomicfoundation/hardhat-toolbox-mocha-ethers";
import { defineConfig } from "hardhat/config";
import "dotenv/config";

export default defineConfig({
  plugins: [hardhatToolboxMochaEthersPlugin],

  solidity: "0.8.28",

  networks: process.env.SEPOLIA_RPC_URL
    ? {
        sepolia: {
          type: "http",
          chainType: "l1",
          url: process.env.SEPOLIA_RPC_URL,
          accounts: process.env.SEPOLIA_PRIVATE_KEY
            ? [process.env.SEPOLIA_PRIVATE_KEY]
            : [],
        },
      }
    : {},
});
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ethers } = require("ethers");

const blockchainModule = require("../config/blockchain");
const { createBlockchainClient } = blockchainModule;

const MINIMAL_ABI = [
  "function owner() view returns (address)",
  "function frozen() view returns (bool)",
  "function dailyLimit() view returns (uint256)",
];

const TEST_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

test("blockchain.js does not contain a hardcoded fallback private key", () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, "../config/blockchain.js"),
    "utf8"
  );
  assert.doesNotMatch(source, /0x[a-fA-F0-9]{64}/);
  assert.doesNotMatch(source, /process\.env\.PRIVATE_KEY\s*\|\|/);
  assert.doesNotMatch(source, /mockContract/);
});

test("returns unconfigured (not mock) when RPC_URL is missing", () => {
  const client = createBlockchainClient(
    { CONTRACT_ADDRESS: TEST_ADDRESS },
    { abi: MINIMAL_ABI }
  );
  assert.equal(client.configured, false);
  assert.equal(client.readContract, null);
  assert.equal(client.agentContract, null);
  assert.match(client.reason, /RPC_URL/);
});

test("returns unconfigured (not mock) when CONTRACT_ADDRESS is missing or invalid", () => {
  const missing = createBlockchainClient(
    { RPC_URL: "http://127.0.0.1:8545" },
    { abi: MINIMAL_ABI }
  );
  assert.equal(missing.configured, false);
  assert.match(missing.reason, /CONTRACT_ADDRESS/);

  const invalid = createBlockchainClient(
    { RPC_URL: "http://127.0.0.1:8545", CONTRACT_ADDRESS: "not-an-address" },
    { abi: MINIMAL_ABI }
  );
  assert.equal(invalid.configured, false);
  assert.match(invalid.reason, /CONTRACT_ADDRESS/);
});

test("connects to local Hardhat RPC (http://127.0.0.1:8545) in read-only mode when AGENT_PRIVATE_KEY is unset", () => {
  const client = createBlockchainClient(
    {
      RPC_URL: "http://127.0.0.1:8545",
      CONTRACT_ADDRESS: TEST_ADDRESS,
    },
    { abi: MINIMAL_ABI }
  );
  assert.equal(client.configured, true);
  assert.equal(client.hasAgentSigner, false);
  assert.equal(client.rpcUrl, "http://127.0.0.1:8545");
  assert.ok(client.provider instanceof ethers.JsonRpcProvider);
  assert.ok(client.readContract instanceof ethers.Contract);
  assert.equal(client.agentContract, null);
});

test("creates agentContract signer when AGENT_PRIVATE_KEY is supplied", () => {
  const randomWallet = ethers.Wallet.createRandom();
  const client = createBlockchainClient(
    {
      RPC_URL: "http://127.0.0.1:8545",
      CONTRACT_ADDRESS: TEST_ADDRESS,
      AGENT_PRIVATE_KEY: randomWallet.privateKey,
    },
    { abi: MINIMAL_ABI }
  );
  assert.equal(client.configured, true);
  assert.equal(client.hasAgentSigner, true);
  assert.ok(client.agentContract instanceof ethers.Contract);
  assert.equal(client.agentContract.runner.address, randomWallet.address);
});

test("default export rejects calls instead of returning mock data when unconfigured", async () => {
  if (!blockchainModule.isConfigured()) {
    await assert.rejects(() => blockchainModule.frozen(), /Blockchain not configured/);
    await assert.rejects(() => blockchainModule.dailyLimit(), /Blockchain not configured/);
  }
});

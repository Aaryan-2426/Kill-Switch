const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
require("dotenv").config();

const DEFAULT_ARTIFACT_PATH = path.resolve(
  __dirname,
  "../../blockchain/artifacts/contracts/AgentWallet.sol/AgentWallet.json"
);

function loadContractAbi(artifactPath = DEFAULT_ARTIFACT_PATH) {
  if (!fs.existsSync(artifactPath)) {
    throw new Error(
      `AgentWallet artifact not found at ${artifactPath}. Run "npx hardhat compile" in blockchain/.`
    );
  }
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  if (!Array.isArray(artifact.abi)) {
    throw new Error(`Invalid contract artifact at ${artifactPath}: missing ABI array.`);
  }
  return artifact.abi;
}

function createBlockchainClient(env = process.env, options = {}) {
  const rpcUrl = (env.RPC_URL || "").trim();
  const contractAddress = (env.CONTRACT_ADDRESS || "").trim();
  const agentPrivateKey = (env.AGENT_PRIVATE_KEY || "").trim();

  if (!rpcUrl) {
    return {
      configured: false,
      hasAgentSigner: false,
      rpcUrl: "",
      contractAddress,
      reason: "RPC_URL is not configured in server/.env",
      provider: null,
      readContract: null,
      agentContract: null,
    };
  }

  if (!contractAddress || !ethers.isAddress(contractAddress)) {
    return {
      configured: false,
      hasAgentSigner: false,
      rpcUrl,
      contractAddress,
      reason: "CONTRACT_ADDRESS is missing or invalid in server/.env",
      provider: null,
      readContract: null,
      agentContract: null,
    };
  }

  let abi;
  try {
    abi = options.abi || loadContractAbi(options.artifactPath);
  } catch (err) {
    return {
      configured: false,
      hasAgentSigner: false,
      rpcUrl,
      contractAddress,
      reason: err.message,
      provider: null,
      readContract: null,
      agentContract: null,
    };
  }

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const readContract = new ethers.Contract(contractAddress, abi, provider);

  let agentContract = null;
  if (agentPrivateKey) {
    const agentWallet = new ethers.Wallet(agentPrivateKey, provider);
    agentContract = new ethers.Contract(contractAddress, abi, agentWallet);
  }

  return {
    configured: true,
    hasAgentSigner: Boolean(agentContract),
    rpcUrl,
    contractAddress,
    reason: null,
    provider,
    readContract,
    agentContract,
  };
}

const client = createBlockchainClient(process.env);

if (!client.configured) {
  console.warn(`⚠️ Blockchain not configured: ${client.reason}. No mock fallback is enabled.`);
} else if (!client.hasAgentSigner) {
  console.log(
    `ℹ️ Connected to ${client.rpcUrl} in read-only mode (contract ${client.contractAddress}; AGENT_PRIVATE_KEY not set).`
  );
} else {
  console.log(
    `✅ Connected to ${client.rpcUrl} with agent signer (contract ${client.contractAddress}).`
  );
}

// Fail explicitly instead of returning fake/simulated blockchain state.
const unconfiguredProxy = new Proxy(
  {},
  {
    get(_, prop) {
      if (prop === "then" || prop === Symbol.toStringTag) return undefined;
      if (prop === "isConfigured") return () => client.configured;
      if (prop === "getClient") return () => client;
      if (prop === "createBlockchainClient") return createBlockchainClient;
      if (prop === "runner") {
        return {
          provider: {
            getBalance: async () => {
              throw new Error(`Blockchain not configured: ${client.reason}`);
            },
          },
        };
      }
      return async () => {
        throw new Error(`Blockchain not configured: ${client.reason}`);
      };
    },
  }
);

const exportedContract = client.configured
  ? client.agentContract || client.readContract
  : unconfiguredProxy;

if (client.configured) {
  Object.defineProperty(exportedContract, "isConfigured", {
    value: () => true,
    enumerable: false,
  });
  Object.defineProperty(exportedContract, "getClient", {
    value: () => client,
    enumerable: false,
  });
  Object.defineProperty(exportedContract, "createBlockchainClient", {
    value: createBlockchainClient,
    enumerable: false,
  });
}

module.exports = exportedContract;

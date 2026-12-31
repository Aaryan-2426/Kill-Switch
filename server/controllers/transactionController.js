const { ethers } = require("ethers");
const defaultContract = require("../config/blockchain");
const { isDbConnected } = require("../config/db");
const { verifyOwnerActionTx } = require("../utils/contractEvents");
const { isValidTxHash } = require("../utils/validation");

const DefaultTransaction = require("../models/Transaction");
const DefaultLog = require("../models/Log");
const DefaultAlert = require("../models/Alert");

function getDeps(req) {
  const locals = req.app?.locals || {};
  return {
    blockchain: locals.blockchainClient || defaultContract.getClient(),
    dbConnected:
      typeof locals.isDbConnected === "function"
        ? locals.isDbConnected
        : isDbConnected,
    Transaction: locals.TransactionModel || DefaultTransaction,
    Log: locals.LogModel || DefaultLog,
    Alert: locals.AlertModel || DefaultAlert,
  };
}

exports.getTransactions = async (req, res) => {
  const { dbConnected, Transaction } = getDeps(req);

  if (!dbConnected()) {
    return res.status(503).json({
      success: false,
      message: "Database is not connected. Cannot load transaction history.",
    });
  }

  try {
    const transactions = await Transaction.find()
      .sort({ createdAt: -1 })
      .limit(100);
    return res.json({
      success: true,
      transactions,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.getOnChainEvents = async (req, res) => {
  const { blockchain } = getDeps(req);

  if (!blockchain.configured || !blockchain.readContract) {
    return res.status(503).json({
      success: false,
      message: `Blockchain not configured: ${blockchain.reason || "missing RPC_URL or CONTRACT_ADDRESS"}`,
    });
  }

  try {
    const latestBlock = await blockchain.provider.getBlockNumber();
    const lookback = Math.min(Number(req.query.lookbackBlocks) || 5000, 20000);
    const fromBlock = Math.max(0, latestBlock - lookback);
    const logs = await blockchain.provider.getLogs({
      address: blockchain.contractAddress,
      fromBlock,
      toBlock: latestBlock,
    });

    const iface = blockchain.readContract.interface;
    const events = [];

    for (const log of logs) {
      try {
        const parsed = iface.parseLog(log);
        if (!parsed) continue;

        const args = {};
        for (const key of Object.keys(parsed.args)) {
          if (!/^\d+$/.test(key)) {
            const val = parsed.args[key];
            args[key] = typeof val === "bigint" ? val.toString() : val;
          }
        }

        let status = "OWNER_ACTION";
        if (parsed.name === "TransferExecuted") status = "ALLOWED";
        else if (parsed.name === "TransferBlocked") status = "BLOCKED";
        else if (parsed.name === "PolicyViolation") status = "VIOLATION";
        else if (parsed.name === "Deposit") status = "DEPOSIT";

        events.push({
          event: parsed.name,
          status,
          txHash: log.transactionHash,
          blockNumber: log.blockNumber,
          logIndex: log.index,
          args,
        });
      } catch {
        // Ignore unparseable logs
      }
    }

    events.sort(
      (a, b) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex
    );

    return res.json({
      success: true,
      fromBlock,
      toBlock: latestBlock,
      events,
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      message: `Failed to fetch on-chain events: ${err.message}`,
    });
  }
};

/**
 * Logs a confirmed owner action ONLY after verifying the txHash directly on-chain
 * (contract address, sender == owner(), receipt.status === 1, recognized event).
 * Ignores any action/description/status fields supplied by the client.
 */
exports.saveTransaction = async (req, res) => {
  const { blockchain, dbConnected, Transaction, Log, Alert } = getDeps(req);

  const txHash =
    typeof req.body?.txHash === "string" ? req.body.txHash.trim() : "";
  if (!isValidTxHash(txHash)) {
    return res.status(400).json({
      success: false,
      message: "A valid 0x transaction hash (txHash) is required.",
    });
  }

  if (!blockchain.configured || !blockchain.readContract || !blockchain.provider) {
    return res.status(503).json({
      success: false,
      message: `Blockchain not configured: ${blockchain.reason || "missing RPC_URL or CONTRACT_ADDRESS"}`,
    });
  }

  let ownerAddress;
  try {
    ownerAddress = await blockchain.readContract.owner();
  } catch (err) {
    return res.status(503).json({
      success: false,
      message: `Failed to read contract owner from chain: ${err.message}`,
    });
  }

  let verification;
  try {
    verification = await verifyOwnerActionTx({
      provider: blockchain.provider,
      contractAddress: blockchain.contractAddress,
      ownerAddress,
      iface: blockchain.readContract.interface,
      txHash,
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      message: `Failed to verify transaction on-chain: ${err.message}`,
    });
  }

  if (!verification.valid) {
    return res.status(verification.status).json({
      success: false,
      message: verification.error,
    });
  }

  if (!dbConnected()) {
    return res.status(503).json({
      success: false,
      message: "Database is not connected. Cannot record verified transaction.",
    });
  }

  try {
    const duplicate = await Transaction.findOne({ txHash: verification.txHash });
    if (duplicate) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        message: "This transaction hash has already been logged.",
      });
    }

    const doc = {
      action: verification.action,
      status: "OWNER_ACTION",
      description: verification.description,
      txHash: verification.txHash,
      actor: verification.actor,
      verifiedOnChain: true,
    };

    const transaction = await Transaction.create(doc);

    await Log.create({
      action: verification.action,
      description: `${verification.description} (tx ${verification.txHash})`,
    });

    if (verification.action === "FREEZE") {
      await Alert.create({
        level: "HIGH",
        message: `Emergency Kill Switch activated on-chain (tx ${verification.txHash})`,
      });
    }

    return res.status(201).json({
      success: true,
      transaction,
      events: verification.events,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

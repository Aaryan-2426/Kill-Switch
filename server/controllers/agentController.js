const { ethers } = require("ethers");
const { analyzePrompt } = require("../agents/riskAgent");
const { checkPolicy } = require("../agents/policyEngine");
const defaultContract = require("../config/blockchain");
const { isDbConnected } = require("../config/db");
const { classifyTransferReceipt } = require("../utils/contractEvents");
const { validateTransferInput } = require("../utils/validation");
const { defaultIdempotencyStore } = require("../utils/idempotency");

const DefaultTransaction = require("../models/Transaction");
const DefaultLog = require("../models/Log");
const DefaultAlert = require("../models/Alert");

function getDeps(req) {
  const locals = req.app?.locals || {};
  return {
    blockchain: locals.blockchainClient || defaultContract.getClient(),
    idempotency: locals.idempotencyStore || defaultIdempotencyStore,
    dbConnected:
      typeof locals.isDbConnected === "function"
        ? locals.isDbConnected
        : isDbConnected,
    Transaction: locals.TransactionModel || DefaultTransaction,
    Log: locals.LogModel || DefaultLog,
    Alert: locals.AlertModel || DefaultAlert,
  };
}

async function safeDbCreate(Model, dbConnected, doc) {
  if (!dbConnected()) return { saved: false, record: null };
  try {
    const record = await Model.create(doc);
    return { saved: true, record };
  } catch (err) {
    return { saved: false, record: null, error: err.message };
  }
}

exports.analyze = async (req, res) => {
  const { blockchain, idempotency, dbConnected, Transaction, Log, Alert } =
    getDeps(req);

  const headerKey = req.headers?.["idempotency-key"] || "";
  const validation = validateTransferInput(req.body, headerKey);
  if (!validation.valid) {
    return res.status(400).json({
      success: false,
      message: validation.errors.join("; "),
      errors: validation.errors,
    });
  }

  const { receiver, amountEth, amountWei, purpose, requestId } =
    validation.value;
  const caller = req.auth?.address || "unknown";
  const fingerprint = idempotency.buildFingerprint({
    caller,
    receiver,
    amountWei,
    purpose,
  });

  // 1. Atomic in-memory lock to block concurrent races and replays
  const lock = idempotency.acquire({ requestId, fingerprint });
  if (!lock.acquired) {
    return res.status(409).json({
      success: false,
      duplicate: true,
      message: lock.reason,
    });
  }

  let txSubmitted = false;

  try {
    // 2. Database duplicate check when MongoDB is connected
    if (requestId && dbConnected()) {
      const existing = await Transaction.findOne({ requestId });
      if (existing) {
        idempotency.finish({
          requestId,
          fingerprint,
          result: { outcome: existing.status, txHash: existing.txHash },
          persist: true,
        });
        return res.status(409).json({
          success: false,
          duplicate: true,
          message: "Duplicate transfer request (already recorded in database)",
        });
      }
    }

    // 3. Ensure blockchain + agent signer are configured (no mock fallback)
    if (!blockchain.configured || !blockchain.readContract) {
      idempotency.release({ requestId, fingerprint });
      return res.status(503).json({
        success: false,
        message: `Blockchain not configured: ${blockchain.reason || "missing RPC_URL or CONTRACT_ADDRESS"}`,
      });
    }

    if (!blockchain.hasAgentSigner || !blockchain.agentContract) {
      idempotency.release({ requestId, fingerprint });
      return res.status(503).json({
        success: false,
        message:
          "Agent signer is not configured on the server (set AGENT_PRIVATE_KEY in server/.env).",
      });
    }

    // 4. Read real on-chain policy state
    const read = blockchain.readContract;
    const [frozen, isAllowed, remainingLimitWei, contractBalanceWei] =
      await Promise.all([
        read.frozen(),
        read.allowlist(receiver),
        read.getRemainingDailyLimit(),
        blockchain.provider.getBalance(blockchain.contractAddress),
      ]);

    const walletState = {
      frozen,
      isAllowed,
      remainingLimitWei,
      contractBalanceWei,
    };

    // 5. Run deterministic pre-check rules (Step 4 adds Gemini after this)
    const evaluation = analyzePrompt(
      { receiver, amount: amountEth, purpose },
      walletState
    );
    const policy = checkPolicy(walletState, evaluation);

    if (!policy.allowed) {
      const blockedDoc = {
        action: "BLOCKED",
        status: "BLOCKED",
        description: `Blocked before execution: ${policy.reason}`,
        txHash: "",
        to: receiver,
        amount: amountEth,
        risk: evaluation.risk,
        reason: policy.reason,
        actor: caller,
        verifiedOnChain: false,
        ...(requestId ? { requestId } : {}),
      };

      const saved = await safeDbCreate(Transaction, dbConnected, blockedDoc);
      await safeDbCreate(Log, dbConnected, {
        action: "BLOCKED",
        description: `${amountEth} ETH to ${receiver} blocked: ${policy.reason}`,
      });
      await safeDbCreate(Alert, dbConnected, {
        level: evaluation.risk >= 90 ? "HIGH" : "MEDIUM",
        message: `Transfer blocked: ${policy.reason}`,
      });

      const responsePayload = {
        success: false,
        outcome: "BLOCKED",
        evaluation,
        ai: evaluation,
        policy,
        autoFrozen: false,
        transferHash: null,
        dbSaved: saved.saved,
        message: policy.reason,
      };
      idempotency.finish({
        requestId,
        fingerprint,
        result: responsePayload,
        persist: Boolean(requestId),
      });
      return res.json(responsePayload);
    }

    // 6. Execute secureTransfer using the restricted agent signer
    txSubmitted = true;
    const tx = await blockchain.agentContract.secureTransfer(receiver, amountWei);
    const receipt = await tx.wait();

    // 7. Decide ALLOWED vs BLOCKED strictly from emitted contract events,
    // NEVER from receipt.status === 1 alone.
    const classification = classifyTransferReceipt(
      blockchain.agentContract.interface,
      receipt,
      blockchain.contractAddress
    );

    if (classification.outcome === "ALLOWED") {
      const doc = {
        action: "TRANSFER",
        status: "ALLOWED",
        description: `${amountEth} ETH sent to ${receiver}`,
        txHash: receipt.hash || tx.hash,
        to: receiver,
        amount: amountEth,
        risk: evaluation.risk,
        reason: evaluation.reason,
        actor: caller,
        verifiedOnChain: true,
        ...(requestId ? { requestId } : {}),
      };

      const saved = await safeDbCreate(Transaction, dbConnected, doc);
      await safeDbCreate(Log, dbConnected, {
        action: "TRANSFER",
        description: `${amountEth} ETH sent to ${receiver} (tx ${doc.txHash})`,
      });

      const responsePayload = {
        success: true,
        outcome: "ALLOWED",
        evaluation,
        ai: evaluation,
        policy,
        autoFrozen: false,
        transferHash: doc.txHash,
        events: classification.events,
        dbSaved: saved.saved,
      };
      idempotency.finish({
        requestId,
        fingerprint,
        result: responsePayload,
        persist: Boolean(requestId),
      });
      return res.json(responsePayload);
    }

    // On-chain block (receipt.status may be 1, e.g. persistent auto-freeze!)
    const isAutoFreeze = classification.autoFrozen;
    const blockReason = classification.reason || "Blocked by smart contract";
    const blockedDoc = {
      action: isAutoFreeze ? "AUTO_FREEZE" : "BLOCKED",
      status: isAutoFreeze ? "AUTO_FREEZE" : "BLOCKED",
      description: isAutoFreeze
        ? `On-chain auto-freeze triggered: ${blockReason}`
        : `Blocked on-chain: ${blockReason}`,
      txHash: receipt?.hash || tx.hash,
      to: receiver,
      amount: amountEth,
      risk: 95,
      reason: blockReason,
      actor: caller,
      verifiedOnChain: true,
      ...(requestId ? { requestId } : {}),
    };

    const saved = await safeDbCreate(Transaction, dbConnected, blockedDoc);
    await safeDbCreate(Log, dbConnected, {
      action: blockedDoc.action,
      description: `${blockedDoc.description} (tx ${blockedDoc.txHash})`,
    });
    await safeDbCreate(Alert, dbConnected, {
      level: "HIGH",
      message: blockedDoc.description,
    });

    const responsePayload = {
      success: false,
      outcome: "BLOCKED",
      evaluation: {
        ...evaluation,
        decision: "BLOCK",
        risk: 95,
        reason: blockReason,
        source: "contract-event",
      },
      ai: {
        ...evaluation,
        decision: "BLOCK",
        risk: 95,
        reason: blockReason,
        source: "contract-event",
      },
      policy: {
        allowed: false,
        reason: blockReason,
      },
      autoFrozen: isAutoFreeze,
      transferHash: blockedDoc.txHash,
      events: classification.events,
      dbSaved: saved.saved,
      message: isAutoFreeze
        ? `Transfer blocked on-chain and wallet auto-frozen: ${blockReason}`
        : `Transfer blocked on-chain: ${blockReason}`,
    };

    idempotency.finish({
      requestId,
      fingerprint,
      result: responsePayload,
      persist: Boolean(requestId),
    });
    return res.json(responsePayload);
  } catch (err) {
    if (!txSubmitted) {
      idempotency.release({ requestId, fingerprint });
    } else {
      // Keep requestId locked when a tx was submitted so a retry cannot double-spend
      idempotency.finish({
        requestId,
        fingerprint,
        result: { outcome: "UNKNOWN", error: err.message },
        persist: Boolean(requestId),
      });
    }

    return res.status(500).json({
      success: false,
      message: `Transfer processing failed: ${err.message}`,
    });
  }
};

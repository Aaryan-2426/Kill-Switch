const { ethers } = require("ethers");
const { analyzePrompt } = require("../agents/riskAgent");
const { evaluateWithGemini } = require("../agents/geminiPolicy");
const { checkPolicy } = require("../agents/policyEngine");
const defaultContract = require("../config/blockchain");
const { isDbConnected } = require("../config/db");
const { classifyTransferReceipt } = require("../utils/contractEvents");
const { validateTransferInput } = require("../utils/validation");
const { defaultIdempotencyStore } = require("../utils/idempotency");

const DefaultTransaction = require("../models/Transaction");
const DefaultLog = require("../models/Log");
const DefaultAlert = require("../models/Alert");

const ON_CHAIN_AUTO_FREEZE_CODES = new Set(["NOT_ALLOWED", "OVER_LIMIT"]);

function getDeps(req) {
  const locals = req.app?.locals || {};
  return {
    blockchain: locals.blockchainClient || defaultContract.getClient(),
    idempotency: locals.idempotencyStore || defaultIdempotencyStore,
    geminiEvaluator: locals.geminiEvaluator || evaluateWithGemini,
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

async function readOnChainWalletState(blockchain, receiver) {
  const read = blockchain.readContract;
  const [
    frozen,
    isAllowed,
    dailyLimitWei,
    remainingLimitWei,
    contractBalanceWei,
  ] = await Promise.all([
    read.frozen(),
    read.allowlist(receiver),
    read.dailyLimit(),
    read.getRemainingDailyLimit(),
    blockchain.provider.getBalance(blockchain.contractAddress),
  ]);

  return {
    frozen,
    isAllowed,
    dailyLimitWei,
    remainingLimitWei,
    contractBalanceWei,
  };
}

async function loadRecentHistory(Transaction, dbConnected) {
  if (!dbConnected()) return [];
  try {
    return await Transaction.find().sort({ createdAt: -1 }).limit(5);
  } catch {
    return [];
  }
}

async function executeAndClassifyOnChain({
  blockchain,
  receiver,
  amountEth,
  amountWei,
  caller,
  requestId,
  evaluation,
  dbConnected,
  Transaction,
  Log,
  Alert,
}) {
  const tx = await blockchain.agentContract.secureTransfer(receiver, amountWei);
  const receipt = await tx.wait();

  // Decide ALLOWED vs BLOCKED strictly from emitted contract events,
  // NEVER from receipt.status === 1 alone.
  const classification = classifyTransferReceipt(
    blockchain.agentContract.interface,
    receipt,
    blockchain.contractAddress
  );

  const txHash = receipt?.hash || tx.hash;

  if (classification.outcome === "ALLOWED") {
    const doc = {
      action: "TRANSFER",
      status: "ALLOWED",
      description: `${amountEth} ETH sent to ${receiver}`,
      txHash,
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
      description: `${amountEth} ETH sent to ${receiver} (tx ${txHash})`,
    });

    return {
      success: true,
      outcome: "ALLOWED",
      blockedBy: null,
      label: "Allowed",
      evaluation,
      ai: evaluation,
      policy: { allowed: true, reason: "Policy, AI, and smart contract checks passed" },
      autoFrozen: false,
      transferHash: txHash,
      events: classification.events,
      dbSaved: saved.saved,
    };
  }

  const isAutoFreeze = classification.autoFrozen;
  const blockReason = classification.reason || "Blocked by smart contract";
  const blockedDoc = {
    action: isAutoFreeze ? "AUTO_FREEZE" : "BLOCKED",
    status: isAutoFreeze ? "AUTO_FREEZE" : "BLOCKED",
    description: isAutoFreeze
      ? `On-chain auto-freeze triggered: ${blockReason}`
      : `Blocked on-chain: ${blockReason}`,
    txHash,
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
    description: `${blockedDoc.description} (tx ${txHash})`,
  });
  await safeDbCreate(Alert, dbConnected, {
    level: "HIGH",
    message: blockedDoc.description,
  });

  const label = isAutoFreeze ? "Auto-Frozen On-Chain" : "Blocked On-Chain";
  const finalEval = {
    ...evaluation,
    decision: "BLOCK",
    risk: 95,
    reason: blockReason,
    source: "contract-event",
    blockedBy: "CONTRACT",
    label,
  };

  return {
    success: false,
    outcome: "BLOCKED",
    blockedBy: "CONTRACT",
    label,
    evaluation: finalEval,
    ai: finalEval,
    policy: {
      allowed: false,
      reason: blockReason,
      blockedBy: "CONTRACT",
    },
    autoFrozen: isAutoFreeze,
    transferHash: txHash,
    events: classification.events,
    dbSaved: saved.saved,
    message: isAutoFreeze
      ? `Policy violation detected. Transaction blocked on-chain and wallet auto-frozen: ${blockReason}`
      : `Transfer blocked on-chain: ${blockReason}`,
  };
}

exports.analyze = async (req, res) => {
  const {
    blockchain,
    idempotency,
    geminiEvaluator,
    dbConnected,
    Transaction,
    Log,
    Alert,
  } = getDeps(req);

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

    // 4. Read real on-chain policy state & run fixed rules FIRST
    const initialState = await readOnChainWalletState(blockchain, receiver);
    const ruleCheck = analyzePrompt(
      { receiver, amount: amountEth, purpose },
      initialState
    );

    if (ruleCheck.decision !== "ALLOW") {
      // Rule violations (unallowed receiver / over daily limit) MUST still be
      // submitted to the contract so the on-chain auto-freeze persists!
      if (ON_CHAIN_AUTO_FREEZE_CODES.has(ruleCheck.ruleViolationCode)) {
        txSubmitted = true;
        const responsePayload = await executeAndClassifyOnChain({
          blockchain,
          receiver,
          amountEth,
          amountWei,
          caller,
          requestId,
          evaluation: ruleCheck,
          dbConnected,
          Transaction,
          Log,
          Alert,
        });
        idempotency.finish({
          requestId,
          fingerprint,
          result: responsePayload,
          persist: Boolean(requestId),
        });
        return res.json(responsePayload);
      }

      // Already frozen, insufficient balance, or invalid input: do NOT send a tx
      const policy = checkPolicy(initialState, ruleCheck);
      const blockedDoc = {
        action: "BLOCKED",
        status: "BLOCKED",
        description: `Blocked before execution: ${policy.reason}`,
        txHash: "",
        to: receiver,
        amount: amountEth,
        risk: ruleCheck.risk,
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

      const responsePayload = {
        success: false,
        outcome: "BLOCKED",
        blockedBy: ruleCheck.blockedBy,
        label: ruleCheck.label,
        evaluation: ruleCheck,
        ai: ruleCheck,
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

    // 5. Rules passed — run Gemini AI review with ONLY minimal, sanitized data
    const recentHistory = await loadRecentHistory(Transaction, dbConnected);
    const aiResult = await geminiEvaluator({
      receiver,
      amountEth,
      purpose,
      dailyLimitEth: ethers.formatEther(initialState.dailyLimitWei),
      remainingLimitEth: ethers.formatEther(initialState.remainingLimitWei),
      recentHistory,
    });

    const aiPolicy = checkPolicy(initialState, aiResult);
    if (!aiPolicy.allowed) {
      // AI-only BLOCK: send NO transaction and do NOT freeze the wallet!
      const reason = aiPolicy.reason || aiResult.reason || "Blocked by AI";
      const aiBlockedDoc = {
        action: "AI_BLOCKED",
        status: "BLOCKED",
        description: `Blocked by AI: ${reason}`,
        txHash: "",
        to: receiver,
        amount: amountEth,
        risk: aiResult.risk,
        reason,
        actor: caller,
        verifiedOnChain: false,
        ...(requestId ? { requestId } : {}),
      };
      const saved = await safeDbCreate(Transaction, dbConnected, aiBlockedDoc);
      await safeDbCreate(Log, dbConnected, {
        action: "AI_BLOCKED",
        description: `Blocked by AI (${amountEth} ETH to ${receiver}): ${reason}`,
      });
      await safeDbCreate(Alert, dbConnected, {
        level: aiResult.risk >= 90 ? "HIGH" : "MEDIUM",
        message: `Blocked by AI: ${reason}`,
      });

      const finalEval = {
        ...aiResult,
        decision: "BLOCK",
        blockedBy: "AI",
        label: "Blocked by AI",
      };

      const responsePayload = {
        success: false,
        outcome: "BLOCKED",
        blockedBy: "AI",
        label: "Blocked by AI",
        evaluation: finalEval,
        ai: finalEval,
        policy: {
          allowed: false,
          reason,
          blockedBy: "AI",
        },
        autoFrozen: false,
        transferHash: null,
        dbSaved: saved.saved,
        message: `Blocked by AI: ${reason}`,
      };
      idempotency.finish({
        requestId,
        fingerprint,
        result: responsePayload,
        persist: Boolean(requestId),
      });
      return res.json(responsePayload);
    }

    // 6. Recheck contract state AFTER AI responds, BEFORE sending
    const refreshedState = await readOnChainWalletState(blockchain, receiver);
    const recheck = analyzePrompt(
      { receiver, amount: amountEth, purpose },
      refreshedState
    );

    if (recheck.decision !== "ALLOW") {
      if (ON_CHAIN_AUTO_FREEZE_CODES.has(recheck.ruleViolationCode)) {
        txSubmitted = true;
        const responsePayload = await executeAndClassifyOnChain({
          blockchain,
          receiver,
          amountEth,
          amountWei,
          caller,
          requestId,
          evaluation: recheck,
          dbConnected,
          Transaction,
          Log,
          Alert,
        });
        idempotency.finish({
          requestId,
          fingerprint,
          result: responsePayload,
          persist: Boolean(requestId),
        });
        return res.json(responsePayload);
      }

      const recheckPolicy = checkPolicy(refreshedState, recheck);
      const blockedDoc = {
        action: "BLOCKED",
        status: "BLOCKED",
        description: `Blocked on state recheck: ${recheckPolicy.reason}`,
        txHash: "",
        to: receiver,
        amount: amountEth,
        risk: recheck.risk,
        reason: recheckPolicy.reason,
        actor: caller,
        verifiedOnChain: false,
        ...(requestId ? { requestId } : {}),
      };
      const saved = await safeDbCreate(Transaction, dbConnected, blockedDoc);
      await safeDbCreate(Log, dbConnected, {
        action: "BLOCKED",
        description: `State changed during AI review: ${recheckPolicy.reason}`,
      });

      const responsePayload = {
        success: false,
        outcome: "BLOCKED",
        blockedBy: recheck.blockedBy,
        label: recheck.label,
        evaluation: recheck,
        ai: recheck,
        policy: recheckPolicy,
        autoFrozen: false,
        transferHash: null,
        dbSaved: saved.saved,
        message: recheckPolicy.reason,
      };
      idempotency.finish({
        requestId,
        fingerprint,
        result: responsePayload,
        persist: Boolean(requestId),
      });
      return res.json(responsePayload);
    }

    // 7. Execute on-chain transfer & classify strictly by emitted events
    txSubmitted = true;
    const responsePayload = await executeAndClassifyOnChain({
      blockchain,
      receiver,
      amountEth,
      amountWei,
      caller,
      requestId,
      evaluation: aiResult,
      dbConnected,
      Transaction,
      Log,
      Alert,
    });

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

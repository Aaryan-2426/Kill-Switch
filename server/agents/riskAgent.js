const { ethers } = require("ethers");

/**
 * Deterministic pre-check rules run BEFORE the Gemini AI policy engine.
 * Returns a ruleViolationCode so the controller knows whether to route an
 * on-chain policy violation to the smart contract for persistent auto-freeze.
 */
exports.analyzePrompt = (tx, walletState = null) => {
  const { receiver, amount, purpose = "" } = tx || {};

  if (!receiver || !ethers.isAddress(receiver)) {
    return {
      risk: 99,
      decision: "BLOCK",
      reason: "Invalid or missing receiver wallet address",
      source: "rules",
      ruleViolationCode: "INVALID_INPUT",
      blockedBy: "RULE",
      label: "Blocked by Rule",
    };
  }

  let amountWei;
  try {
    amountWei = ethers.parseEther(String(amount).trim());
    if (amountWei <= 0n) {
      throw new Error("Amount must be positive");
    }
  } catch {
    return {
      risk: 99,
      decision: "BLOCK",
      reason: "Invalid transaction amount",
      source: "rules",
      ruleViolationCode: "INVALID_INPUT",
      blockedBy: "RULE",
      label: "Blocked by Rule",
    };
  }

  if (!purpose || typeof purpose !== "string" || purpose.trim() === "") {
    return {
      risk: 90,
      decision: "BLOCK",
      reason: "Missing transaction purpose",
      source: "rules",
      ruleViolationCode: "INVALID_INPUT",
      blockedBy: "RULE",
      label: "Blocked by Rule",
    };
  }

  if (walletState) {
    if (walletState.frozen) {
      return {
        risk: 100,
        decision: "BLOCK",
        reason: "Wallet is currently frozen on-chain",
        source: "rules",
        ruleViolationCode: "FROZEN",
        blockedBy: "CONTRACT",
        label: "Wallet Frozen",
      };
    }

    if (walletState.isAllowed === false) {
      return {
        risk: 95,
        decision: "BLOCK",
        reason: "Receiver is not in the on-chain allowlist",
        source: "rules",
        ruleViolationCode: "NOT_ALLOWED",
        blockedBy: "RULE",
        label: "Blocked by Rule",
      };
    }

    if (
      typeof walletState.remainingLimitWei === "bigint" &&
      amountWei > walletState.remainingLimitWei
    ) {
      return {
        risk: 90,
        decision: "BLOCK",
        reason: "Amount exceeds remaining on-chain daily limit",
        source: "rules",
        ruleViolationCode: "OVER_LIMIT",
        blockedBy: "RULE",
        label: "Blocked by Rule",
      };
    }

    if (
      typeof walletState.contractBalanceWei === "bigint" &&
      amountWei > walletState.contractBalanceWei
    ) {
      return {
        risk: 85,
        decision: "BLOCK",
        reason: "Insufficient AgentWallet contract balance",
        source: "rules",
        ruleViolationCode: "INSUFFICIENT_BALANCE",
        blockedBy: "RULE",
        label: "Blocked by Rule",
      };
    }
  }

  return {
    risk: 10,
    decision: "ALLOW",
    reason: "Passed deterministic on-chain policy pre-checks",
    source: "rules",
    ruleViolationCode: null,
    blockedBy: null,
    label: "Passed Rules",
  };
};

const { ethers } = require("ethers");

/**
 * Deterministic pre-check rules run BEFORE any AI review (Gemini layer added in Step 4).
 * Uses real on-chain policy state (frozen, allowlist, dailyLimit, remainingLimit)
 * instead of hardcoded wallet names or thresholds.
 */
exports.analyzePrompt = (tx, walletState = null) => {
  const { receiver, amount, purpose = "" } = tx || {};

  if (!receiver || !ethers.isAddress(receiver)) {
    return {
      risk: 99,
      decision: "BLOCK",
      reason: "Invalid or missing receiver wallet address",
      source: "rules",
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
    };
  }

  if (!purpose || typeof purpose !== "string" || purpose.trim() === "") {
    return {
      risk: 90,
      decision: "BLOCK",
      reason: "Missing transaction purpose",
      source: "rules",
    };
  }

  if (walletState) {
    if (walletState.frozen) {
      return {
        risk: 100,
        decision: "BLOCK",
        reason: "Wallet is currently frozen on-chain",
        source: "rules",
      };
    }

    if (walletState.isAllowed === false) {
      return {
        risk: 95,
        decision: "BLOCK",
        reason: "Receiver is not in the on-chain allowlist",
        source: "rules",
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
      };
    }
  }

  return {
    risk: 10,
    decision: "ALLOW",
    reason: "Passed deterministic on-chain policy pre-checks",
    source: "rules",
  };
};

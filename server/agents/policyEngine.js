exports.checkPolicy = (wallet, evaluation) => {
  if (wallet && wallet.frozen) {
    return {
      allowed: false,
      reason: "Wallet is currently frozen on-chain",
      blockedBy: "CONTRACT",
    };
  }

  if (!evaluation || evaluation.decision !== "ALLOW" || evaluation.risk >= 80) {
    return {
      allowed: false,
      reason: evaluation?.reason || "Blocked by policy evaluation",
      blockedBy: evaluation?.blockedBy || "RULE",
    };
  }

  return {
    allowed: true,
    reason: "Policy and AI checks passed",
    blockedBy: null,
  };
};

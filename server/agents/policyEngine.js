exports.checkPolicy = (wallet, evaluation) => {
  if (wallet.frozen) {
    return {
      allowed: false,
      reason: "Wallet is currently frozen on-chain",
    };
  }

  if (!evaluation || evaluation.decision !== "ALLOW" || evaluation.risk >= 80) {
    return {
      allowed: false,
      reason: evaluation?.reason || "Blocked by policy evaluation",
    };
  }

  return {
    allowed: true,
    reason: "Policy checks passed",
  };
};

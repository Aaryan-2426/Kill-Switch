const { ethers } = require("ethers");
const defaultContract = require("../config/blockchain");

function getBlockchain(req) {
  return req.app?.locals?.blockchainClient || defaultContract.getClient();
}

exports.getPolicy = async (req, res) => {
  const blockchain = getBlockchain(req);

  if (!blockchain.configured || !blockchain.readContract) {
    return res.status(503).json({
      success: false,
      message: `Blockchain not configured: ${blockchain.reason || "missing RPC_URL or CONTRACT_ADDRESS"}`,
    });
  }

  try {
    const c = blockchain.readContract;
    const [
      owner,
      aiAgent,
      dailyLimitWei,
      spentTodayWei,
      remainingWei,
      frozen,
      autoFreezeEnabled,
      allowedWallets,
    ] = await Promise.all([
      c.owner(),
      c.aiAgent(),
      c.dailyLimit(),
      c.getCurrentSpentToday(),
      c.getRemainingDailyLimit(),
      c.frozen(),
      c.autoFreezeEnabled(),
      c.getAllowedWallets(),
    ]);

    return res.json({
      success: true,
      owner,
      aiAgent,
      contractAddress: blockchain.contractAddress,
      dailyLimitWei: dailyLimitWei.toString(),
      dailyLimit: ethers.formatEther(dailyLimitWei),
      spentTodayWei: spentTodayWei.toString(),
      spentToday: ethers.formatEther(spentTodayWei),
      remainingLimitWei: remainingWei.toString(),
      remainingLimit: ethers.formatEther(remainingWei),
      frozen,
      autoFreezeEnabled,
      allowedWallets,
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      message: `Failed to read on-chain policy: ${err.message}`,
    });
  }
};

// Owner actions must NEVER be signed by the backend server.
exports.updatePolicy = async (req, res) => {
  return res.status(403).json({
    success: false,
    message:
      "Forbidden: updating policy rules is an owner-only action and must be signed directly with MetaMask.",
  });
};

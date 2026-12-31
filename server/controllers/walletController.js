const { ethers } = require("ethers");
const defaultContract = require("../config/blockchain");

function getBlockchain(req) {
  return req.app?.locals?.blockchainClient || defaultContract.getClient();
}

exports.getWalletData = async (req, res) => {
  const blockchain = getBlockchain(req);

  if (!blockchain.configured || !blockchain.readContract || !blockchain.provider) {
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
      frozen,
      autoFreezeEnabled,
      dailyLimitWei,
      spentTodayWei,
      remainingWei,
      allowedWallets,
      contractBalanceWei,
      network,
    ] = await Promise.all([
      c.owner(),
      c.aiAgent(),
      c.frozen(),
      c.autoFreezeEnabled(),
      c.dailyLimit(),
      c.getCurrentSpentToday(),
      c.getRemainingDailyLimit(),
      c.getAllowedWallets(),
      blockchain.provider.getBalance(blockchain.contractAddress),
      blockchain.provider.getNetwork(),
    ]);

    return res.json({
      success: true,
      contractAddress: blockchain.contractAddress,
      chainId: Number(network.chainId),
      owner,
      aiAgent,
      frozen,
      autoFreezeEnabled,
      dailyLimitWei: dailyLimitWei.toString(),
      dailyLimit: ethers.formatEther(dailyLimitWei),
      spentTodayWei: spentTodayWei.toString(),
      spentToday: ethers.formatEther(spentTodayWei),
      remainingLimitWei: remainingWei.toString(),
      remainingLimit: ethers.formatEther(remainingWei),
      allowedWallets,
      balanceWei: contractBalanceWei.toString(),
      balance: ethers.formatEther(contractBalanceWei),
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      message: `Failed to read AgentWallet state from chain: ${err.message}`,
    });
  }
};

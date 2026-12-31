const { defaultAuthService } = require("../middleware/auth");
const defaultContract = require("../config/blockchain");

function getDeps(req) {
  const blockchain = req.app?.locals?.blockchainClient || defaultContract.getClient();
  const authService = req.app?.locals?.authService || defaultAuthService;
  return { blockchain, authService };
}

exports.requestChallenge = async (req, res) => {
  const { authService } = getDeps(req);
  const { address } = req.body || {};

  const challenge = authService.createChallenge(address);
  if (!challenge.valid) {
    return res.status(400).json({
      success: false,
      message: challenge.error,
    });
  }

  return res.json({
    success: true,
    address: challenge.address,
    nonce: challenge.nonce,
    message: challenge.message,
    expiresAt: challenge.expiresAt,
  });
};

exports.verifySignature = async (req, res) => {
  const { blockchain, authService } = getDeps(req);
  const { address, signature, nonce } = req.body || {};

  if (!blockchain.configured || !blockchain.readContract) {
    return res.status(503).json({
      success: false,
      message: `Blockchain not configured: ${blockchain.reason || "missing RPC_URL or CONTRACT_ADDRESS"}`,
    });
  }

  let ownerAddress;
  let agentAddress = "";
  try {
    ownerAddress = await blockchain.readContract.owner();
    agentAddress = await blockchain.readContract.aiAgent();
  } catch (err) {
    return res.status(503).json({
      success: false,
      message: `Unable to read contract roles from chain: ${err.message}`,
    });
  }

  const normalizedOwner = ownerAddress.toLowerCase();
  const normalizedAgent = agentAddress ? agentAddress.toLowerCase() : "";

  const result = authService.verifyChallenge(
    { address, signature, nonce },
    (recoveredAddress) => {
      const lower = recoveredAddress.toLowerCase();
      if (lower === normalizedOwner) return "owner";
      if (normalizedAgent && lower === normalizedAgent) return "agent";
      return null;
    }
  );

  if (!result.valid) {
    return res.status(result.status).json({
      success: false,
      message: result.error,
    });
  }

  return res.json({
    success: true,
    token: result.token,
    user: result.user,
  });
};

exports.getSession = async (req, res) => {
  return res.json({
    success: true,
    user: req.auth,
  });
};

exports.logout = async (req, res) => {
  const { authService } = getDeps(req);
  const token = authService.extractBearerToken(req);
  if (token) {
    authService.revokeToken(token);
  }
  return res.json({
    success: true,
    message: "Logged out",
  });
};

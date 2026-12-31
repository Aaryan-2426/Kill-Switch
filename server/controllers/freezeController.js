// Owner actions must NEVER be signed by the backend server.
// These routes are intentionally preserved to return HTTP 403.

exports.freezeWallet = async (req, res) => {
  return res.status(403).json({
    success: false,
    message:
      "Forbidden: freezing the wallet is an owner-only action and must be signed directly with MetaMask.",
  });
};

exports.unfreezeWallet = async (req, res) => {
  return res.status(403).json({
    success: false,
    message:
      "Forbidden: unfreezing the wallet is an owner-only action and must be signed directly with MetaMask.",
  });
};

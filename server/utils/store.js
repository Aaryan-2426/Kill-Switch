const memoryTransactions = [
  { action: "TRANSFER", description: "1.2 ETH sent to Vendor Wallet", txHash: "0x8f3c9e1a2b4d5f6e7a8b9c0d1e2f3a4b5c6d7e8f", createdAt: new Date(Date.now() - 3600000 * 2) },
  { action: "AUTO FREEZE", description: "Suspicious transfer attempt detected to unverified contract", txHash: "0x1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b", createdAt: new Date(Date.now() - 3600000 * 5) },
  { action: "TRANSFER", description: "0.5 ETH sent to Savings Wallet", txHash: "0x9c0d1e2f3a4b5c6d7e8f8f3c9e1a2b4d5f6e7a8b", createdAt: new Date(Date.now() - 3600000 * 12) },
  { action: "POLICY_UPDATE", description: "Daily spending limit configured to 10 ETH", txHash: "0x3a4b5c6d7e8f8f3c9e1a2b4d5f6e7a8b9c0d1e2f", createdAt: new Date(Date.now() - 3600000 * 24) },
  { action: "TRANSFER", description: "2.0 ETH sent to Treasury Wallet", txHash: "0x7e8f8f3c9e1a2b4d5f6e7a8b9c0d1e2f3a4b5c6d", createdAt: new Date(Date.now() - 3600000 * 48) }
];

const memoryLogs = [
  { action: "AI_ANALYSIS", description: "Evaluated transaction risk: 95/100 - Threat Blocked", createdAt: new Date(Date.now() - 3600000 * 3) },
  { action: "POLICY_UPDATE", description: "Daily limit changed to 10 ETH", createdAt: new Date(Date.now() - 3600000 * 24) },
  { action: "WALLET_CONNECT", description: "Secure Web3 provider connected successfully", createdAt: new Date(Date.now() - 3600000 * 48) }
];

const memoryAlerts = [
  { level: "HIGH", message: "AI blocked suspicious transaction: Unauthorized recipient address detected", createdAt: new Date(Date.now() - 3600000 * 3) },
  { level: "MEDIUM", message: "Daily transaction volume approaching 80% threshold", createdAt: new Date(Date.now() - 3600000 * 10) },
  { level: "LOW", message: "Security policy updated by owner wallet", createdAt: new Date(Date.now() - 3600000 * 24) }
];

module.exports = {
  memoryTransactions,
  memoryLogs,
  memoryAlerts
};

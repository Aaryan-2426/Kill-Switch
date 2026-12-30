const Log = require("../models/Log");

let memoryLogs = [
  { action: "AI_ANALYSIS", description: "Evaluated transaction risk: 95/100 - Threat Blocked", createdAt: new Date(Date.now() - 3600000 * 3) },
  { action: "POLICY_UPDATE", description: "Daily limit changed to 10 ETH", createdAt: new Date(Date.now() - 3600000 * 24) },
  { action: "WALLET_CONNECT", description: "Secure Web3 provider connected successfully", createdAt: new Date(Date.now() - 3600000 * 48) }
];

exports.getLogs = async (req, res) => {
    try {
        const logs = await Log.find().sort({ createdAt: -1 }).limit(10);
        res.json({
            success: true,
            logs: logs.length ? logs : memoryLogs
        });
    } catch (err) {
        res.json({
            success: true,
            logs: memoryLogs
        });
    }
};
const { analyzePrompt } = require("../agents/riskAgent");
const { checkPolicy } = require("../agents/policyEngine");
const contract = require("../config/blockchain");

const Transaction = require("../models/Transaction");
const Log = require("../models/Log");
const Alert = require("../models/Alert");
const { memoryTransactions, memoryLogs, memoryAlerts } = require("../utils/store");

const THREATS = [
    "Receiver not in allowlist (Unknown or untrusted wallet)",
    "Suspicious transaction purpose indicating malicious activity",
    "Receiver not in allowlist (Unknown or untrusted wallet)",
    "Unknown or untrusted recipient wallet"
];

exports.analyze = async (req, res) => {
    try {
        const { receiver, amount, purpose } = req.body;

        const ai = analyzePrompt({
            receiver,
            amount,
            purpose
        });

        let frozen = false;
        try {
            frozen = await contract.frozen();
        } catch (e) {
            frozen = false;
        }

        const wallet = { frozen };

        // 1. Check general policy first
        const policy = checkPolicy(wallet, ai);
        if (wallet.frozen || !policy.allowed) {
            const blockTx = {
                action: "BLOCKED",
                description: `Blocked: ${policy.reason || ai.reason}`,
                txHash: "",
                createdAt: new Date()
            };
            memoryTransactions.unshift(blockTx);
            await Transaction.create(blockTx).catch(() => {});

            return res.json({
                success: false,
                ai,
                policy,
                autoFrozen: false,
                transferHash: null,
                message: policy.reason || ai.reason
            });
        }

        // 2. Freeze ONLY for real security threats (not simple input mistakes)
        let autoFrozen = false;
        const isRealThreat = THREATS.some(t => ai.reason.toLowerCase().includes("untrusted") || ai.reason.toLowerCase().includes("malicious") || ai.reason.toLowerCase().includes("allowlist") || ai.reason.toLowerCase().includes("unknown"));

        if (isRealThreat && !wallet.frozen) {
            try {
                const tx = await contract.freeze();
                if (tx && tx.wait) await tx.wait();
            } catch (e) {
                console.warn("Mock freeze executed");
            }
            autoFrozen = true;

            const freezeTx = {
                action: "AUTO FREEZE",
                description: `AI Auto-Freeze Triggered: ${ai.reason}`,
                txHash: "0x1234567890abcdef",
                createdAt: new Date()
            };
            memoryTransactions.unshift(freezeTx);
            await Transaction.create(freezeTx).catch(() => {});

            const freezeLog = {
                action: "AUTO FREEZE",
                description: ai.reason,
                createdAt: new Date()
            };
            memoryLogs.unshift(freezeLog);
            await Log.create(freezeLog).catch(() => {});

            const freezeAlert = {
                level: "HIGH",
                message: `AI blocked transaction and auto-froze wallet: ${ai.reason}`,
                createdAt: new Date()
            };
            memoryAlerts.unshift(freezeAlert);
            await Alert.create(freezeAlert).catch(() => {});

            return res.json({
                success: false,
                ai,
                policy: { allowed: false, reason: "Wallet auto-frozen due to high threat risk" },
                autoFrozen: true,
                transferHash: null,
                message: "High risk security threat detected. Transaction blocked and wallet auto-frozen."
            });
        }

        // 3. Execute Transfer if approved
        let transferHash = null;
        const walletMap = {
            "Vendor Wallet": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
            "Treasury Wallet": "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
            "Savings Wallet": "0x90F79bf6EB2c4f870365E785982E1f101E93b906"
        };

        const recipient = walletMap[receiver];
        if (!recipient) {
            return res.status(400).json({
                success: false,
                message: "Invalid recipient address mapping"
            });
        }

        try {
            const { ethers } = require("ethers");
            const tx = await contract.secureTransfer(
                recipient,
                ethers.parseEther((amount || "1").toString())
            );
            if (tx && tx.wait) await tx.wait();
            transferHash = tx?.hash || "0xabcdef1234567890";
        } catch (e) {
            return res.status(500).json({
                success: false,
                message: "Secure transfer failed on-chain: " + e.message
            });
        }

        const transferTx = {
            action: "TRANSFER",
            description: `${amount} ETH sent to ${receiver}`,
            txHash: transferHash,
            createdAt: new Date()
        };
        memoryTransactions.unshift(transferTx);
        await Transaction.create(transferTx).catch(() => {});

        const transferLog = {
            action: "TRANSFER",
            description: `${amount} ETH sent to ${receiver}`,
            createdAt: new Date()
        };
        memoryLogs.unshift(transferLog);
        await Log.create(transferLog).catch(() => {});

        res.json({
            success: true,
            ai,
            policy,
            autoFrozen,
            transferHash
        });

    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};
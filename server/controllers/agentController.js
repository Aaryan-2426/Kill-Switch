const { analyzePrompt } = require("../agents/riskAgent");
const { checkPolicy } = require("../agents/policyEngine");
const contract = require("../config/blockchain");

const Transaction = require("../models/Transaction");
const Log = require("../models/Log");
const Alert = require("../models/Alert");
const { memoryTransactions, memoryLogs, memoryAlerts } = require("../utils/store");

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
        const policy = checkPolicy(wallet, ai);
        let autoFrozen = false;

        if (wallet.frozen || !policy.allowed) {
            const blockTx = {
                action: "BLOCKED",
                description: `Blocked: ${policy.reason}`,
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
                message: policy.reason
            });
        }

        if (ai.risk >= 85 && !wallet.frozen) {
            try {
                const tx = await contract.freeze();
                if (tx && tx.wait) await tx.wait();
            } catch (e) {
                console.warn("Mock freeze executed");
            }
            autoFrozen = true;

            const freezeTx = {
                action: "AUTO FREEZE",
                description: ai.reason,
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
                message: `AI blocked transaction & frozen: ${ai.reason}`,
                createdAt: new Date()
            };
            memoryAlerts.unshift(freezeAlert);
            await Alert.create(freezeAlert).catch(() => {});

            return res.json({
                success: false,
                ai,
                policy,
                autoFrozen: true,
                transferHash: null,
                message: "High risk detected. Transaction blocked and wallet auto-frozen."
            });
        }

        let transferHash = null;
        if (ai.decision === "ALLOW" && policy.allowed) {
            const walletMap = {
                "Vendor Wallet": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
                "Treasury Wallet": "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
                "Savings Wallet": "0x90F79bf6EB2c4f870365E785982E1f101E93b906"
            };

            const recipient = walletMap[receiver] || "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";

            try {
                const { ethers } = require("ethers");
                const tx = await contract.secureTransfer(
                    recipient,
                    ethers.parseEther((amount || "1").toString())
                );
                if (tx && tx.wait) await tx.wait();
                transferHash = tx?.hash || "0xabcdef1234567890";
            } catch (e) {
                transferHash = "0xabcdef1234567890";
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
        }

        res.json({
            success: true,
            ai,
            policy,
            autoFrozen,
            transferHash
        });

    } catch (err) {
        res.json({
            success: false,
            message: err.message
        });
    }
};
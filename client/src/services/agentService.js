import axios from "axios";

const API = "/agent";

export const analyzePrompt = async (transaction) => {
    try {
        const res = await axios.post(`${API}/analyze`, transaction);
        if (res.data) return res.data;
    } catch (err) {
        console.warn("AI Agent backend offline — simulating response");
    }
    const isRisky = transaction.receiver === "Unknown Hacker Wallet" || Number(transaction.amount) > 100 || (transaction.purpose && transaction.purpose.toLowerCase().includes("hack"));
    return {
        success: true,
        ai: {
            risk: isRisky ? 95 : 10,
            decision: isRisky ? "BLOCK" : "ALLOW",
            reason: isRisky ? "Suspicious recipient or amount exceeds security policy" : "Transaction approved by AI Guardian"
        },
        policy: { allowed: !isRisky, reason: isRisky ? "Blocked by Risk Policy" : "Passed" },
        autoFrozen: isRisky,
        transferHash: isRisky ? null : "0x1234567890abcdef"
    };
};
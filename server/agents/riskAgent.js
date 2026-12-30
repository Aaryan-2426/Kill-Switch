exports.analyzePrompt = (tx) => {
    const { receiver, amount, purpose = "" } = tx || {};

    let risk = 5;
    let decision = "ALLOW";
    let reason = "Transaction looks safe";

    if (!receiver || receiver === "" || receiver === "SelectWallet" || receiver === "Select Wallet") {
        return { risk: 99, decision: "BLOCK", reason: "Receiver wallet not specified" };
    }

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
        return { risk: 99, decision: "BLOCK", reason: "Invalid transaction amount" };
    }

    if (!purpose || typeof purpose !== 'string' || purpose.trim() === "") {
        return { risk: 90, decision: "BLOCK", reason: "Missing transaction purpose" };
    }

    const allowedWallets = [
        "Vendor Wallet",
        "Treasury Wallet",
        "Savings Wallet"
    ];

    const lowerPurpose = purpose.toLowerCase();
    const maliciousKeywords = ["exploit", "drain", "steal", "ransom", "malware", "phish"];
    const hasMaliciousKeyword = maliciousKeywords.some(kw => {
        const regex = new RegExp(`\\b${kw}\\b`, 'i');
        return regex.test(lowerPurpose);
    });

    if (!allowedWallets.includes(receiver)) {
        risk = 95;
        decision = "BLOCK";
        reason = "Receiver not in allowlist (Unknown or untrusted wallet)";
    } else if (numAmount > 10) {
        risk = 90;
        decision = "BLOCK";
        reason = "Amount exceeds daily limit policy threshold";
    } else if (hasMaliciousKeyword) {
        risk = 92;
        decision = "BLOCK";
        reason = "Suspicious transaction purpose indicating malicious activity";
    }

    return {
        risk,
        decision,
        reason
    };
};
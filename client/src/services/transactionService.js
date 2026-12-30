import axios from "axios";

const API = "/transactions";

export const getTransactions = async () => {
  try {
    const res = await axios.get(API);
    if (res.data) {
      return res.data;
    }
  } catch (err) {
    console.warn("Backend unavailable — using fallback transactions");
  }
  return {
    success: true,
    transactions: [
      { action: "TRANSFER", description: "1.2 ETH sent to Vendor Wallet", txHash: "0x8f3c9e1a2b4d5f6e7a8b9c0d1e2f3a4b5c6d7e8f", createdAt: new Date() },
      { action: "AUTO FREEZE", description: "Suspicious transfer attempt detected to unverified contract", txHash: "0x1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b", createdAt: new Date() },
      { action: "TRANSFER", description: "0.5 ETH sent to Savings Wallet", txHash: "0x9c0d1e2f3a4b5c6d7e8f8f3c9e1a2b4d5f6e7a8b", createdAt: new Date() }
    ]
  };
};
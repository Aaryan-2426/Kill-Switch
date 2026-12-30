import axios from "axios";

const API = "/wallet";

export const getWallet = async () => {
    try {
        const res = await axios.get(API);
        if (res.data) {
            return res.data;
        }
    } catch (err) {
        console.warn("Backend unavailable — using fallback wallet");
    }
    return {
        success: true,
        owner: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92265",
        frozen: false,
        dailyLimit: "10",
        balance: "100"
    };
};
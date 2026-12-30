import axios from "axios";

const API = "/api/wallet";

export const getWallet = async () => {
    const res = await axios.get(API);
    return res.data;
};
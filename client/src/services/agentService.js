import axios from "axios";

const API = "/api/agent";

export const analyzePrompt = async (transaction) => {
    const res = await axios.post(`${API}/analyze`, transaction);
    return res.data;
};
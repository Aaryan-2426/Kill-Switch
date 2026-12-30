import axios from "axios";

export const updateLimit = async (limit) => {
    try {
        const res = await axios.post(
            "/policy/limit",
            { limit }
        );
        if (res.data) return res.data;
    } catch (err) {
        console.warn("Backend unavailable — simulating limit update");
    }
    return { success: true, message: "Policy Updated" };
};
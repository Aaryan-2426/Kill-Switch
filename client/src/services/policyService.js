import axios from "axios";

export const updateLimit = async (limit) => {

    const res = await axios.post(
        "/api/policy/limit",
        { limit }
    );

    return res.data;
};
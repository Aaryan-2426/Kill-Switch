import axios from "axios";

const API = "/api/dashboard";

export const getDashboardStats = async () => {

    const res = await axios.get(API);

    return res.data;

};
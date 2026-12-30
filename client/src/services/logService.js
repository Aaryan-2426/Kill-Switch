import axios from "axios";

const API = "/api/logs";

export const getLogs = async () => {

    const res = await axios.get(API);

    return res.data;

};
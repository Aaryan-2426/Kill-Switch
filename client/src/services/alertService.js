import axios from "axios";

const API = "/api/alerts";

export const getAlerts = async () => {

    const res = await axios.get(API);

    return res.data;

};
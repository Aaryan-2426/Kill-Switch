import axios from "axios";

const API = "/alerts";

export const getAlerts = async () => {

    const res = await axios.get(API);

    return res.data;

};
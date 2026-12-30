import axios from "axios";

const API = "/api/transactions";

export const getTransactions = async () => {
  const res = await axios.get(API);
  return res.data;
};
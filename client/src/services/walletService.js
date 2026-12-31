import api from "./api";

export const getWallet = async () => {
  const res = await api.get("/api/wallet");
  return res.data;
};

export const getHealth = async () => {
  const res = await api.get("/api/health");
  return res.data;
};

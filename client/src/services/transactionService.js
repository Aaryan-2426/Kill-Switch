import api from "./api";

export const getTransactions = async () => {
  const res = await api.get("/api/transactions");
  return res.data;
};

export const getOnChainEvents = async (lookbackBlocks = 5000) => {
  const res = await api.get(
    `/api/transactions/onchain?lookbackBlocks=${encodeURIComponent(lookbackBlocks)}`
  );
  return res.data;
};

export const logVerifiedTransaction = async (txHash, token) => {
  const res = await api.post(
    "/api/transactions",
    { txHash },
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }
  );
  return res.data;
};

import api from "./api";

export const analyzePrompt = async (transaction, { token, idempotencyKey }) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  const res = await api.post("/api/agent/analyze", transaction, { headers });
  return res.data;
};

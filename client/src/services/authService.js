import api from "./api";

export const requestChallenge = async (address) => {
  const res = await api.post("/api/auth/challenge", { address });
  return res.data;
};

export const verifySignature = async ({ address, nonce, signature }) => {
  const res = await api.post("/api/auth/verify", {
    address,
    nonce,
    signature,
  });
  return res.data;
};

export const getSession = async (token) => {
  const res = await api.get("/api/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data;
};

export const logoutSession = async (token) => {
  const res = await api.post(
    "/api/auth/logout",
    {},
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return res.data;
};

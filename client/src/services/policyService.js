import api from "./api";

export const getPolicy = async () => {
  const res = await api.get("/api/policy");
  return res.data;
};

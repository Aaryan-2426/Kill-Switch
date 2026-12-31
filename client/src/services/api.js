import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "",
});

export function getApiErrorMessage(err, fallback = "Request failed") {
  return (
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

export default api;

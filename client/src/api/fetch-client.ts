import axios from "axios";
import { currentToken, expireToken } from "@/stores/auth";

const fetchClient = axios.create({ baseURL: "/api/v1", timeout: 30000 });
fetchClient.interceptors.request.use((config) => {
  const token = currentToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
fetchClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const authorization = error.config?.headers.Authorization;
      if (typeof authorization === "string")
        expireToken(authorization.slice(7));
    }
    return Promise.reject(error);
  },
);
export default fetchClient;

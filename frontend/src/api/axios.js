import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  timeout: 60000,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("hrms_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const token = localStorage.getItem("hrms_token");
    const requestUrl = error.config?.url || "";

    if (status === 401 && token && !requestUrl.endsWith("/auth/login")) {
      localStorage.removeItem("hrms_token");
      localStorage.removeItem("hrms_user");
      window.location.assign("/login");
    }

    return Promise.reject(error);
  }
);

export default api;

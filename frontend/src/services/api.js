/**
 * Prāna Health — API (access in sessionStorage; refresh HttpOnly cookie on /api/v1/auth)
 */
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";
const api = axios.create({
  baseURL: `${API_BASE}/api/v1`,
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

const TK = "prana_access";
const UK = "prana_user";

export const tokens = {
  get: () => sessionStorage.getItem(TK),
  getUser: () => {
    try {
      return JSON.parse(sessionStorage.getItem(UK) || "null");
    } catch {
      return null;
    }
  },
  set: (access, user) => {
    if (access) sessionStorage.setItem(TK, access);
    else sessionStorage.removeItem(TK);
    if (user != null) sessionStorage.setItem(UK, JSON.stringify(user));
    else sessionStorage.removeItem(UK);
  },
  clear: () => {
    sessionStorage.removeItem(TK);
    sessionStorage.removeItem(UK);
    try {
      localStorage.removeItem("prana_token");
      localStorage.removeItem("prana_refresh");
      localStorage.removeItem("prana_user");
    } catch {
      /* ignore */
    }
  },
};

api.interceptors.request.use((c) => {
  const t = tokens.get();
  if (t) c.headers.Authorization = `Bearer ${t}`;
  return c;
});

let refreshing = false;
const queue = [];

export async function refreshSession() {
  const { data } = await axios.post(`${API_BASE}/api/v1/auth/refresh`, null, {
    withCredentials: true,
    timeout: 30000,
    headers: { "Content-Type": "application/json" },
  });
  tokens.set(data.access_token, data.user);
  return data.access_token;
}

api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const req = err.config;
    if (err.response?.status === 401 && !req._retry) {
      if (refreshing) {
        return new Promise((res, rej) => queue.push({ res, rej })).then((t) => {
          req.headers.Authorization = `Bearer ${t}`;
          return api(req);
        });
      }
      req._retry = true;
      refreshing = true;
      try {
        const access = await refreshSession();
        queue.forEach((p) => p.res(access));
        queue.length = 0;
        req.headers.Authorization = `Bearer ${access}`;
        return api(req);
      } catch (e) {
        queue.forEach((p) => p.rej(e));
        queue.length = 0;
        tokens.clear();
        window.location.href = "/auth";
        return Promise.reject(e);
      } finally {
        refreshing = false;
      }
    }
    return Promise.reject(err);
  }
);

export const authAPI = {
  register: (d) => api.post("/auth/register", d),
  login: (d) => api.post("/auth/login", d),
  logout: () => api.post("/auth/logout"),
  me: () => api.get("/auth/me"),
  updateMe: (d) => api.patch("/auth/me", d),
};

export const subAPI = {
  create: (d) => api.post("/subscriptions/razorpay", d),
  active: () => api.get("/subscriptions/active"),
  latest: () => api.get("/subscriptions/latest"),
  cancel: (id) => api.post(`/subscriptions/${id}/cancel`),
};

export const orderAPI = {
  create: (d) => api.post("/orders", d),
  list: (p) => api.get("/orders", { params: p }),
  get: (id) => api.get(`/orders/${id}`),
  updateStatus: (id, d) => api.patch(`/orders/${id}/status`, d),
};

export const labAPI = {
  nearby: (d) => api.post("/labs/nearby", d),
  me: () => api.get("/labs/me"),
  updateMe: (d) => api.patch("/labs/me", d),
  stats: () => api.get("/labs/stats"),
};

export const reportAPI = {
  upload: (orderId, file) => {
    const fd = new FormData();
    fd.append("file", file);
    return api.post(`/reports/upload/${orderId}`, fd, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120000,
    });
  },
  latest: () => api.get("/reports/latest"),
  list: () => api.get("/reports"),
  get: (id) => api.get(`/reports/${id}`),
  summary: (id) => api.get(`/reports/${id}/summary`),
};

export const adminAPI = {
  createLab: (d) => api.post("/admin/labs", d),
  setLabBookingFee: (labId, booking_lab_fee_inr) =>
    api.patch(`/admin/labs/${labId}/booking-fee`, { booking_lab_fee_inr }),
  setUserRole: (userId, role) => api.patch(`/admin/users/${userId}/role`, { role }),
  orders: () => api.get("/admin/orders"),
  reports: () => api.get("/admin/reports"),
  audit: () => api.get("/admin/audit"),
};

export const configAPI = {
  get: () => api.get("/config"),
  health: () => axios.get(`${API_BASE}/api/health`),
};

export default api;

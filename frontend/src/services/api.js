/**
 * Prāna Health — API Service (matches lean backend exactly)
 */
import axios from "axios";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";
const api = axios.create({ baseURL: `${API_BASE}/api/v1`, timeout: 30000, headers: { "Content-Type": "application/json" } });

const TK = "prana_token", RK = "prana_refresh", UK = "prana_user";
export const tokens = {
  get: () => localStorage.getItem(TK),
  getRefresh: () => localStorage.getItem(RK),
  getUser: () => { try { return JSON.parse(localStorage.getItem(UK)); } catch { return null; } },
  set: (a, r, u) => { localStorage.setItem(TK, a); localStorage.setItem(RK, r); localStorage.setItem(UK, JSON.stringify(u)); },
  clear: () => { [TK, RK, UK].forEach(k => localStorage.removeItem(k)); },
};

api.interceptors.request.use(c => { const t = tokens.get(); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });

let refreshing = false, queue = [];
api.interceptors.response.use(r => r, async err => {
  const req = err.config;
  if (err.response?.status === 401 && !req._retry) {
    if (refreshing) return new Promise((res, rej) => queue.push({ res, rej })).then(t => { req.headers.Authorization = `Bearer ${t}`; return api(req); });
    req._retry = true; refreshing = true;
    try {
      const rt = tokens.getRefresh(); if (!rt) throw new Error();
      const { data } = await axios.post(`${API_BASE}/api/v1/auth/refresh`, null, { params: { refresh_token: rt } });
      tokens.set(data.access_token, data.refresh_token, data.user);
      queue.forEach(p => p.res(data.access_token)); queue = [];
      req.headers.Authorization = `Bearer ${data.access_token}`; return api(req);
    } catch (e) { queue.forEach(p => p.rej(e)); queue = []; tokens.clear(); window.location.href = "/auth"; return Promise.reject(e); }
    finally { refreshing = false; }
  }
  return Promise.reject(err);
});

export const authAPI = {
  register: d => api.post("/auth/register", d),
  login: d => api.post("/auth/login", d),
  me: () => api.get("/auth/me"),
  updateMe: d => api.patch("/auth/me", d),
};
export const subAPI = {
  create: d => api.post("/subscriptions/razorpay", d),
  active: () => api.get("/subscriptions/active"),
  latest: () => api.get("/subscriptions/latest"),
  cancel: id => api.post(`/subscriptions/${id}/cancel`),
};
export const orderAPI = {
  create: d => api.post("/orders", d),
  list: p => api.get("/orders", { params: p }),
  get: id => api.get(`/orders/${id}`),
  updateStatus: (id, d) => api.patch(`/orders/${id}/status`, d),
};
export const labAPI = {
  nearby: d => api.post("/labs/nearby", d),
  me: () => api.get("/labs/me"),
  updateMe: d => api.patch("/labs/me", d),
  stats: () => api.get("/labs/stats"),
};
export const reportAPI = {
  upload: (orderId, file) => { const fd = new FormData(); fd.append("file", file); return api.post(`/reports/upload/${orderId}`, fd, { headers: { "Content-Type": "multipart/form-data" }, timeout: 120000 }); },
  latest: () => api.get("/reports/latest"),
  list: () => api.get("/reports"),
  get: id => api.get(`/reports/${id}`),
  summary: id => api.get(`/reports/${id}/summary`),
};
export const configAPI = { get: () => api.get("/config"), health: () => axios.get(`${API_BASE}/api/health`) };
export default api;

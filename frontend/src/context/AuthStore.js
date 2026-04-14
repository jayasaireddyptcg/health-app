import { create } from "zustand";
import { authAPI, subAPI, tokens } from "../services/api";

function initialSubscriptionLoading() {
  if (!tokens.get()) return false;
  const u = tokens.getUser();
  return !!(u && u.role !== "lab");
}

let subscriptionInflight = null;

const useAuthStore = create((set, get) => ({
  user: tokens.getUser(),
  isAuthenticated: !!tokens.get(),
  loading: false,
  error: null,
  subscription: null,
  subscriptionLoading: initialSubscriptionLoading(),

  register: async (data) => {
    set({ loading: true, error: null });
    try {
      const { data: res } = await authAPI.register(data);
      tokens.set(res.access_token, res.refresh_token, res.user);
      set({
        user: res.user,
        isAuthenticated: true,
        loading: false,
        subscription: null,
        subscriptionLoading: false,
      });
      return res.user;
    } catch (err) {
      const msg = err.response?.data?.detail || "Registration failed";
      set({ error: msg, loading: false });
      throw new Error(msg);
    }
  },

  login: async (email, password) => {
    set({ loading: true, error: null });
    try {
      const { data: res } = await authAPI.login({ email, password });
      tokens.set(res.access_token, res.refresh_token, res.user);
      set({
        user: res.user,
        isAuthenticated: true,
        loading: false,
        subscription: null,
        subscriptionLoading: res.user?.role !== "lab",
      });
      return res.user;
    } catch (err) {
      const msg = err.response?.data?.detail || "Invalid credentials";
      set({ error: msg, loading: false });
      throw new Error(msg);
    }
  },

  logout: () => {
    subscriptionInflight = null;
    tokens.clear();
    set({
      user: null,
      isAuthenticated: false,
      subscription: null,
      subscriptionLoading: false,
    });
  },

  fetchSubscription: async () => {
    if (subscriptionInflight) return subscriptionInflight;
    set({ subscriptionLoading: true });
    subscriptionInflight = (async () => {
      try {
        const { data } = await subAPI.latest();
        set({ subscription: data, subscriptionLoading: false });
        return data;
      } catch {
        set({ subscription: null, subscriptionLoading: false });
        return null;
      } finally {
        subscriptionInflight = null;
      }
    })();
    return subscriptionInflight;
  },

  clearError: () => set({ error: null }),

  setUser: (u) => set({ user: u }),
}));

export default useAuthStore;

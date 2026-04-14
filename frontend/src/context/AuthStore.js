import { create } from "zustand";
import { authAPI, subAPI, tokens, refreshSession } from "../services/api";
import { clearAppConfigCache } from "../services/appConfig";

/** Dedupe concurrent hydrate (React StrictMode double-invoke). */
let hydrateInflight = null;

function initialSubscriptionLoading() {
  if (!tokens.get()) return false;
  const u = tokens.getUser();
  return !!(u && u.role === "patient");
}

let subscriptionInflight = null;

const useAuthStore = create((set, get) => ({
  user: tokens.getUser(),
  isAuthenticated: !!tokens.get(),
  loading: false,
  error: null,
  subscription: null,
  subscriptionLoading: initialSubscriptionLoading(),

  /** Restore access from HttpOnly refresh cookie (new tab / expired access). */
  hydrateSession: async () => {
    if (tokens.get()) {
      set({ isAuthenticated: true, user: tokens.getUser() });
      return true;
    }
    if (hydrateInflight) return hydrateInflight;
    hydrateInflight = (async () => {
      try {
        await refreshSession();
        set({ isAuthenticated: true, user: tokens.getUser() });
        return true;
      } catch {
        tokens.clear();
        set({ user: null, isAuthenticated: false });
        return false;
      } finally {
        hydrateInflight = null;
      }
    })();
    return hydrateInflight;
  },

  register: async (data) => {
    set({ loading: true, error: null });
    try {
      const { data: res } = await authAPI.register(data);
      tokens.set(res.access_token, res.user);
      set({
        user: res.user,
        isAuthenticated: true,
        loading: false,
        subscription: null,
        subscriptionLoading: res.user?.role === "patient",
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
      tokens.set(res.access_token, res.user);
      set({
        user: res.user,
        isAuthenticated: true,
        loading: false,
        subscription: null,
        subscriptionLoading: res.user?.role === "patient",
      });
      return res.user;
    } catch (err) {
      const msg = err.response?.data?.detail || "Invalid credentials";
      set({ error: msg, loading: false });
      throw new Error(msg);
    }
  },

  logout: async () => {
    subscriptionInflight = null;
    try {
      await authAPI.logout();
    } catch {
      /* still clear client */
    }
    tokens.clear();
    clearAppConfigCache();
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

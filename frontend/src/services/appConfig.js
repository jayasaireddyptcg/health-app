import { configAPI } from "./api";

let cached = null;
let inflight = null;

/**
 * Single-flight fetch of public app config (plans, cities, Razorpay key id).
 * Safe to call before login — endpoint does not require auth.
 */
export async function getAppConfig() {
  if (cached) return cached;
  if (!inflight) {
    inflight = configAPI
      .get()
      .then((res) => {
        cached = res.data;
        inflight = null;
        return cached;
      })
      .catch((e) => {
        inflight = null;
        throw e;
      });
  }
  return inflight;
}

export function clearAppConfigCache() {
  cached = null;
}

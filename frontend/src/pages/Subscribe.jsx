import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useAuthStore from "../context/AuthStore";
import { getAppConfig } from "../services/appConfig";
import { subAPI } from "../services/api";
import { C, Button, PageSpinner } from "../components/Shared";
import { Check, RefreshCw } from "lucide-react";

const PLAN_LABELS = {
  annual: "Annual",
  biannual: "Bi-annual",
};

function loadRazorpayCheckoutScript() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(true);
    const existing = document.querySelector('script[data-razorpay="checkout"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => reject(new Error("Failed to load Razorpay")));
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.razorpay = "checkout";
    script.onload = () => resolve(true);
    script.onerror = () => reject(new Error("Failed to load Razorpay"));
    document.body.appendChild(script);
  });
}

function formatPlanRows(plans) {
  if (!plans || typeof plans !== "object") return [];
  return Object.entries(plans).map(([id, meta]) => ({
    id,
    label: PLAN_LABELS[id] || id.replace(/_/g, " "),
    amount: meta?.amount,
    draws: meta?.draws,
    highlight: (meta?.draws || 0) > 1,
  }));
}

export default function Subscribe() {
  const nav = useNavigate();
  const { fetchSubscription, user } = useAuthStore();
  const [plan, setPlan] = useState("annual");
  const [config, setConfig] = useState(null);
  const [configErr, setConfigErr] = useState(null);
  const [cfgLoading, setCfgLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setCfgLoading(true);
      setConfigErr(null);
      try {
        const cfg = await getAppConfig();
        if (!cancelled) {
          setConfig(cfg);
          const ids = Object.keys(cfg.plans || {});
          if (ids.length) setPlan((p) => (ids.includes(p) ? p : ids[0]));
        }
      } catch {
        if (!cancelled) setConfigErr("Unable to load plans. Check your connection.");
      } finally {
        if (!cancelled) setCfgLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await fetchSubscription();
      if (cancelled) return;
      const s = useAuthStore.getState().subscription;
      if (s?.status === "active") nav("/dashboard", { replace: true });
    })();
    return () => { cancelled = true; };
  }, [nav, fetchSubscription]);

  const planRows = formatPlanRows(config?.plans);

  const pollForActiveSubscription = async () => {
    const maxAttempts = 30;
    const intervalMs = 2000;
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const latest = await subAPI.latest();
        const status = latest?.data?.status;

        if (status === "active") {
          await fetchSubscription();
          nav("/dashboard");
          return true;
        }

        if (status === "failed" || status === "cancelled") {
          setError(status === "failed" ? "Payment failed. Please try again." : "Subscription cancelled.");
          setLoading(false);
          return false;
        }
      } catch {
        // Subscription might not exist yet in DB; keep polling.
      }
      // eslint-disable-next-line no-await-in-loop
      await new Promise(r => setTimeout(r, intervalMs));
    }
    setError("Payment successful, but subscription is still activating. Please try again in a minute.");
    return false;
  };

  const startCheckout = async () => {
    setLoading(true);
    setError(null);
    try {
      let cfg = config;
      if (!cfg) cfg = await getAppConfig();

      const res = await subAPI.create({ plan });
      const {
        razorpay_key_id,
        razorpay_subscription_id,
        prefill,
      } = res.data || {};

      const keyId = razorpay_key_id || cfg?.razorpay_key;
      if (!keyId || !razorpay_subscription_id) {
        throw new Error("Missing Razorpay subscription information");
      }

      await loadRazorpayCheckoutScript();

      const options = {
        key: keyId,
        subscription_id: razorpay_subscription_id,
        name: "Prāna Health",
        description: "Subscription authorization",
        prefill: {
          name: prefill?.name || "",
          email: prefill?.email || "",
          contact: prefill?.contact || "",
        },
        theme: { color: C.teal },
        handler: async function () {
          setLoading(true);
          await pollForActiveSubscription();
          setLoading(false);
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (resp) {
        setError(resp?.error?.description || "Payment failed");
        setLoading(false);
      });
      rzp.open();
    } catch (e) {
      setError(e.response?.data?.detail || e.message || "Failed");
      setLoading(false);
    }
  };

  if (cfgLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6 py-20" style={{ background: C.bg }}>
        <PageSpinner label="Loading plans…" />
      </div>
    );
  }

  if (configErr || !planRows.length) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6 py-20" style={{ background: C.bg }}>
        <div className="w-full max-w-lg bg-white rounded-3xl p-10 border text-center" style={{ borderColor: C.border }}>
          <p className="text-sm mb-4" style={{ color: C.textSec }}>{configErr || "No plans are configured."}</p>
          <Button type="button" variant="outline" onClick={() => window.location.reload()} className="inline-flex gap-2">
            <RefreshCw className="w-4 h-4" /> Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-20" style={{ background: C.bg }}>
      <div className="w-full max-w-lg bg-white rounded-3xl p-10 border" style={{ borderColor: C.border }}>
        <h2 className="font-display text-3xl font-semibold text-center mb-1.5">Choose your <span style={{ color: C.teal }}>plan</span></h2>
        <p className="text-sm text-center mb-6" style={{ color: C.textSec }}>Unlock 105+ biomarker analysis with AI-powered insights</p>
        {user?.in_trial && (
          <div className="mb-5 p-3 rounded-xl text-sm text-center" style={{ background: "rgba(10,147,150,0.08)", color: C.textSec, border: "1px solid rgba(10,147,150,0.15)" }}>
            You&apos;re in your <strong>free trial</strong> — full access to reports and insights. Subscribe anytime to stay covered after trial ends.
          </div>
        )}
        {error && <div className="mb-4 p-3 rounded-xl text-sm text-red-700 bg-red-50 border border-red-100">{error}</div>}
        <div className="flex flex-col gap-2.5 mb-6">
          {planRows.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => setPlan(pl.id)}
              className="flex justify-between items-center p-5 rounded-2xl cursor-pointer transition-all text-left w-full"
              style={{ background: plan === pl.id ? "rgba(10,147,150,0.04)" : C.card, border: `2px solid ${plan === pl.id ? C.teal : C.border}` }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center" style={{ borderColor: plan === pl.id ? C.teal : C.border }}>
                  {plan === pl.id && <div className="w-2.5 h-2.5 rounded-full" style={{ background: C.teal }} />}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold flex items-center gap-2 flex-wrap">
                    {pl.label}
                    {pl.highlight && (
                      <span className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full font-bold" style={{ background: "rgba(16,185,129,0.12)", color: C.emerald }}>Best value</span>
                    )}
                  </div>
                  <div className="text-sm" style={{ color: C.textMut }}>
                    {pl.draws === 1 ? "1 comprehensive blood draw" : `${pl.draws} draws · trend tracking`}
                  </div>
                </div>
              </div>
              <div className="font-mono text-lg font-bold shrink-0 ml-2" style={{ color: C.teal }}>
                ₹{Number(pl.amount || 0).toLocaleString("en-IN")}/yr
              </div>
            </button>
          ))}
        </div>
        <div className="p-4 rounded-2xl mb-6" style={{ background: "rgba(16,185,129,0.04)", border: "1px solid rgba(16,185,129,0.1)" }}>
          <div className="text-sm font-bold mb-1.5 flex items-center gap-2" style={{ color: C.emerald }}>
            <Check className="w-4 h-4 shrink-0" /> What&apos;s included
          </div>
          <div className="text-sm leading-relaxed" style={{ color: C.textSec }}>Blood draw at partner lab or home · 105+ biomarkers · AI analysis · Health score and bio-age · Personalized plan · Concierge support</div>
        </div>
        <Button type="button" onClick={startCheckout} className="w-full !rounded-xl !text-base" disabled={loading}>
          {loading ? "Processing…" : "Subscribe and continue"}
        </Button>
        <p className="text-center mt-3 text-xs" style={{ color: C.textMut }}>Razorpay · UPI accepted · Cancel anytime</p>
      </div>
    </div>
  );
}

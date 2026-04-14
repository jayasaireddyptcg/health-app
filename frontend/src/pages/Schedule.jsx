import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useAuthStore from "../context/AuthStore";
import { labAPI, orderAPI } from "../services/api";
import { getAppConfig } from "../services/appConfig";
import { C, Card, Button, Input, Select, PageSpinner } from "../components/Shared";
import { useLoadScript } from "@react-google-maps/api";
import { MapPin, Home, Building2, CircleCheck } from "lucide-react";

const GOOGLE_LIBRARIES = ["places"];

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

export default function Schedule() {
  const nav = useNavigate();
  const { user, fetchSubscription } = useAuthStore();

  useEffect(() => {
    void fetchSubscription();
  }, [fetchSubscription]);

  const [drawType, setDraw] = useState("lab_visit");
  const [labs, setLabs] = useState([]);
  const [detecting, setDet] = useState(false);
  const [selLab, setSelLab] = useState(null);
  const [form, setF] = useState({ preferred_date: "", preferred_time: "", address: "", pincode: "", notes: "" });
  const [submitting, setSub] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setErr] = useState(null);
  const [platformFee, setPlatformFee] = useState(199);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [checkout, setCheckout] = useState(null);
  const [paying, setPaying] = useState(false);

  const uf = (k, v) => setF({ ...form, [k]: v });
  const [userCoords, setUserCoords] = useState({ lat: null, lng: null });

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "",
    libraries: GOOGLE_LIBRARIES,
  });

  useEffect(() => {
    let c = false;
    (async () => {
      try {
        const cfg = await getAppConfig();
        if (!c && cfg?.booking_platform_fee_inr != null) {
          setPlatformFee(Number(cfg.booking_platform_fee_inr));
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      c = true;
    };
  }, []);

  const geocodePincode = async (pincode) => {
    if (!isLoaded) throw new Error("Loading Google Maps…");
    if (!pincode) throw new Error("Enter a pincode first.");
    if (!window.google?.maps?.Geocoder) throw new Error("Google Geocoder not available.");

    const geocoder = new window.google.maps.Geocoder();
    const results = await new Promise((resolve, reject) => {
      geocoder.geocode({ address: String(pincode) }, (res, status) => {
        if (status !== "OK" || !res || res.length === 0) return reject(new Error("Failed to geocode pincode"));
        return resolve(res);
      });
    });

    const loc = results[0].geometry.location;
    const lat = loc.lat();
    const lng = loc.lng();
    setUserCoords({ lat, lng });
    return { lat, lng };
  };

  const detect = () => {
    setDet(true);
    setErr(null);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            setUserCoords({ lat, lng });
            const r = await labAPI.nearby({ lat, lng, radius_km: 15 });
            setLabs(r.data || []);
          } catch {
            setErr("Failed to find labs. Try entering pincode.");
          } finally {
            setDet(false);
          }
        },
        () => {
          setDet(false);
          setErr("Geolocation failed. Use pincode to find labs.");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setDet(false);
      setErr("Geolocation not supported.");
    }
  };

  const findLabsFromPincode = async () => {
    setDet(true);
    setErr(null);
    try {
      const { lat, lng } = await geocodePincode(form.pincode);
      const r = await labAPI.nearby({ lat, lng, radius_km: 15 });
      setLabs(r.data || []);
    } catch (e) {
      setErr(e?.message || "Failed to find labs from pincode.");
    } finally {
      setDet(false);
    }
  };

  const pollOrderPaid = async (orderId) => {
    const max = 30;
    const intervalMs = 2000;
    for (let i = 0; i < max; i += 1) {
      try {
        const { data } = await orderAPI.get(orderId);
        if (data.payment_status === "paid") return true;
      } catch {
        /* retry */
      }
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    return false;
  };

  const openBookingCheckout = async (order, co) => {
    setPaying(true);
    setErr(null);
    try {
      const cfg = await getAppConfig();
      const keyId = co.razorpay_key_id || cfg?.razorpay_key;
      if (!keyId || !co.order_id) throw new Error("Missing Razorpay checkout data");
      await loadRazorpayCheckoutScript();
      const options = {
        key: keyId,
        amount: co.amount,
        currency: co.currency || "INR",
        order_id: co.order_id,
        name: "Prāna Health",
        description: "Test booking — platform fee + lab fee",
        prefill: co.prefill || {},
        theme: { color: C.teal },
        handler: async () => {
          setPaying(true);
          const ok = await pollOrderPaid(order.id);
          setPaying(false);
          if (ok) {
            setCheckout(null);
            setPendingOrder(null);
            setDone(true);
          } else {
            setErr("Payment recorded slowly — refresh Orders or try again in a minute.");
          }
        },
      };
      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (resp) => {
        setErr(resp?.error?.description || "Payment failed");
        setPaying(false);
      });
      rzp.open();
    } catch (e) {
      setErr(e?.message || "Checkout failed");
    } finally {
      setPaying(false);
    }
  };

  const submit = async () => {
    if (!form.preferred_date || !form.preferred_time) {
      setErr("Select date and time.");
      return;
    }
    if (!selLab?.id) {
      setErr("Select a lab from the list.");
      return;
    }
    setSub(true);
    setErr(null);
    try {
      const { data } = await orderAPI.create({
        draw_type: drawType,
        preferred_date: form.preferred_date,
        preferred_time: form.preferred_time,
        lab_id: selLab.id,
        address: form.address,
        pincode: form.pincode,
        city: user?.city,
        notes: form.notes,
        lat: userCoords.lat ?? undefined,
        lng: userCoords.lng ?? undefined,
      });
      setPendingOrder(data);
      if (data.checkout) {
        setCheckout(data.checkout);
      } else {
        setDone(true);
      }
    } catch (e) {
      setErr(e.response?.data?.detail || "Could not create booking.");
    } finally {
      setSub(false);
    }
  };

  const labFee = selLab ? Number(selLab.booking_lab_fee_inr || 0) : 0;
  const homeExtra = drawType === "home_collection" ? 199 : 0;
  const estTotal = platformFee + labFee + homeExtra;

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6 py-20" style={{ background: C.bg }}>
        <Card className="max-w-md p-12 text-center !rounded-3xl" hover={false}>
          <div className="w-14 h-14 rounded-full mx-auto mb-5 flex items-center justify-center" style={{ background: "rgba(16,185,129,0.1)" }}>
            <CircleCheck className="w-8 h-8" style={{ color: C.emerald }} />
          </div>
          <h2 className="font-display text-3xl font-semibold mb-3">Booking confirmed</h2>
          <p className="text-[15px] leading-relaxed mb-2" style={{ color: C.textSec }}>
            We&apos;ll confirm within 4 hours via SMS and email.
          </p>
          {selLab && (
            <p className="text-sm font-semibold" style={{ color: C.teal }}>
              Lab: {selLab.name}
            </p>
          )}
          <Button type="button" onClick={() => nav("/dashboard")} className="mt-8">
            Back to dashboard
          </Button>
        </Card>
      </div>
    );
  }

  if (checkout && pendingOrder) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6 py-20" style={{ background: C.bg }}>
        <Card className="max-w-md p-10 text-center !rounded-3xl" hover={false}>
          <h2 className="font-display text-2xl font-semibold mb-3">Complete payment</h2>
          <p className="text-sm mb-6" style={{ color: C.textSec }}>
            Order {pendingOrder.order_no}: platform ₹{pendingOrder.platform_fee_inr} + lab ₹{pendingOrder.lab_fee_inr}
            {pendingOrder.home_fee ? ` + home ₹${pendingOrder.home_fee}` : ""}
          </p>
          {error && <div className="mb-4 p-3 rounded-xl text-sm text-red-700 bg-red-50 border border-red-100">{error}</div>}
          <Button type="button" className="w-full !rounded-xl" disabled={paying} onClick={() => void openBookingCheckout(pendingOrder, checkout)}>
            {paying ? "Opening…" : "Pay with Razorpay"}
          </Button>
          <button type="button" className="mt-4 text-sm w-full font-medium" style={{ color: C.textMut }} onClick={() => nav("/orders")}>
            View order status
          </button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: C.bg }}>
      <div className="max-w-[740px] mx-auto px-6 pb-12">
        <h1 className="font-display text-3xl font-semibold mb-1.5">
          Schedule your <span style={{ color: C.teal }}>blood draw</span>
        </h1>
        <p className="text-[15px] mb-7" style={{ color: C.textSec }}>
          Pay platform + lab fees at checkout (Razorpay when configured). No subscription required to book.
        </p>
        {error && <div className="mb-4 p-3 rounded-xl text-sm text-red-700 bg-red-50 border border-red-100">{error}</div>}

        <div className="flex gap-2.5 mb-6">
          {[
            { id: "lab_visit", label: "Visit lab", Icon: Building2 },
            { id: "home_collection", label: "Home collection (+₹199)", Icon: Home },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setDraw(id)}
              className="flex-1 py-4 rounded-2xl text-[15px] font-semibold border-2 transition-all inline-flex items-center justify-center gap-2"
              style={{
                background: drawType === id ? "rgba(10,147,150,0.06)" : C.card,
                borderColor: drawType === id ? C.teal : C.border,
                color: drawType === id ? C.teal : C.textSec,
              }}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden />
              {label}
            </button>
          ))}
        </div>

        <Card className="p-6 mb-6 !rounded-2xl" hover={false}>
          <div className="flex justify-between items-center mb-4 gap-3 flex-wrap">
            <h3 className="font-semibold inline-flex items-center gap-2">
              <MapPin className="w-4 h-4" style={{ color: C.teal }} aria-hidden />
              Nearby partner labs
            </h3>
            <div className="flex gap-3 flex-wrap justify-end">
              <Button type="button" size="sm" onClick={detect} disabled={detecting}>
                {detecting ? "Finding…" : "Detect location"}
              </Button>
              <Button type="button" size="sm" onClick={findLabsFromPincode} disabled={detecting}>
                {detecting ? "Searching…" : "Find by pincode"}
              </Button>
            </div>
          </div>
          {labs.length > 0 ? (
            labs.map((lab, i) => {
              const picked = selLab?.id && lab.id && selLab.id === lab.id;
              return (
              <button
                key={lab.id || i}
                type="button"
                onClick={() => setSelLab(lab)}
                className="flex justify-between items-center p-4 rounded-2xl cursor-pointer mb-2 transition-all w-full text-left"
                style={{
                  background: picked ? "rgba(10,147,150,0.04)" : C.card,
                  border: `1.5px solid ${picked ? C.teal : C.border}`,
                }}
              >
                <div>
                  <div className="font-semibold">{lab.name}</div>
                  <div className="text-sm" style={{ color: C.textMut }}>
                    {lab.address}
                  </div>
                  <div className="text-xs mt-1" style={{ color: C.textSec }}>
                    Lab fee ₹{Number(lab.booking_lab_fee_inr || 0).toLocaleString("en-IN")} · Platform ₹{platformFee}
                  </div>
                </div>
                {lab.distance_km != null && (
                  <div className="font-mono text-[15px] font-bold shrink-0" style={{ color: C.teal }}>
                    {lab.distance_km} km
                  </div>
                )}
              </button>
            );
            })
          ) : (
            <p className="text-center py-8 text-sm" style={{ color: C.textMut }}>
              Use detect location or pincode to find labs.
            </p>
          )}
        </Card>

        <Card className="p-7 !rounded-2xl" hover={false}>
          <h3 className="font-semibold mb-5">Booking details</h3>
          {selLab && (
            <div className="mb-4 p-3 rounded-xl text-sm" style={{ background: "rgba(10,147,150,0.06)", color: C.textSec }}>
              Estimated total (excl. taxes as configured):{" "}
              <span className="font-bold" style={{ color: C.teal }}>
                ₹{estTotal.toLocaleString("en-IN")}
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Date" type="date" value={form.preferred_date} onChange={(e) => uf("preferred_date", e.target.value)} />
            <Select label="Time slot" value={form.preferred_time} onChange={(e) => uf("preferred_time", e.target.value)}>
              <option value="">Select</option>
              <option value="7:00-8:00 AM">7:00–8:00 AM (fasting)</option>
              <option value="8:00-9:00 AM">8:00–9:00 AM (fasting)</option>
              <option value="9:00-10:00 AM">9:00–10:00 AM</option>
              <option value="10:00-11:00 AM">10:00–11:00 AM</option>
            </Select>
          </div>
          {drawType === "home_collection" && (
            <div className="mt-3">
              <label className="block text-sm font-semibold mb-1.5" style={{ color: C.textMut }}>
                Address
              </label>
              <textarea
                className="w-full px-4 py-3 border-[1.5px] rounded-xl text-sm outline-none resize-y min-h-[80px]"
                style={{ borderColor: C.border }}
                placeholder="Full address"
                value={form.address}
                onChange={(e) => uf("address", e.target.value)}
              />
            </div>
          )}
          <Input label="Pincode" placeholder="e.g. 400001" value={form.pincode} onChange={(e) => uf("pincode", e.target.value)} className="mt-3" />
          <div className="mt-3">
            <label className="block text-sm font-semibold mb-1.5" style={{ color: C.textMut }}>
              Notes
            </label>
            <textarea
              className="w-full px-4 py-3 border-[1.5px] rounded-xl text-sm outline-none resize-y min-h-[60px]"
              style={{ borderColor: C.border }}
              placeholder="Medications, allergies…"
              value={form.notes}
              onChange={(e) => uf("notes", e.target.value)}
            />
          </div>
          <div className="mt-5 p-4 rounded-2xl" style={{ background: "rgba(10,147,150,0.04)", border: "1px solid rgba(10,147,150,0.1)" }}>
            <div className="text-sm font-bold mb-1" style={{ color: C.teal }}>
              Preparation
            </div>
            <div className="text-sm mt-1.5 leading-relaxed" style={{ color: C.textSec }}>
              Fast 10–12 hrs · Drink water · Avoid alcohol 24 hrs · Loose sleeves · Carry ID
            </div>
          </div>
          <Button type="button" onClick={() => void submit()} className="w-full mt-6 !rounded-xl !text-base" disabled={submitting}>
            {submitting ? "Submitting…" : "Continue to payment"}
          </Button>
        </Card>
      </div>
    </div>
  );
}

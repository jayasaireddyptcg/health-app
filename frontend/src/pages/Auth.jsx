import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useAuthStore from "../context/AuthStore";
import { getAppConfig } from "../services/appConfig";
import { C, Logo, Button, Input, Select, PageSpinner } from "../components/Shared";
import PlacesAutocomplete from "../components/PlacesAutocomplete";

export default function Auth() {
  const nav = useNavigate();
  const { register, login, loading, error, clearError, fetchSubscription } = useAuthStore();
  const [mode, setMode] = useState("signup");
  const [utype, setUtype] = useState("patient");
  const [localError, setLocalError] = useState(null);
  const [cities, setCities] = useState([]);
  const [configLoading, setConfigLoading] = useState(true);
  const [configError, setConfigError] = useState(null);
  const [f, sF] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    city: "",
    lab_name: "",
    license_no: "",
    place_id: "",
    address: "",
    lat: null,
    lng: null,
  });
  const u = (k, v) => { clearError(); setLocalError(null); sF({ ...f, [k]: v }); };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setConfigLoading(true);
      setConfigError(null);
      try {
        const cfg = await getAppConfig();
        if (!cancelled) setCities(cfg.cities || []);
      } catch {
        if (!cancelled) setConfigError("Could not load signup options. Check your connection.");
      } finally {
        if (!cancelled) setConfigLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    try {
      if (mode === "login") {
        const user = await login(f.email, f.password);
        if (user.role === "lab") {
          nav("/lab");
          return;
        }
        await fetchSubscription();
        const sub = useAuthStore.getState().subscription;
        if (!sub || sub.status !== "active") nav("/subscribe");
        else nav("/dashboard");
      } else {
        if (utype === "lab") {
          if (f.lat === null || f.lng === null || !(f.address || f.place_id)) {
            setLocalError("Please select your lab location from Google Maps.");
            return;
          }
        }
        const payload = {
          ...f,
          role: utype,
          phone: f.phone?.trim() || null,
          city: f.city?.trim() || null,
          lab_name: utype === "lab" ? (f.lab_name?.trim() || null) : null,
          license_no: utype === "lab" ? (f.license_no?.trim() || null) : null,
          place_id: utype === "lab" ? (f.place_id?.trim() || null) : null,
          address: utype === "lab" ? (f.address?.trim() || null) : null,
          lat: utype === "lab" ? (Number.isFinite(f.lat) ? f.lat : null) : null,
          lng: utype === "lab" ? (Number.isFinite(f.lng) ? f.lng : null) : null,
        };
        const user = await register(payload);
        nav(user.role === "lab" ? "/lab" : "/subscribe");
      }
    } catch (err) {
      setLocalError(err?.message || "Registration failed");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-20" style={{ background: C.bg }}>
      <div className="w-full max-w-md bg-white rounded-3xl p-10 border" style={{ borderColor: C.border }}>
        <div className="text-center mb-7">
          <div className="flex justify-center mb-6"><Logo size="lg" onClick={() => nav("/")} /></div>
          <h2 className="font-display text-2xl font-semibold">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
          <p className="text-sm mt-1" style={{ color: C.textSec }}>{mode === "login" ? "Log in to continue" : "Start your health intelligence journey"}</p>
        </div>
        {error && <div className="mb-4 p-3 rounded-xl text-sm font-medium text-red-700 bg-red-50 border border-red-100">{error}</div>}
        {localError && <div className="mb-4 p-3 rounded-xl text-sm font-medium text-red-700 bg-red-50 border border-red-100">{localError}</div>}
        {configError && (
          <div className="mb-4 p-3 rounded-xl text-sm text-red-700 bg-red-50 border border-red-100 flex flex-col gap-2">
            {configError}
            <Button type="button" size="sm" variant="outline" onClick={() => window.location.reload()}>Retry</Button>
          </div>
        )}
        {mode === "signup" && (
          <div className="flex gap-2 mb-5">
            {[["patient", "Patient"], ["lab", "Lab partner"]].map(([id, label]) => (
              <button key={id} type="button" onClick={() => setUtype(id)} className="flex-1 py-3 rounded-xl text-sm font-semibold border-[1.5px] transition-all"
                style={{ background: utype === id ? "rgba(10,147,150,0.06)" : "transparent", borderColor: utype === id ? C.teal : C.border, color: utype === id ? C.teal : C.textSec }}>{label}</button>
            ))}
          </div>
        )}
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {mode === "signup" && <Input placeholder="Full name" value={f.name} onChange={e => u("name", e.target.value)} required />}
          <Input placeholder="Email address" type="email" value={f.email} onChange={e => u("email", e.target.value)} required />
          {mode === "signup" && <Input placeholder="Phone (+91)" value={f.phone} onChange={e => u("phone", e.target.value)} />}
          <Input placeholder="Password" type="password" value={f.password} onChange={e => u("password", e.target.value)} required minLength={8} />
          {mode === "signup" && (
            configLoading ? (
              <PageSpinner label="Loading cities…" className="py-8" />
            ) : (
              <Select value={f.city} onChange={e => u("city", e.target.value)}>
                <option value="">Select your city</option>
                {cities.map(c => <option key={c} value={c}>{c}</option>)}
              </Select>
            )
          )}
          {mode === "signup" && utype === "lab" && (
            <>
              <Input placeholder="Lab / Diagnostic Center name" value={f.lab_name} onChange={e => u("lab_name", e.target.value)} required />
              <Input placeholder="NABL / Lab license number" value={f.license_no} onChange={e => u("license_no", e.target.value)} />
              <PlacesAutocomplete
                label="Lab location (Google Maps)"
                placeholder="Search by address or place name"
                onPlaceSelected={(p) => {
                  clearError();
                  sF(prev => ({
                    ...prev,
                    place_id: p.place_id || "",
                    address: p.formatted_address || "",
                    lat: p.lat ?? null,
                    lng: p.lng ?? null,
                    city: p.city || prev.city,
                  }));
                }}
              />
            </>
          )}
          <Button type="submit" className="w-full mt-3 !rounded-xl" disabled={loading || (mode === "signup" && configLoading)}>
            {loading ? "Please wait…" : mode === "login" ? "Log In" : utype === "lab" ? "Register Lab" : "Create Account"}
          </Button>
        </form>
        <p className="text-center mt-5 text-sm" style={{ color: C.textMut }}>
          {mode === "login" ? "No account? " : "Already registered? "}
          <span onClick={() => { setMode(mode === "login" ? "signup" : "login"); clearError(); }} className="font-semibold cursor-pointer" style={{ color: C.teal }}>
            {mode === "login" ? "Sign up" : "Log in"}
          </span>
        </p>
      </div>
    </div>
  );
}

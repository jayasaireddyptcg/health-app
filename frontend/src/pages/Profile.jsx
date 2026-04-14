import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useAuthStore from "../context/AuthStore";
import { authAPI, tokens } from "../services/api";
import { getAppConfig } from "../services/appConfig";
import { C, Card, Button, Input, Select, PageSpinner } from "../components/Shared";

export default function Profile() {
  const nav = useNavigate();
  const { setUser } = useAuthStore();
  const [cities, setCities] = useState([]);
  const [cfgLoading, setCfgLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", city: "" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setCfgLoading(true);
      try {
        const cfg = await getAppConfig();
        if (!cancelled) setCities(cfg.cities || []);
      } catch {
        if (!cancelled) setCities([]);
      } finally {
        if (!cancelled) setCfgLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const { data } = await authAPI.me();
        if (!cancelled) {
          setForm({
            name: data.name || "",
            phone: data.phone || "",
            city: data.city || "",
          });
        }
      } catch {
        if (!cancelled) setError("Could not load profile.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const payload = {
        name: form.name?.trim() || undefined,
        phone: form.phone?.trim() || undefined,
        city: form.city?.trim() || undefined,
      };
      const { data } = await authAPI.updateMe(payload);
      const access = tokens.get();
      const refresh = tokens.getRefresh();
      if (access && refresh) tokens.set(access, refresh, data);
      setUser(data);
      setSaved(true);
    } catch (err) {
      setError(err.response?.data?.detail || "Update failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading || cfgLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg }}>
        <PageSpinner label="Loading profile…" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: C.bg }}>
      <div className="max-w-lg mx-auto px-6 py-12">
        <h1 className="font-display text-3xl font-semibold mb-1">Profile</h1>
        <p className="text-sm mb-6" style={{ color: C.textMut }}>Update how we reach you and your city preference.</p>
        {saved && <div className="mb-4 p-3 rounded-xl text-sm font-medium" style={{ background: "rgba(16,185,129,0.08)", color: C.emerald, border: "1px solid rgba(16,185,129,0.2)" }}>Profile updated.</div>}
        {error && <div className="mb-4 p-3 rounded-xl text-sm text-red-700 bg-red-50 border border-red-100">{error}</div>}
        <Card className="p-8 !rounded-2xl" hover={false}>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <Input label="Full name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
            <Input label="Phone" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+91 …" />
            {cities.length > 0 ? (
              <Select label="City" value={form.city} onChange={e => setForm({ ...form, city: e.target.value })}>
                <option value="">Select city</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            ) : (
              <Input label="City" value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} placeholder="Your city" />
            )}
            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={saving} className="flex-1">{saving ? "Saving…" : "Save changes"}</Button>
              <Button type="button" variant="outline" onClick={() => nav(-1)}>Cancel</Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}

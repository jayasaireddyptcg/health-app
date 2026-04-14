import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import useAuthStore from "../context/AuthStore";
import { labAPI, orderAPI, reportAPI } from "../services/api";
import { C, Card, Button, Input, Select, OrderStatusBadge, PageSpinner } from "../components/Shared";
import { FlaskConical, FileText, ClipboardList, Upload, Settings, CircleCheck } from "lucide-react";
import PlacesAutocomplete from "../components/PlacesAutocomplete";

export default function LabDashboard() {
  const { user } = useAuthStore();
  const nav = useNavigate();
  const [tab, setTab] = useState("orders");
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState({});
  const [lab, setLab] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUpl] = useState(false);
  const [uploaded, setUpd] = useState(false);
  const [uploadErr, setUpErr] = useState(null);
  const [selOrder, setSelOrder] = useState(null);
  const fileRef = useRef(null);

  // Settings draft state (lab profile)
  const [profileDraft, setProfileDraft] = useState(null);
  const [servicePincodesText, setServicePincodesText] = useState("");
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState(null);

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!lab) return;
    setProfileDraft({
      name: lab?.name || "",
      license_no: lab?.license_no || "",
      city: lab?.city || "",
      home_collection: !!lab?.home_collection,
      address: lab?.address || "",
      lat: lab?.lat ?? null,
      lng: lab?.lng ?? null,
      email: lab?.email || "",
      booking_lab_fee_inr: lab?.booking_lab_fee_inr ?? 0,
    });
    setServicePincodesText((lab?.service_pincodes || []).join(", "));
  }, [lab]);
  const load = async () => {
    setLoading(true);
    const [o, s, l] = await Promise.allSettled([orderAPI.list({}), labAPI.stats(), labAPI.me()]);
    if (o.status === "fulfilled") setOrders(o.value.data);
    if (s.status === "fulfilled") setStats(s.value.data);
    if (l.status === "fulfilled") setLab(l.value.data);
    setLoading(false);
  };

  const doUpload = async (orderId) => {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    const maxBytes = 20 * 1024 * 1024;
    if (file.size > maxBytes) {
      setUpErr("PDF must be 20MB or smaller.");
      return;
    }
    setUpl(true);
    setUpErr(null);
    try {
      await reportAPI.upload(orderId, file);
      setUpd(true);
      setTimeout(() => {
        setUpd(false);
        setSelOrder(null);
        load();
      }, 3000);
    } catch (e) {
      setUpErr(e.response?.data?.detail || "Upload failed");
    } finally {
      setUpl(false);
    }
  };

  const updateStatus = async (id, status) => { try { await orderAPI.updateStatus(id, { status }); load(); } catch {} };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg }}>
      <PageSpinner label="Loading lab dashboard…" />
    </div>
  );

  return (
    <div className="min-h-screen" style={{ background: C.bg }}>
      <div className="bg-white border-b px-6 py-5" style={{ borderColor: C.border }}>
        <div className="max-w-[1140px] mx-auto flex justify-between items-center flex-wrap gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold inline-flex items-center gap-2"><FlaskConical className="w-6 h-6" style={{ color: C.teal }} aria-hidden /> Lab dashboard</h1>
            <p className="text-sm" style={{ color: C.textMut }}>{lab?.name || "Your Lab"}</p>
          </div>
          <div className="flex gap-3 flex-wrap justify-end">
            {/* Lab can review extracted reports */}
            <Button type="button" variant="outline" onClick={() => nav("/lab/reports")} className="inline-flex gap-2">
              <FileText className="w-4 h-4" aria-hidden /> Lab reports
            </Button>
            <div className="flex gap-5">
            {[
              { l: "Active", v: (stats.pending || 0) + (stats.scheduled || 0) + (stats.collected || 0), c: C.teal },
              { l: "Done", v: stats.completed || 0, c: C.emerald },
              { l: "Revenue", v: `₹${(stats.revenue || 0).toLocaleString()}`, c: C.coral },
            ].map((s, i) => (
              <div key={i} className="text-center" style={{ paddingLeft: i > 0 ? 20 : 0, borderLeft: i > 0 ? `1px solid ${C.border}` : "none" }}>
                <div className="font-mono text-xl font-bold" style={{ color: s.c }}>{s.v}</div>
                <div className="text-xs font-semibold" style={{ color: C.textMut }}>{s.l}</div>
              </div>
            ))}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border-b px-6" style={{ borderColor: C.border }}>
        <div className="max-w-[1140px] mx-auto flex">
          {[
            ["orders", "Orders", ClipboardList],
            ["upload", "Upload", Upload],
            ["settings", "Profile", Settings],
          ].map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => setTab(id)} className="px-6 py-3.5 text-sm font-semibold whitespace-nowrap inline-flex items-center gap-2"
              style={{ color: tab === id ? C.teal : C.textMut, borderBottom: tab === id ? `2.5px solid ${C.teal}` : "2.5px solid transparent" }}>
              <Icon className="w-4 h-4 shrink-0" aria-hidden />{label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-[1140px] mx-auto p-6">
        {tab === "orders" && (
          <Card className="!rounded-2xl overflow-hidden" hover={false}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px]">
                <thead><tr style={{ background: C.bg }}>
                  {["Order", "Patient", "City", "Date", "Amount", "Status", "Action"].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide" style={{ color: C.textMut }}>{h}</th>)}
                </tr></thead>
                <tbody>{orders.map((o, i) => (
                  <tr key={i} className="border-t hover:bg-[rgba(10,147,150,0.02)]" style={{ borderColor: C.border }}>
                    <td className="px-4 py-3.5 font-mono text-sm font-semibold" style={{ color: C.teal }}>{o.order_no}</td>
                    <td className="px-4 py-3.5"><div className="text-sm font-semibold">{o.patient?.name || "—"}</div></td>
                    <td className="px-4 py-3.5 text-sm" style={{ color: C.textSec }}>{o.city || "—"}</td>
                    <td className="px-4 py-3.5 font-mono text-sm" style={{ color: C.textMut }}>{o.preferred_date || "—"}</td>
                    <td className="px-4 py-3.5 font-mono text-sm font-semibold">₹{1200 + (o.home_fee || 0)}</td>
                    <td className="px-4 py-3.5"><OrderStatusBadge status={o.status} /></td>
                    <td className="px-4 py-3.5">
                      {o.status === "pending" && <Button size="sm" variant="outline" onClick={() => updateStatus(o.id, "scheduled")}>Accept</Button>}
                      {o.status === "scheduled" && <Button size="sm" variant="outline" onClick={() => updateStatus(o.id, "sample_collected")}>Collected</Button>}
                      {o.status === "sample_collected" && <Button size="sm" onClick={() => { setTab("upload"); setSelOrder(o); }}>Upload</Button>}
                    </td>
                  </tr>
                ))}{orders.length === 0 && <tr><td colSpan={7} className="text-center py-12 text-sm" style={{ color: C.textMut }}>No orders yet.</td></tr>}</tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "upload" && (
          <div className="max-w-[600px]">
            <Card className="p-8 !rounded-2xl" hover={false}>
              <h3 className="font-display text-xl font-semibold mb-1.5">Upload Lab Results</h3>
              <p className="text-sm mb-6" style={{ color: C.textSec }}>Upload PDF. AI analyzes in background — returns instantly.</p>
              {selOrder && (
                <div className="p-4 rounded-xl mb-5" style={{ background: "rgba(10,147,150,0.04)", border: "1px solid rgba(10,147,150,0.1)" }}>
                  <div className="text-sm font-bold" style={{ color: C.teal }}>For: {selOrder.patient?.name}</div>
                  <div className="font-mono text-xs" style={{ color: C.textMut }}>{selOrder.order_no}</div>
                </div>
              )}
              {uploadErr && <div className="mb-4 p-3 rounded-xl text-sm text-red-700 bg-red-50 border border-red-100">{uploadErr}</div>}
              <Select className="mb-4" value={selOrder?.id || ""} onChange={e => { const o = orders.find(x => x.id === e.target.value); setSelOrder(o); }}>
                <option value="">Select order</option>
                {orders.filter(o => o.status === "sample_collected").map(o => <option key={o.id} value={o.id}>{o.order_no} — {o.patient?.name || "Patient"}</option>)}
              </Select>
              <div onClick={() => fileRef.current?.click()} className="border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all hover:border-teal-400 mb-5" style={{ borderColor: C.border, background: C.bg }}>
                <input ref={fileRef} type="file" accept=".pdf" className="hidden" />
                <FileText className="w-12 h-12 mx-auto mb-3" style={{ color: C.textMut }} aria-hidden />
                <div className="font-semibold mb-1">Drop PDF or click to browse</div>
                <div className="text-sm" style={{ color: C.textMut }}>Up to 25MB</div>
              </div>
              {uploaded ? (
                <div className="p-5 rounded-xl text-center" style={{ background: "rgba(16,185,129,0.06)", border: "1px solid rgba(16,185,129,0.15)" }}>
                  <div className="font-bold inline-flex items-center justify-center gap-2" style={{ color: C.emerald }}><CircleCheck className="w-5 h-5" aria-hidden /> Uploaded. AI analysis is running in the background.</div>
                </div>
              ) : (
                <Button onClick={() => selOrder && doUpload(selOrder.id)} className="w-full !rounded-xl !text-base" disabled={uploading || !selOrder}>
                  {uploading ? "⏳ Uploading..." : "Upload & Trigger AI"}
                </Button>
              )}
            </Card>
          </div>
        )}

        {tab === "settings" && (
          <div className="max-w-[600px]">
            <Card className="p-8 !rounded-2xl" hover={false}>
              <h3 className="font-display text-xl font-semibold mb-6">Lab Profile</h3>
              <div className="flex flex-col gap-3.5">
                <Input
                  label="Lab Name"
                  value={profileDraft?.name || ""}
                  onChange={(e) => setProfileDraft(prev => ({ ...(prev || {}), name: e.target.value }))}
                />
                <Input
                  label="NABL License"
                  value={profileDraft?.license_no || ""}
                  onChange={(e) => setProfileDraft(prev => ({ ...(prev || {}), license_no: e.target.value }))}
                />

                <PlacesAutocomplete
                  label="Lab location (Google Maps)"
                  placeholder="Search and select your lab address"
                  defaultValue={profileDraft?.address || ""}
                  onPlaceSelected={(p) => {
                    setProfileDraft(prev => ({
                      ...(prev || {}),
                      address: p.formatted_address || "",
                      lat: p.lat ?? null,
                      lng: p.lng ?? null,
                      city: p.city || (prev?.city || ""),
                    }));
                  }}
                />

                <div className="grid grid-cols-2 gap-3">
                  <Select
                    label="City"
                    value={profileDraft?.city || ""}
                    onChange={(e) => setProfileDraft(prev => ({ ...(prev || {}), city: e.target.value }))}
                  >
                    {["Mumbai", "Delhi NCR", "Bangalore", "Hyderabad", "Chennai", "Pune", "Kolkata", "Ahmedabad"].map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </Select>
                  <Select
                    label="Home Collection?"
                    value={String(profileDraft?.home_collection ?? false)}
                    onChange={(e) => setProfileDraft(prev => ({ ...(prev || {}), home_collection: e.target.value === "true" }))}
                  >
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </Select>
                </div>

                <Input
                  label="Service Pincodes"
                  value={servicePincodesText}
                  onChange={(e) => setServicePincodesText(e.target.value)}
                  placeholder="Comma separated (e.g. 400001, 400002)"
                />
                <Input
                  label="Email"
                  value={profileDraft?.email || ""}
                  onChange={(e) => setProfileDraft(prev => ({ ...(prev || {}), email: e.target.value }))}
                  type="email"
                />
                <Input
                  label="Booking lab fee (INR per test)"
                  type="number"
                  min={0}
                  step={1}
                  value={profileDraft?.booking_lab_fee_inr ?? ""}
                  onChange={(e) => setProfileDraft(prev => ({ ...(prev || {}), booking_lab_fee_inr: e.target.value === "" ? "" : Number(e.target.value) }))}
                />

                {saveError && <div className="text-sm p-3 rounded-xl" style={{ background: "rgba(230,57,70,0.06)", color: "#E63946", border: "1px solid rgba(230,57,70,0.15)" }}>{saveError}</div>}
                <Button
                  className="mt-2 !rounded-xl"
                  onClick={async () => {
                    if (!profileDraft) return;
                    setSaveLoading(true);
                    setSaveError(null);
                    try {
                      const service_pincodes = servicePincodesText
                        .split(",")
                        .map(x => x.trim())
                        .filter(Boolean);

                      const payload = {
                        name: profileDraft.name || null,
                        license_no: profileDraft.license_no || null,
                        city: profileDraft.city || null,
                        home_collection: profileDraft.home_collection,
                        service_pincodes,
                        email: profileDraft.email || null,
                        booking_lab_fee_inr:
                          profileDraft.booking_lab_fee_inr === "" || profileDraft.booking_lab_fee_inr == null
                            ? null
                            : Number(profileDraft.booking_lab_fee_inr),
                      };

                      // Avoid overwriting coords with null if user didn't select a place again.
                      if (profileDraft.address) payload.address = profileDraft.address;
                      if (profileDraft.lat !== null && profileDraft.lat !== undefined) payload.lat = profileDraft.lat;
                      if (profileDraft.lng !== null && profileDraft.lng !== undefined) payload.lng = profileDraft.lng;

                      await labAPI.updateMe(payload);
                      await load();
                    } catch (e) {
                      setSaveError(e.response?.data?.detail || e.response?.data || "Save failed");
                    } finally {
                      setSaveLoading(false);
                    }
                  }}
                  disabled={saveLoading}
                >
                  {saveLoading ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

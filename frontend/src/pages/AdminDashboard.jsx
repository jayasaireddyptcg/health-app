import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useAuthStore from "../context/AuthStore";
import { adminAPI } from "../services/api";
import { C, Card, Button, Input, PageSpinner } from "../components/Shared";

export default function AdminDashboard() {
  const nav = useNavigate();
  const { user } = useAuthStore();
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [labForm, setLabForm] = useState({
    email: "",
    password: "",
    name: "",
    lab_name: "",
    city: "Mumbai",
    license_no: "",
    address: "",
    phone: "",
    lab_email: "",
  });
  const [feeLabId, setFeeLabId] = useState("");
  const [feeAmount, setFeeAmount] = useState("");
  const [roleUserId, setRoleUserId] = useState("");
  const [roleVal, setRoleVal] = useState("patient");
  const [msg, setMsg] = useState(null);

  const load = async () => {
    setLoading(true);
    setErr(null);
    try {
      const { data } = await adminAPI.audit();
      setAudit(Array.isArray(data) ? data : []);
    } catch (e) {
      setErr(e.response?.data?.detail || "Failed to load audit log");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role !== "admin") {
      nav("/auth", { replace: true });
      return;
    }
    void load();
  }, [user?.role, nav]);

  const createLab = async () => {
    setMsg(null);
    try {
      await adminAPI.createLab({
        email: labForm.email,
        password: labForm.password,
        name: labForm.name,
        lab_name: labForm.lab_name,
        city: labForm.city,
        license_no: labForm.license_no || null,
        address: labForm.address || null,
        phone: labForm.phone || null,
        lab_email: labForm.lab_email || null,
      });
      setMsg("Lab user created.");
      await load();
    } catch (e) {
      setMsg(e.response?.data?.detail || "Create failed");
    }
  };

  const patchFee = async () => {
    setMsg(null);
    try {
      await adminAPI.setLabBookingFee(feeLabId.trim(), Number(feeAmount));
      setMsg("Lab booking fee updated.");
      await load();
    } catch (e) {
      setMsg(e.response?.data?.detail || "Update failed");
    }
  };

  const patchRole = async () => {
    setMsg(null);
    try {
      await adminAPI.setUserRole(roleUserId.trim(), roleVal);
      setMsg("User role updated.");
      await load();
    } catch (e) {
      setMsg(e.response?.data?.detail || "Role update failed");
    }
  };

  if (user?.role !== "admin") return null;

  return (
    <div className="min-h-screen px-6 py-12" style={{ background: C.bg }}>
      <div className="max-w-[900px] mx-auto space-y-8">
        <div>
          <h1 className="font-display text-3xl font-semibold mb-1">Admin</h1>
          <p className="text-sm" style={{ color: C.textSec }}>
            Lab provisioning, pricing, roles — actions are audit-logged.
          </p>
        </div>
        {msg && <div className="text-sm p-3 rounded-xl border" style={{ background: "#f0fdf4", borderColor: "#bbf7d0" }}>{msg}</div>}
        {err && <div className="text-sm p-3 rounded-xl text-red-700 bg-red-50 border border-red-100">{err}</div>}

        <Card className="p-6 !rounded-2xl" hover={false}>
          <h2 className="font-semibold mb-4">Create lab account</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Lab user email" value={labForm.email} onChange={(e) => setLabForm((p) => ({ ...p, email: e.target.value }))} />
            <Input label="Temp password" type="password" value={labForm.password} onChange={(e) => setLabForm((p) => ({ ...p, password: e.target.value }))} />
            <Input label="Contact name" value={labForm.name} onChange={(e) => setLabForm((p) => ({ ...p, name: e.target.value }))} />
            <Input label="Lab display name" value={labForm.lab_name} onChange={(e) => setLabForm((p) => ({ ...p, lab_name: e.target.value }))} />
            <Input label="City" value={labForm.city} onChange={(e) => setLabForm((p) => ({ ...p, city: e.target.value }))} />
            <Input label="License (optional)" value={labForm.license_no} onChange={(e) => setLabForm((p) => ({ ...p, license_no: e.target.value }))} />
            <Input label="Address (optional)" value={labForm.address} onChange={(e) => setLabForm((p) => ({ ...p, address: e.target.value }))} />
            <Input label="Phone (optional)" value={labForm.phone} onChange={(e) => setLabForm((p) => ({ ...p, phone: e.target.value }))} />
            <Input label="Lab orders email (optional)" value={labForm.lab_email} onChange={(e) => setLabForm((p) => ({ ...p, lab_email: e.target.value }))} />
          </div>
          <Button type="button" className="mt-4" onClick={() => void createLab()}>
            Create lab
          </Button>
        </Card>

        <Card className="p-6 !rounded-2xl" hover={false}>
          <h2 className="font-semibold mb-4">Set lab booking fee (INR)</h2>
          <div className="flex flex-wrap gap-3 items-end">
            <Input label="Lab UUID" value={feeLabId} onChange={(e) => setFeeLabId(e.target.value)} className="flex-1 min-w-[200px]" />
            <Input label="booking_lab_fee_inr" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} className="w-40" />
            <Button type="button" onClick={() => void patchFee()}>
              Save
            </Button>
          </div>
        </Card>

        <Card className="p-6 !rounded-2xl" hover={false}>
          <h2 className="font-semibold mb-4">Change user role</h2>
          <div className="flex flex-wrap gap-3 items-end">
            <Input label="User UUID" value={roleUserId} onChange={(e) => setRoleUserId(e.target.value)} className="flex-1 min-w-[200px]" />
            <select
              className="px-4 py-3 border-[1.5px] rounded-xl text-sm"
              style={{ borderColor: C.border, background: C.card }}
              value={roleVal}
              onChange={(e) => setRoleVal(e.target.value)}
            >
              <option value="patient">patient</option>
              <option value="lab">lab</option>
              <option value="admin">admin</option>
            </select>
            <Button type="button" onClick={() => void patchRole()}>
              Update role
            </Button>
          </div>
        </Card>

        <Card className="p-6 !rounded-2xl" hover={false}>
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-semibold">Recent audit log</h2>
            <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
              Refresh
            </Button>
          </div>
          {loading ? (
            <PageSpinner label="Loading…" />
          ) : (
            <div className="overflow-x-auto text-xs font-mono max-h-80 overflow-y-auto">
              <table className="w-full text-left">
                <thead>
                  <tr style={{ color: C.textMut }}>
                    <th className="py-2 pr-2">time</th>
                    <th className="py-2 pr-2">action</th>
                    <th className="py-2 pr-2">target</th>
                    <th className="py-2">actor</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((a) => (
                    <tr key={a.id} className="border-t" style={{ borderColor: C.border }}>
                      <td className="py-2 pr-2 whitespace-nowrap">{a.created_at}</td>
                      <td className="py-2 pr-2">{a.action}</td>
                      <td className="py-2 pr-2">
                        {a.target_type} {a.target_id}
                      </td>
                      <td className="py-2">{a.actor_user_id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

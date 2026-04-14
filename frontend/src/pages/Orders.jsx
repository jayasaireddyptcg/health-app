import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAuthStore from "../context/AuthStore";
import { orderAPI } from "../services/api";
import { C, Card, Button, OrderStatusBadge, PageSpinner } from "../components/Shared";

function formatDrawType(v) {
  if (!v) return "—";
  return String(v).replace(/_/g, " ");
}

export default function Orders() {
  const { user } = useAuthStore();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await orderAPI.list({});
      setOrders(res.data || []);
    } catch (e) {
      setError(e.response?.data?.detail || "Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg }}>
        <PageSpinner label="Loading orders…" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: C.bg }}>
      <div className="max-w-[1140px] mx-auto px-6 py-12">
        <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
          <div>
            <h1 className="font-display text-3xl font-semibold">Order history</h1>
            <div className="text-sm" style={{ color: C.textMut }}>{user?.name ? `${user.name} · ` : ""}Your draw requests</div>
          </div>
          <Button type="button" variant="outline" onClick={() => window.history.back()}>Back</Button>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl text-sm flex flex-wrap items-center justify-between gap-3" style={{ background: "rgba(230,57,70,0.06)", border: "1px solid rgba(230,57,70,0.15)", color: "#E63946" }}>
            {error}
            <Button type="button" size="sm" variant="outline" onClick={load}>Retry</Button>
          </div>
        )}

        {orders.length === 0 ? (
          <div className="text-center py-16 text-sm" style={{ color: C.textMut }}>No orders yet. Schedule a draw from your dashboard.</div>
        ) : (
          <Card className="p-0 !rounded-2xl overflow-hidden" hover={false}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px]">
                <thead>
                  <tr style={{ background: C.bg }}>
                    {["Order", "Lab", "Type", "Date", "Status", "Amount", ""].map((h) => (
                      <th key={h || "a"} className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide" style={{ color: C.textMut }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id} className="border-t hover:bg-[rgba(10,147,150,0.02)]" style={{ borderColor: C.border }}>
                      <td className="px-4 py-3.5 font-mono text-sm font-semibold" style={{ color: C.teal }}>
                        {o.order_no}
                      </td>
                      <td className="px-4 py-3.5 text-sm" style={{ color: C.textSec }}>
                        {o.lab?.name || "—"}
                      </td>
                      <td className="px-4 py-3.5 text-sm" style={{ color: C.textMut }}>
                        {formatDrawType(o.draw_type)}
                      </td>
                      <td className="px-4 py-3.5 text-sm" style={{ color: C.textMut }}>
                        {o.preferred_date || "—"} {o.preferred_time || ""}
                      </td>
                      <td className="px-4 py-3.5">
                        <OrderStatusBadge status={o.status} />
                      </td>
                      <td className="px-4 py-3.5 font-mono text-sm font-semibold">
                        ₹{(o.home_fee || 0) + 1200}
                      </td>
                      <td className="px-4 py-3.5">
                        <Link to={`/orders/${o.id}`} className="text-sm font-semibold hover:underline" style={{ color: C.teal }}>Details</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

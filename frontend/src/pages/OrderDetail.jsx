import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { orderAPI, reportAPI } from "../services/api";
import { C, Card, Button, OrderStatusBadge, PageSpinner } from "../components/Shared";
import { ArrowLeft, FileText } from "lucide-react";

function formatDrawType(v) {
  if (!v) return "—";
  return String(v).replace(/_/g, " ");
}

export default function OrderDetail() {
  const { orderId } = useParams();
  const nav = useNavigate();
  const [order, setOrder] = useState(null);
  const [reportId, setReportId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [oRes, rRes] = await Promise.allSettled([
          orderAPI.get(orderId),
          reportAPI.list(),
        ]);
        if (cancelled) return;
        if (oRes.status !== "fulfilled") {
          const reason = oRes.reason;
          const msg = reason?.response?.data?.detail || reason?.message || "Order not found";
          setError(msg);
          return;
        }
        setOrder(oRes.value.data);
        if (rRes.status === "fulfilled") {
          const reports = rRes.value.data || [];
          const match = reports.find((r) => r.order_id === orderId);
          if (match) setReportId(match.id);
        }
      } catch (e) {
        if (!cancelled) setError(e.message || "Failed to load order");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [orderId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg }}>
        <PageSpinner label="Loading order…" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen px-6 py-12" style={{ background: C.bg }}>
        <div className="max-w-lg mx-auto">
          <p className="text-sm mb-4" style={{ color: "#E63946" }}>{error || "Order not found"}</p>
          <Button type="button" variant="outline" onClick={() => nav("/orders")}>Back to orders</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: C.bg }}>
      <div className="max-w-[720px] mx-auto px-6 py-10">
        <button
          type="button"
          onClick={() => nav("/orders")}
          className="inline-flex items-center gap-2 text-sm font-semibold mb-6 hover:opacity-80"
          style={{ color: C.teal }}
        >
          <ArrowLeft className="w-4 h-4" aria-hidden />
          Orders
        </button>
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display text-3xl font-semibold font-mono" style={{ color: C.teal }}>{order.order_no}</h1>
            <p className="text-sm mt-1" style={{ color: C.textMut }}>Created {order.created_at ? new Date(order.created_at).toLocaleString() : "—"}</p>
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        <Card className="p-6 !rounded-2xl mb-4 space-y-4" hover={false}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.textMut }}>Draw type</div>
              <div style={{ color: C.text }}>{formatDrawType(order.draw_type)}</div>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.textMut }}>Preferred slot</div>
              <div style={{ color: C.text }}>{order.preferred_date || "—"} {order.preferred_time || ""}</div>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.textMut }}>Lab</div>
              <div style={{ color: C.text }}>{order.lab?.name || "Assigned after confirmation"}</div>
              {order.lab?.address && <div className="text-xs mt-1" style={{ color: C.textSec }}>{order.lab.address}</div>}
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.textMut }}>City</div>
              <div style={{ color: C.text }}>{order.city || "—"}</div>
            </div>
            {order.address && (
              <div className="sm:col-span-2">
                <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.textMut }}>Address</div>
                <div style={{ color: C.text }}>{order.address}</div>
              </div>
            )}
            {order.notes && (
              <div className="sm:col-span-2">
                <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.textMut }}>Notes</div>
                <div style={{ color: C.textSec }}>{order.notes}</div>
              </div>
            )}
            <div>
              <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.textMut }}>Home fee</div>
              <div style={{ color: C.text }}>₹{Number(order.home_fee || 0).toLocaleString("en-IN")}</div>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.textMut }}>Payment</div>
              <div style={{ color: C.text }}>
                {order.payment_status || "—"}
                {order.platform_fee_inr != null && (
                  <span className="block text-xs mt-1" style={{ color: C.textSec }}>
                    Platform ₹{Number(order.platform_fee_inr).toLocaleString("en-IN")} · Lab ₹{Number(order.lab_fee_inr || 0).toLocaleString("en-IN")}
                  </span>
                )}
              </div>
            </div>
          </div>
        </Card>

        {reportId ? (
          <Link
            to={`/reports/${reportId}`}
            className="inline-flex items-center gap-2 font-semibold text-sm px-5 py-3 rounded-xl border transition-colors hover:border-teal-500 hover:text-teal-600"
            style={{ borderColor: C.border, color: C.teal }}
          >
            <FileText className="w-4 h-4" aria-hidden />
            View lab report
          </Link>
        ) : (
          <p className="text-sm" style={{ color: C.textMut }}>When your lab uploads results, your AI report will be linked here.</p>
        )}
      </div>
    </div>
  );
}

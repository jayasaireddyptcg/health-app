import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { reportAPI } from "../services/api";
import useAuthStore from "../context/AuthStore";
import { C, Card, Button, PageSpinner } from "../components/Shared";

export default function Reports() {
  const { user } = useAuthStore();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reportAPI.list();
      setReports(res.data || []);
    } catch (e) {
      setError(e.response?.data?.detail || "Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg }}>
        <PageSpinner label="Loading reports…" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: C.bg }}>
      <div className="max-w-[1140px] mx-auto px-6 py-12">
        <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
          <div>
            <h1 className="font-display text-3xl font-semibold">Your lab reports</h1>
            <p className="text-sm" style={{ color: C.textMut }}>
              {user?.name ? `Hi ${user.name.split(" ")[0]}, ` : ""}all available reports.
            </p>
          </div>
          <Button type="button" onClick={() => window.history.back()} variant="outline">
            Back
          </Button>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl text-sm flex flex-wrap items-center justify-between gap-3" style={{ background: "rgba(230,57,70,0.06)", border: "1px solid rgba(230,57,70,0.15)", color: "#E63946" }}>
            {error}
            <Button type="button" size="sm" variant="outline" onClick={load}>Retry</Button>
          </div>
        )}

        {reports.length === 0 ? (
          <div className="text-center py-16 text-sm" style={{ color: C.textMut }}>
            No reports yet. After your draw and lab upload, your analysis will appear here.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {reports.map((r) => (
              <Card key={r.id} className="p-6 !rounded-2xl" hover={false}>
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <div className="font-display text-xl font-semibold mb-1">
                      Prāna grade: <span style={{ color: C.teal }}>{r.grade || "—"}</span>
                    </div>
                    <div className="text-sm" style={{ color: C.textMut }}>
                      Report ID: <span className="font-mono">{r.id}</span> · {r.created_at ? new Date(r.created_at).toLocaleString() : ""}
                    </div>
                    {r.ai_status && (
                      <div className="mt-2 text-xs font-semibold" style={{ color: C.textSec }}>
                        AI status: {r.ai_status}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-semibold" style={{ color: C.textMut }}>Prāna score</div>
                    <div className="font-display text-3xl font-bold" style={{ color: C.teal }}>
                      {typeof r.prana_score === "number" ? Math.round(r.prana_score) : "—"}
                    </div>
                    <div className="text-sm" style={{ color: C.textMut }}>
                      Bio age: {typeof r.bio_age === "number" ? Math.round(r.bio_age) : "—"}
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t pt-4">
                  <div className="text-sm font-bold mb-2" style={{ color: C.teal }}>Top biomarkers</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(r.biomarkers || []).slice(0, 6).map((b) => (
                      <div key={b.id} className="p-3 rounded-xl" style={{ background: C.bg, border: `1px solid ${C.border}` }}>
                        <div className="flex justify-between items-center gap-3">
                          <div className="font-semibold text-sm">{b.name}</div>
                          <div className="font-mono text-sm" style={{ color: C.textMut }}>
                            {b.value ?? "—"} {b.unit || ""}
                          </div>
                        </div>
                        <div className="text-xs mt-1" style={{ color: C.textMut }}>{b.category || ""}</div>
                      </div>
                    ))}
                    {(r.biomarkers || []).length === 0 && (
                      <div className="text-sm" style={{ color: C.textMut }}>No biomarkers in this report.</div>
                    )}
                  </div>
                </div>

                <div className="mt-5">
                  <Link to={`/reports/${r.id}`}>
                    <Button type="button" variant="outline">View full report</Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

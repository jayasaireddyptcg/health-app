import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { reportAPI } from "../services/api";
import useAuthStore from "../context/AuthStore";
import { C, Card, Button, PageSpinner } from "../components/Shared";
import { FlaskConical } from "lucide-react";

export default function LabReports() {
  const { user } = useAuthStore();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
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
    load();
  }, []);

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
            <h1 className="font-display text-3xl font-semibold">Lab Reports</h1>
            <p className="text-sm" style={{ color: C.textMut }}>
              {user?.name ? `${user.name} · ` : ""}AI analysis status and extracted biomarkers.
            </p>
          </div>
          <Button onClick={() => window.history.back()} variant="outline">
            Back
          </Button>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl text-sm" style={{ background: "rgba(230,57,70,0.06)", border: "1px solid rgba(230,57,70,0.15)", color: "#E63946" }}>
            {error}
          </div>
        )}

        {reports.length === 0 ? (
          <div className="text-center py-16">
            <FlaskConical className="w-12 h-12 mx-auto mb-3" style={{ color: C.textMut }} aria-hidden />
            <div className="text-sm" style={{ color: C.textMut }}>No reports found.</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {reports.map((r) => (
              <Card key={r.id} className="p-6 !rounded-2xl" hover={false}>
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div>
                    <div className="font-display text-xl font-semibold mb-1">
                      AI Status: <span style={{ color: C.teal }}>{r.ai_status || "—"}</span>
                    </div>
                    <div className="text-sm" style={{ color: C.textMut }}>
                      Report ID: <span className="font-mono">{r.id}</span> · {r.created_at ? new Date(r.created_at).toLocaleString() : ""}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-semibold" style={{ color: C.textMut }}>Prāna Score</div>
                    <div className="font-display text-3xl font-bold" style={{ color: C.teal }}>
                      {typeof r.prana_score === "number" ? Math.round(r.prana_score) : "—"}
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t pt-4">
                  <div className="text-sm font-bold mb-2" style={{ color: C.teal }}>Top Biomarkers</div>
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
                      <div className="text-sm" style={{ color: C.textMut }}>No biomarkers found in this report.</div>
                    )}
                  </div>
                </div>

                <div className="mt-5">
                  <Link to={`/lab/reports/${r.id}`}>
                    <Button variant="outline">View Full Report</Button>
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


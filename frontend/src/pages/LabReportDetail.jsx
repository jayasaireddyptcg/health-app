import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { reportAPI } from "../services/api";
import { C, Card, Button, PageSpinner } from "../components/Shared";

export default function LabReportDetail() {
  const { reportId } = useParams();
  const nav = useNavigate();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await reportAPI.get(reportId);
        setReport(res.data);
      } catch (e) {
        setError(e.response?.data?.detail || "Failed to load report");
      } finally {
        setLoading(false);
      }
    };
    if (reportId) load();
  }, [reportId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg }}>
        <PageSpinner label="Loading report…" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: C.bg }}>
      <div className="max-w-[1140px] mx-auto px-6 py-12">
        <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
          <div>
            <h1 className="font-display text-3xl font-semibold">Lab Report Detail</h1>
            <div className="text-sm" style={{ color: C.textMut }}>
              ID: <span className="font-mono">{report?.id || reportId}</span>
            </div>
          </div>
          <Button variant="outline" onClick={() => nav(-1)}>
            Back
          </Button>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl text-sm" style={{ background: "rgba(230,57,70,0.06)", border: "1px solid rgba(230,57,70,0.15)", color: "#E63946" }}>
            {error}
          </div>
        )}

        {report && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-6 !rounded-2xl" hover={false}>
              <div className="text-xs font-bold tracking-[2.5px] uppercase mb-3" style={{ color: C.teal }}>AI STATUS</div>
              <div className="font-display text-2xl font-semibold mb-1">
                {report.ai_status || "—"}
              </div>
              <div className="text-sm" style={{ color: C.textMut }}>
                Grade: <span style={{ color: C.teal }}>{report.grade || "—"}</span>
              </div>
              <div className="text-sm" style={{ color: C.textMut }}>
                Prāna score: {typeof report.prana_score === "number" ? Math.round(report.prana_score) : "—"}
              </div>
              <div className="text-sm" style={{ color: C.textMut }}>
                Bio age: {typeof report.bio_age === "number" ? Math.round(report.bio_age) : "—"}
              </div>
            </Card>

            <Card className="p-6 !rounded-2xl" hover={false}>
              <div className="text-xs font-bold tracking-[2.5px] uppercase mb-4" style={{ color: C.teal }}>BIOMARKERS</div>
              {(report.biomarkers || []).length === 0 ? (
                <div className="text-sm" style={{ color: C.textMut }}>No biomarkers.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(report.biomarkers || []).map((b) => (
                    <div key={b.id} className="p-4 rounded-xl" style={{ background: C.card, border: `1px solid ${C.border}` }}>
                      <div className="font-semibold text-sm">{b.name}</div>
                      <div className="text-xs" style={{ color: C.textMut }}>{b.category}</div>
                      <div className="font-mono mt-2" style={{ color: C.teal }}>
                        {b.value ?? "—"} {b.unit || ""}
                      </div>
                      <div className="text-xs mt-1" style={{ color: C.textMut }}>Status: <span className="font-semibold">{b.status || "—"}</span></div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}


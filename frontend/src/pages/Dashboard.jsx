import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useAuthStore from "../context/AuthStore";
import { reportAPI, orderAPI, subAPI } from "../services/api";
import { C, Card, Button, StatusBadge, statusColors, PageSpinner } from "../components/Shared";
import {
  Activity,
  Dna,
  BarChart3,
  FlaskConical,
  AlertTriangle,
  ClipboardList,
  FileText,
  Calendar,
  ListChecks,
  ChevronDown,
  Circle,
  CheckCircle2,
  Target,
} from "lucide-react";

export default function Dashboard() {
  const nav = useNavigate();
  const { user, fetchSubscription, subscription, subscriptionLoading } = useAuthStore();
  const [tab, setTab] = useState("overview");
  const [report, setReport] = useState(null);
  const [summary, setSummary] = useState(null);
  const [biomarkers, setBiomarkers] = useState([]);
  const [insights, setInsights] = useState([]);
  const [healthPlan, setHealthPlan] = useState(null);
  const [expInsight, setExpInsight] = useState(0);
  const [filterCat, setFilterCat] = useState("all");
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError] = useState(null);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await fetchSubscription();
      const [rRes, oRes] = await Promise.allSettled([reportAPI.latest(), orderAPI.list({})]);
      if (oRes.status === "fulfilled") setOrders(oRes.value.data || []);
      if (rRes.status === "fulfilled") {
        const r = rRes.value.data;
        setReport(r);
        setBiomarkers(r.biomarkers || []);
        setInsights(r.insights || []);
        setHealthPlan(r.health_plan || null);
        try {
          const s = await reportAPI.summary(r.id);
          setSummary(s.data);
        } catch { /* optional */ }
      }
    } catch (e) {
      console.error(e);
      setLoadError("Some health data could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    ["overview", "Overview"],
    ["results", "Biomarkers"],
    ["insights", "AI insights"],
    ["plan", "My plan"],
  ];
  const filtered = filterCat === "all" ? biomarkers : biomarkers.filter(b => b.category === filterCat);
  const cats = ["all", ...new Set(biomarkers.map(b => b.category))];
  const sevC = { high: C.red, medium: C.amber, low: C.teal, critical: C.red };

  const hasActiveSub = subscription?.status === "active";
  const stepSubscribeDone = hasActiveSub;
  const stepScheduleDone = hasActiveSub && orders.length > 0;
  const stepReportsDone = hasActiveSub && !!report;

  const statMeta = [
    { l: "Prāna Score", k: "score", v: report?.prana_score?.toFixed(0) || "—", s: "/100", c: C.teal, Icon: Activity },
    { l: "Bio age", k: "bio", v: report?.bio_age?.toFixed(0) || "—", s: " yrs", c: C.emerald, Icon: Dna },
    { l: "Grade", k: "grade", v: report?.grade || "—", s: "", c: C.teal, Icon: BarChart3 },
    { l: "Tested", k: "tested", v: summary?.total ?? "—", s: "", c: C.teal, Icon: FlaskConical },
    { l: "Attention", k: "att", v: summary?.attention ?? "—", s: "", c: C.red, Icon: AlertTriangle },
  ];

  if (subscriptionLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg }}>
        <PageSpinner label="Loading your health data…" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: C.bg }}>
      <div className="bg-white border-b px-6 py-5" style={{ borderColor: C.border }}>
        <div className="max-w-[1140px] mx-auto flex justify-between items-center flex-wrap gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold">
              Welcome{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
            </h1>
            <p className="text-sm" style={{ color: C.textMut }}>{report ? "Latest report available" : "No reports yet"}</p>
            {cancelError && <p className="text-xs mt-2" style={{ color: "#E63946" }}>{cancelError}</p>}
          </div>
          <div className="flex gap-3 flex-wrap">
            <Button type="button" onClick={() => nav("/reports")} size="sm" variant="outline" className="inline-flex gap-1.5">
              <FileText className="w-4 h-4" /> Reports
            </Button>
            <Button type="button" onClick={() => nav("/orders")} size="sm" variant="outline" className="inline-flex gap-1.5">
              <ClipboardList className="w-4 h-4" /> Orders
            </Button>
            {subscription?.status === "active" && (
              <Button
                type="button"
                onClick={async () => {
                  setCancelLoading(true);
                  setCancelError(null);
                  try {
                    await subAPI.cancel(subscription.id);
                    await fetchSubscription();
                  } catch (e) {
                    setCancelError(e.response?.data?.detail || "Cancel failed");
                  } finally {
                    setCancelLoading(false);
                  }
                }}
                size="sm"
                variant="outline"
                disabled={cancelLoading}
              >
                {cancelLoading ? "Cancelling…" : "Cancel subscription"}
              </Button>
            )}
            <Button type="button" onClick={() => nav("/schedule")} size="sm" className="inline-flex gap-1.5">
              <Calendar className="w-4 h-4" /> Schedule draw
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-[1140px] mx-auto px-6 py-6">
        {loadError && (
          <div className="mb-4 p-4 rounded-xl text-sm flex flex-wrap items-center justify-between gap-3" style={{ background: "rgba(230,57,70,0.06)", border: "1px solid rgba(230,57,70,0.15)", color: "#E63946" }}>
            {loadError}
            <Button type="button" size="sm" variant="outline" onClick={load}>Retry</Button>
          </div>
        )}

        <Card className="p-6 !rounded-2xl mb-6" hover={false}>
          <h2 className="font-display text-lg font-semibold mb-1">Your care journey</h2>
          <p className="text-sm mb-5" style={{ color: C.textSec }}>Complete each step to unlock your full report and insights.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                n: 1,
                title: "Subscribe",
                desc: "Choose a plan and activate your membership.",
                done: stepSubscribeDone,
                action: () => nav("/subscribe"),
                label: "View plans",
                show: !stepSubscribeDone,
              },
              {
                n: 2,
                title: "Schedule test",
                desc: "Book a lab visit or home collection.",
                done: stepScheduleDone,
                action: () => nav("/schedule"),
                label: "Schedule",
                show: stepSubscribeDone && !stepScheduleDone,
              },
              {
                n: 3,
                title: "View reports",
                desc: "When your lab uploads results, analysis appears here.",
                done: stepReportsDone,
                action: () => nav("/reports"),
                label: "Open reports",
                show: stepSubscribeDone && stepScheduleDone && !stepReportsDone,
              },
            ].map((step) => (
              <div
                key={step.n}
                className="rounded-xl border p-4 flex flex-col gap-2"
                style={{ borderColor: C.border, background: step.done ? "rgba(16,185,129,0.04)" : C.card }}
              >
                <div className="flex items-center gap-2">
                  {step.done ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: C.emerald }} aria-hidden />
                  ) : (
                    <Circle className="w-5 h-5 shrink-0" style={{ color: C.textMut }} aria-hidden />
                  )}
                  <span className="text-xs font-bold uppercase tracking-wide" style={{ color: C.textMut }}>Step {step.n}</span>
                </div>
                <div className="font-semibold">{step.title}</div>
                <p className="text-sm flex-1" style={{ color: C.textSec }}>{step.desc}</p>
                {step.show && (
                  <Button type="button" size="sm" variant="outline" onClick={step.action} className="mt-1 w-full sm:w-auto">
                    {step.label}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {!hasActiveSub && (
        <div className="px-6 pb-4 max-w-[1140px] mx-auto">
          <div className="px-4 py-3 rounded-xl border text-sm font-medium flex flex-wrap items-center justify-between gap-3" style={{ background: "rgba(232,104,48,0.06)", borderColor: "rgba(232,104,48,0.2)", color: C.coralDark }}>
            <span>No active subscription — complete checkout to schedule your draw.</span>
            <Button type="button" size="sm" onClick={() => nav("/subscribe")} style={{ background: C.coral, boxShadow: "none" }}>
              Subscribe
            </Button>
          </div>
        </div>
      )}

      <div className="bg-white border-b px-6" style={{ borderColor: C.border }}>
        <div className="max-w-[1140px] mx-auto flex overflow-x-auto">
          {tabs.map(([id, l]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="px-6 py-3.5 text-sm font-semibold whitespace-nowrap"
              style={{ color: tab === id ? C.teal : C.textMut, borderBottom: tab === id ? `2.5px solid ${C.teal}` : "2.5px solid transparent" }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-[1140px] mx-auto p-6">
        {tab === "overview" && (
          <div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-7">
              {statMeta.map((s) => (
                <Card key={s.k} className="p-5 !rounded-2xl" hover={false} style={{ background: `${s.c}08` }}>
                  <div className="flex justify-between mb-2">
                    <span className="text-xs font-semibold" style={{ color: C.textMut }}>{s.l}</span>
                    <s.Icon className="w-5 h-5" style={{ color: s.c }} aria-hidden />
                  </div>
                  <div className="font-display text-4xl font-bold" style={{ color: s.c }}>
                    {s.v}<span className="text-sm font-normal" style={{ color: C.textMut }}>{s.s}</span>
                  </div>
                </Card>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-7">
              <Card className="p-6 !rounded-2xl" hover={false}>
                <h3 className="font-semibold mb-4">Biomarker breakdown</h3>
                {[
                  { l: "Optimal", v: summary?.optimal || 0, pct: summary ? Math.round((summary.optimal / Math.max(summary.total, 1)) * 100) : 0, c: C.emerald },
                  { l: "Borderline", v: summary?.borderline || 0, pct: summary ? Math.round((summary.borderline / Math.max(summary.total, 1)) * 100) : 0, c: C.amber },
                  { l: "Attention", v: summary?.attention || 0, pct: summary ? Math.round((summary.attention / Math.max(summary.total, 1)) * 100) : 0, c: C.red },
                ].map((row, i) => (
                  <div key={i} className="mb-4">
                    <div className="flex justify-between mb-1.5"><span className="text-sm" style={{ color: C.textSec }}>{row.l}</span><span className="font-mono text-sm font-semibold" style={{ color: row.c }}>{row.v} ({row.pct}%)</span></div>
                    <div className="h-2 rounded-full" style={{ background: "#F3F1ED" }}><div className="h-full rounded-full transition-all duration-1000" style={{ background: row.c, width: `${row.pct}%` }} /></div>
                  </div>
                ))}
              </Card>
              <Card className="p-6 !rounded-2xl" hover={false}>
                <h3 className="font-semibold mb-4 inline-flex items-center gap-2"><ListChecks className="w-4 h-4" style={{ color: C.teal }} aria-hidden /> Top priorities</h3>
                {insights.slice(0, 3).map((ins, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => { setTab("insights"); setExpInsight(i); }}
                    className="p-3.5 rounded-xl mb-2 cursor-pointer hover:shadow-md transition-all w-full text-left"
                    style={{ background: `${sevC[ins.severity]}06`, border: `1px solid ${sevC[ins.severity]}15` }}
                  >
                    <div className="flex gap-2.5 items-center">
                      <span className="text-sm font-semibold" style={{ color: sevC[ins.severity] }}>{ins.title}</span>
                    </div>
                  </button>
                ))}
                {insights.length === 0 && <p className="text-sm" style={{ color: C.textMut }}>No insights yet.</p>}
              </Card>
            </div>
          </div>
        )}

        {tab === "results" && (
          <div>
            <div className="flex gap-2 mb-5 flex-wrap">
              {cats.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFilterCat(c)}
                  className="px-4 py-1.5 rounded-full text-sm font-semibold border transition-all"
                  style={{ background: filterCat === c ? C.teal : C.card, color: filterCat === c ? "white" : C.textSec, borderColor: filterCat === c ? C.teal : C.border }}
                >
                  {c === "all" ? "All" : c}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((bm, i) => {
                const col = statusColors[bm.status] || C.emerald;
                const pct = bm.ref_max ? Math.min(100, Math.max(0, ((bm.value - (bm.ref_min || 0)) / (bm.ref_max - (bm.ref_min || 0))) * 100)) : 50;
                return (
                  <Card key={i} className="p-5 !rounded-2xl">
                    <div className="flex justify-between mb-3"><div><div className="font-semibold">{bm.name}</div><div className="font-mono text-xs" style={{ color: C.textMut }}>{bm.category}</div></div><StatusBadge status={bm.status} /></div>
                    <div className="flex items-baseline gap-1.5 mb-3"><span className="font-mono text-3xl font-bold" style={{ color: col }}>{bm.value}</span><span className="text-sm" style={{ color: C.textMut }}>{bm.unit}</span></div>
                    <div className="relative h-2 rounded-full" style={{ background: "#F3F1ED" }}>
                      <div className="absolute w-3.5 h-3.5 rounded-full border-2 border-white -top-[3px]" style={{ background: col, left: `${Math.min(94, Math.max(2, pct))}%`, transform: "translateX(-50%)", boxShadow: `0 1px 6px ${col}44` }} />
                    </div>
                    <div className="flex justify-between mt-2"><span className="font-mono text-xs" style={{ color: C.textMut }}>{bm.ref_min ?? "—"}</span><span className="font-mono text-xs" style={{ color: C.textMut }}>{bm.ref_max ?? "—"}</span></div>
                    {bm.ai_note && <p className="mt-3 text-xs leading-relaxed p-2 rounded-lg" style={{ background: C.bg, color: C.textSec }}>{bm.ai_note}</p>}
                  </Card>
                );
              })}
            </div>
            {filtered.length === 0 && <p className="text-center py-12" style={{ color: C.textMut }}>No biomarker data yet.</p>}
          </div>
        )}

        {tab === "insights" && (
          <div className="flex flex-col gap-3.5">
            {insights.map((ins, i) => {
              const sc = sevC[ins.severity] || C.teal;
              const isOpen = expInsight === i;
              return (
                <Card key={i} className="!rounded-2xl overflow-hidden" hover={false} style={{ border: isOpen ? `1px solid ${sc}30` : undefined }}>
                  <button
                    type="button"
                    onClick={() => setExpInsight(isOpen ? -1 : i)}
                    className="w-full px-6 py-5 cursor-pointer flex justify-between items-center text-left"
                    style={{ background: isOpen ? `${sc}05` : C.card }}
                  >
                    <div className="flex gap-3.5 items-center min-w-0">
                      <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-sm font-bold" style={{ background: `${sc}08`, color: sc }}>{i + 1}</div>
                      <div className="min-w-0">
                        <div className="font-semibold">{ins.title}</div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold mt-1" style={{ background: `${sc}08`, color: sc }}>{ins.severity} priority</span>
                      </div>
                    </div>
                    <ChevronDown className="w-5 h-5 shrink-0 transition-transform" style={{ color: C.textMut, transform: isOpen ? "rotate(180deg)" : "none" }} aria-hidden />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-6">
                      <p className="text-[15px] leading-relaxed my-4 p-4 rounded-xl" style={{ background: C.bg, color: C.textSec }}>{ins.summary}</p>
                      <div className="text-sm font-bold mb-3 inline-flex items-center gap-2" style={{ color: C.teal }}><Target className="w-4 h-4" /> Recommended actions</div>
                      {(ins.actions || []).map((a, j) => (
                        <div key={j} className="flex gap-3.5 items-start p-4 rounded-xl mb-2" style={{ background: C.bg, border: `1px solid ${C.border}` }}>
                          <div className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold text-white shrink-0" style={{ background: C.teal }}>{j + 1}</div>
                          <span className="text-sm leading-relaxed" style={{ color: C.textSec }}>{a}</span>
                        </div>
                      ))}
                      {ins.related_biomarkers?.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {ins.related_biomarkers.map((b, k) => <span key={k} className="px-2.5 py-1 rounded-lg text-xs font-medium" style={{ background: C.bg, color: C.teal, border: `1px solid ${C.border}` }}>{b}</span>)}
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              );
            })}
            {insights.length === 0 && <p className="text-center py-12" style={{ color: C.textMut }}>No AI insights yet. When your report is ready, guidance will appear here.</p>}
          </div>
        )}

        {tab === "plan" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { t: "Diet", c: C.emerald, items: healthPlan?.diet || [] },
              { t: "Supplements", c: C.coral, items: healthPlan?.supplements || [] },
              { t: "Lifestyle", c: C.teal, items: healthPlan?.lifestyle || [] },
              { t: "Follow-up tests", c: C.amber, items: healthPlan?.followup || [] },
            ].map((sec, i) => (
              <Card key={i} className="p-6 !rounded-2xl" hover={false} style={{ borderTop: `3px solid ${sec.c}` }}>
                <h3 className="font-semibold mb-4">{sec.t}</h3>
                {sec.items.length > 0 ? sec.items.map((item, j) => (
                  <div key={j} className="flex gap-2.5 mb-3"><span className="font-bold" style={{ color: sec.c }}>→</span><span className="text-sm leading-relaxed" style={{ color: C.textSec }}>{item}</span></div>
                )) : <p className="text-sm" style={{ color: C.textMut }}>Awaiting analysis…</p>}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

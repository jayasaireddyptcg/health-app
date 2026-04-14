import React from "react";
import { useNavigate } from "react-router-dom";
import { C, SectionHead, Card, Button, Footer } from "../components/Shared";

const biomarkerCats = [
  { name: "Heart & Vascular", icon: "❤️", count: 14 }, { name: "Liver Function", icon: "🫀", count: 12 },
  { name: "Kidney Health", icon: "🫘", count: 10 }, { name: "Metabolic", icon: "🧬", count: 15 },
  { name: "Thyroid", icon: "🦋", count: 8 }, { name: "Hormones", icon: "⚡", count: 11 },
  { name: "Inflammation", icon: "🔥", count: 7 }, { name: "Vitamins", icon: "💊", count: 13 },
  { name: "Immune System", icon: "🛡️", count: 9 }, { name: "Blood Sugar", icon: "🩸", count: 6 },
];

export default function Landing() {
  const nav = useNavigate();

  const heroBg = "var(--plum)";

  return (
    <div>
      {/* ── HERO ── */}
      <section
        className="relative overflow-hidden min-h-screen flex items-center pt-16"
        data-prana-parallax="0.4"
        style={{ background: "var(--plum)", color: "var(--milk)" }}
      >
        {/* Parallax background layer */}
        <div className="prana-parallax-layer" style={{ background: heroBg }} aria-hidden="true" />
        <div className="relative z-10 max-w-[1140px] mx-auto px-6 py-16 w-full">
          <div className="flex gap-16 items-center flex-wrap">
            <div className="flex-1 min-w-[300px]">
              <span className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold mb-6 border prana-reveal prana-pill" style={{ color: "var(--milk)", borderColor: "var(--plum-light)" }}>
                🇮🇳 India's First AI Health Intelligence Platform
              </span>
              <h1 className="font-display text-5xl md:text-[52px] font-bold leading-[1.08] mt-2 prana-reveal">
                Your blood tells a<br />story. <span style={{ color: "var(--gold)" }}>Let AI</span><br /><span style={{ color: "var(--milk-dim)" }}>read it.</span>
              </h1>
              <p className="mt-6 text-lg max-w-md leading-relaxed prana-reveal" style={{ color: "var(--milk-dim)" }}>
                105+ biomarkers. AI-powered insights tailored to Indian health patterns. Detect diabetes, heart disease, thyroid issues — before they become problems.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 mt-9 prana-reveal">
                <Button onClick={() => nav("/auth")} size="lg">Start Your Journey — ₹1,999/yr</Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="!text-[var(--milk)] !border-[var(--milk-dim)] hover:!bg-white/10"
                  onClick={() => document.getElementById("biomarkers")?.scrollIntoView({ behavior: "smooth" })}
                >
                  See What We Test
                </Button>
              </div>
              <div className="flex gap-8 mt-10 prana-reveal">
                {[
                  { label: "Biomarkers", target: 105, suffix: "+", display: "105+", format: "int" },
                  { label: "Partner Labs", target: 500, suffix: "+", display: "500+", format: "int" },
                  { label: "Members", target: 12000, suffix: "+", display: "12K+", format: "compact" },
                ].map((s) => (
                  <div key={s.label} className="prana-reveal">
                    <div
                      className="font-display text-2xl font-bold prana-countup"
                      style={{ color: "var(--gold)" }}
                      data-countup-target={s.target}
                      data-countup-suffix={s.suffix}
                      data-countup-format={s.format}
                    >
                      {s.display}
                    </div>
                    <div className="text-sm font-medium" style={{ color: C.textMut }}>
                      {s.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="hidden lg:block flex-shrink-0 w-[400px]">
              <Card className="p-7 !rounded-3xl prana-card-dark" style={{ animation: "float 8s ease-in-out infinite", border: "1px solid rgba(255,255,255,0.08)" }}>
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <div className="text-sm font-medium" style={{ color: "var(--milk-dim)" }}>Your Prāna Score</div>
                    <div
                      className="font-display text-6xl font-bold prana-countup prana-reveal"
                      style={{ color: "var(--gold)" }}
                      data-countup-target={78}
                    >
                      78
                    </div>
                  </div>
                  <div className="text-center p-4 rounded-2xl" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
                    <div className="text-xs font-semibold prana-reveal" style={{ color: "var(--milk-dim)" }}>BIO AGE</div>
                    <div
                      className="font-display text-3xl font-bold prana-countup prana-reveal"
                      style={{ color: "var(--gold)" }}
                      data-countup-target={27}
                    >
                      27
                    </div>
                    <div className="text-xs prana-reveal" style={{ color: "var(--milk-dim)" }}>Actual: 32</div>
                  </div>
                </div>
                {[{ n: "Vitamin D", v: "18", u: "ng/mL", c: C.red }, { n: "HbA1c", v: "5.9", u: "%", c: C.amber }, { n: "hs-CRP", v: "4.2", u: "mg/L", c: C.red }].map((b, i) => (
                  <div key={i} className="flex justify-between items-center p-3 rounded-xl mb-2" style={{ background: "rgba(255,255,255,0.06)" }}>
                    <div><div className="text-sm font-semibold">{b.n}</div><div className="font-mono text-xs" style={{ color: "var(--milk-dim)" }}>{b.u}</div></div>
                    <div className="font-mono text-xl font-bold" style={{ color: b.c }}>{b.v}</div>
                  </div>
                ))}
                <div className="mt-3 p-3.5 rounded-xl" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
                  <div className="text-xs font-bold mb-1" style={{ color: "var(--gold)" }}>🤖 AI Insight</div>
                  <div className="text-sm leading-relaxed" style={{ color: "var(--milk-dim)" }}>Pre-diabetic patterns detected. Insulin resistance common in South Asian genetics.</div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section id="how" className="py-24 px-6 border-t" style={{ borderColor: C.border }}>
        <div className="max-w-[1140px] mx-auto">
          <SectionHead tag="How It Works" title={<>Three steps to <span style={{ color: C.teal }}>clarity</span></>} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { s: "01", icon: "📅", t: "Subscribe & Schedule", d: "Pick your plan. We detect your location and find the nearest partner lab — or send a phlebotomist to your door." },
              { s: "02", icon: "🩸", t: "Quick Blood Draw", d: "One draw. 15 minutes. 105+ biomarkers across heart, liver, kidney, metabolic, thyroid, hormones, vitamins." },
              { s: "03", icon: "🤖", t: "AI Reads Your Report", d: "Gemini AI analyzes every marker, detects patterns, flags risks, and creates a personalized Indian health plan." },
            ].map((item, i) => (
              <Card key={i} className="p-9 !rounded-2xl relative overflow-hidden">
                <div className="absolute top-4 right-5 font-display text-7xl font-extrabold opacity-[0.04]">{item.s}</div>
                <div className="w-13 h-13 rounded-xl flex items-center justify-center text-2xl mb-5" style={{ background: "rgba(10,147,150,0.06)" }}>{item.icon}</div>
                <h3 className="font-display text-xl font-semibold mb-2">{item.t}</h3>
                <p className="text-[15px] leading-relaxed" style={{ color: C.textSec }}>{item.d}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ── WHY INDIA ── */}
      <section className="py-20 px-6 border-t" style={{ background: "var(--milk)", borderColor: C.border }}>
        <div className="max-w-[1140px] mx-auto">
          <SectionHead tag="The Problem" title={<>India has a <span style={{ color: C.coral }}>silent health crisis</span></>} />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
            {[{ s: "77%", l: "Vitamin D deficient", c: C.amber }, { s: "101M", l: "Diabetics undiagnosed", c: C.red }, { s: "1 in 4", l: "Die of heart disease", c: C.red }, { s: "42%", l: "Women are anemic", c: C.coral }].map((s, i) => (
              <Card key={i} className="p-7 text-center !rounded-2xl">
                <div className="font-display text-4xl font-bold" style={{ color: s.c }}>{s.s}</div>
                <div className="text-sm mt-2 leading-relaxed" style={{ color: C.textSec }}>{s.l}</div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ── BIOMARKERS ── */}
      <section id="biomarkers" className="py-24 px-6 border-t" style={{ borderColor: C.border }}>
        <div className="max-w-[1140px] mx-auto">
          <SectionHead tag="What We Test" title={<>105+ biomarkers across <span style={{ color: C.teal }}>10 categories</span></>} />
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {biomarkerCats.map((c, i) => (
              <Card key={i} className="p-4 flex items-center gap-3 !rounded-xl cursor-pointer">
                <span className="text-2xl">{c.icon}</span>
                <div><div className="text-sm font-semibold">{c.name}</div><div className="font-mono text-xs" style={{ color: C.textMut }}>{c.count} markers</div></div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRICING ── */}
      <section id="pricing" className="py-24 px-6 border-t" style={{ background: "var(--plum)", borderColor: C.border, color: "var(--milk)" }}>
        <div className="max-w-[780px] mx-auto">
          <SectionHead tag="Pricing" title={<>One plan. <span style={{ color: C.teal }}>Everything included.</span></>} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              { name: "Annual", price: "₹1,999", per: "/year", hl: true, badge: "MOST POPULAR", features: ["1× blood draw (105+ biomarkers)", "AI analysis + health score", "Personalized health plan", "Bio-age calculation", "Nearest lab scheduling", "Concierge support"] },
              { name: "Bi-Annual", price: "₹3,499", per: "/year", hl: false, badge: "RECOMMENDED", features: ["2× blood draws/year", "Everything in Annual", "6-month trend tracking", "Priority scheduling", "Specialist referrals"] },
            ].map((p, i) => (
              <div key={i} className={`rounded-3xl p-9 relative ${p.hl ? "prana-card-dark" : "prana-card-light"}`} style={{ border: p.hl ? `2px solid ${C.teal}` : `1px solid ${C.border}` }}>
                {p.badge && <div className="absolute -top-px right-6 px-4 py-1.5 rounded-b-lg text-xs font-bold tracking-wide" style={{ background: p.hl ? "var(--gold)" : "var(--milk)", color: p.hl ? "var(--plum)" : "var(--plum-mid)" }}>{p.badge}</div>}
                <h3 className="font-display text-xl font-semibold mt-2">{p.name}</h3>
                <div className="flex items-baseline gap-1 mt-1 mb-7">
                  <span className="font-display text-5xl font-bold" style={{ color: C.teal }}>{p.price}</span>
                  <span style={{ color: p.hl ? "var(--milk-dim)" : C.textMut }}>{p.per}</span>
                </div>
                <div className="flex flex-col gap-3.5 mb-8">
                  {p.features.map((f, j) => <div key={j} className="flex gap-2.5"><span className="font-bold" style={{ color: C.teal }}>✓</span><span className="text-sm" style={{ color: p.hl ? "var(--milk)" : C.textSec }}>{f}</span></div>)}
                </div>
                <Button variant={p.hl ? "primary" : "outline"} className="w-full" onClick={() => nav("/auth")}>{p.hl ? "Start Testing" : "Choose Plan"}</Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOR LABS ── */}
      <section className="py-20 px-6 border-t" style={{ borderColor: C.border }}>
        <div className="max-w-[800px] mx-auto">
          <Card className="p-14 !rounded-3xl text-center" style={{ background: "var(--milk)", border: "1px solid var(--milk-dim)" }}>
            <div className="text-5xl mb-4">🔬</div>
            <h2 className="font-display text-3xl font-semibold mb-3">Are you a <span style={{ color: C.teal }}>diagnostic lab?</span></h2>
            <p className="text-base max-w-lg mx-auto mb-8 leading-relaxed" style={{ color: C.textSec }}>Join our partner network. We bring subscribers — you handle the science.</p>
            <Button onClick={() => nav("/lab-info")} size="lg">Register Your Lab →</Button>
          </Card>
        </div>
      </section>

      <Footer />
      <style>{`@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}`}</style>
    </div>
  );
}

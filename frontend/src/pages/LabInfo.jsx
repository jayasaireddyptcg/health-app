import React from "react";
import { useNavigate } from "react-router-dom";
import { C, SectionHead, Card, Button, Footer } from "../components/Shared";

export default function LabInfo() {
  const nav = useNavigate();
  return (
    <div className="min-h-screen pt-16" style={{ background: C.bg }}>
      <div className="max-w-[1140px] mx-auto px-6 py-20">
        <SectionHead tag="For Diagnostic Labs"
          title={<>Partner with <span style={{ color: C.teal }}>Prāna Health</span></>}
          sub="We bring subscribers — you provide diagnostic excellence. Guaranteed payments, zero overhead." />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-14">
          {[
            { i: "📦", t: "Steady Orders", d: "Blood draw orders from subscribers in your pincode area. No marketing needed." },
            { i: "💰", t: "Guaranteed Pay", d: "We collect upfront. You get paid per order — on time, every time." },
            { i: "🤖", t: "Zero AI Overhead", d: "We handle analysis and patient communication. You focus on collection." },
            { i: "📈", t: "Grow Business", d: "Featured as a verified Prāna Health partner. Premium clientele." },
            { i: "📱", t: "Simple Dashboard", d: "Receive orders, upload results — one clean interface." },
            { i: "🏠", t: "Home Collection Revenue", d: "Earn ₹199 extra per home visit order through our platform." },
          ].map((item, i) => (
            <Card key={i} className="p-7 !rounded-2xl">
              <div className="text-4xl mb-3">{item.i}</div>
              <h3 className="font-semibold text-lg mb-2">{item.t}</h3>
              <p className="text-sm leading-relaxed" style={{ color: C.textSec }}>{item.d}</p>
            </Card>
          ))}
        </div>

        <div className="text-center">
          <Button onClick={() => nav("/auth")} size="lg" className="!text-lg !px-12">Register Your Lab — It's Free →</Button>
          <p className="text-sm mt-3" style={{ color: C.textMut }}>NABL/state-licensed · Free registration · Orders within 48 hours</p>
        </div>
      </div>
      <Footer />
    </div>
  );
}

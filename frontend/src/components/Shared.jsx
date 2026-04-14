/**
 * Prāna Health — Shared Components
 */
import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Menu, Loader2 } from "lucide-react";
import useAuthStore from "../context/AuthStore";

// ── Colors ──
export const C = {
  teal: "#C9A96E", tealDark: "#381932", tealLight: "#E8DDD0",
  coral: "#7A3D63", coralDark: "#5A2848",
  emerald: "#C9A96E", red: "#7A3D63", amber: "#C9A96E",
  text: "#381932", textSec: "#5A2848", textMut: "#7A3D63",
  bg: "#FFF3E6", card: "#FFFFFF", border: "#E8DDD0",
};

export const statusColors = {
  optimal: C.emerald, low: C.red, high: C.red,
  elevated: C.amber, borderline: C.amber, critical: C.red,
};

export function PageSpinner({ label = "Loading…", className = "" }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 py-16 ${className}`} style={{ color: C.textMut }}>
      <Loader2 className="w-9 h-9 animate-spin" style={{ color: C.teal }} aria-hidden />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

// ── Logo ──
export function Logo({ size = "md", onClick }) {
  const s = size === "lg" ? 44 : 36;
  const fs = size === "lg" ? 22 : 17;
  return (
    <div onClick={onClick} className="flex items-center gap-2.5 cursor-pointer select-none">
      <div
        className="flex items-center justify-center rounded-xl text-white font-extrabold"
        style={{ width: s, height: s, fontSize: fs, background: C.tealDark }}
      >प्</div>
      <div>
        <div className="font-display font-semibold leading-none" style={{ fontSize: size === "lg" ? 22 : 18 }}>Prāna</div>
        <div className="uppercase tracking-[3px] font-semibold" style={{ fontSize: size === "lg" ? 11 : 9.5, color: C.textMut }}>HEALTH</div>
      </div>
    </div>
  );
}

// ── Navbar ──
export function Navbar() {
  const { user, isAuthenticated, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  const links = [
    { label: "How It Works", to: "/#how" },
    { label: "Biomarkers", to: "/#biomarkers" },
    { label: "Pricing", to: "/#pricing" },
    { label: "For Labs", to: "/lab-info" },
  ];

  const dashPath = user?.role === "lab" ? "/lab" : user?.role === "admin" ? "/admin" : "/dashboard";

  return (
    <nav className="prana-header fixed top-0 left-0 right-0 z-50 backdrop-blur-xl border-b" style={{ borderColor: "rgba(255,255,255,0.16)" }}>
      <div className="max-w-[1180px] mx-auto px-6 h-16 flex items-center justify-between prana-header-inner">
        <Logo onClick={() => navigate("/")} />
        <div className="hidden md:flex items-center gap-1">
          {links.map(l => (
            <Link key={l.label} to={l.to} className="px-4 py-2 text-sm font-medium rounded-lg transition-colors hover:bg-white/10" style={{ color: "var(--milk)" }}>{l.label}</Link>
          ))}
        </div>
        <div className="flex items-center gap-2.5">
          {isAuthenticated ? (
            <>
              <button type="button" onClick={() => navigate(dashPath)} className="hidden md:inline-flex text-sm px-4 py-2 border font-semibold transition-all prana-btn-outline" style={{ color: "var(--milk)", borderColor: "var(--plum-light)" }}>Dashboard</button>
              <button type="button" onClick={() => { void logout().then(() => navigate("/")); }} className="text-sm font-medium px-3 py-2 rounded-lg transition-colors hover:bg-white/10" style={{ color: "var(--milk)" }}>Logout</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => navigate("/auth")} className="text-sm font-medium px-3 py-2 rounded-lg transition-colors hover:bg-white/10" style={{ color: "var(--milk)" }}>Log in</button>
              <button type="button" onClick={() => navigate("/auth")} className="hidden md:inline-flex text-sm px-5 py-2 transition-all prana-btn-primary">Get Started</button>
            </>
          )}
          <button type="button" onClick={() => setOpen(!open)} className="md:hidden p-2 rounded-lg hover:bg-white/10" aria-label="Open menu">
            <Menu className="w-5 h-5" style={{ color: "var(--milk)" }} />
          </button>
        </div>
      </div>
      {open && (
        <div className="md:hidden border-t px-6 py-3" style={{ background: "var(--plum-mid)", borderColor: "rgba(255,255,255,0.12)" }}>
          {links.map(l => (
            <Link key={l.label} to={l.to} onClick={() => setOpen(false)} className="block py-3 text-base border-b" style={{ color: "var(--milk)", borderColor: "rgba(255,255,255,0.12)" }}>{l.label}</Link>
          ))}
          {!isAuthenticated && (
            <button type="button" onClick={() => { setOpen(false); navigate("/auth"); }} className="w-full mt-4 py-3 prana-btn-primary">Get Started</button>
          )}
        </div>
      )}
    </nav>
  );
}

// ── Status Badge ──
export function StatusBadge({ status }) {
  const col = statusColors[status] || C.emerald;
  const bg = `${col}15`;
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold prana-pill" style={{ background: bg, color: col }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: col }} />
      {status}
    </span>
  );
}

// ── Order Status Badge ──
const orderStatusMap = {
  pending: { label: "Pending", color: C.amber },
  scheduled: { label: "Scheduled", color: "#3B82F6" },
  sample_collected: { label: "Collected", color: "#8B5CF6" },
  results_uploaded: { label: "Uploaded", color: C.emerald },
  ai_analyzing: { label: "AI Analyzing", color: C.teal },
  completed: { label: "Completed", color: C.emerald },
  cancelled: { label: "Cancelled", color: C.red },
};

export function OrderStatusBadge({ status }) {
  const s = orderStatusMap[status] || { label: status, color: C.textMut };
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold prana-pill" style={{ background: `${s.color}12`, color: s.color }}>
      {s.label}
    </span>
  );
}

// ── Section Header ──
export function SectionHead({ tag, title, sub, align = "center" }) {
  return (
    <div className={`mb-14 prana-reveal ${align === "center" ? "text-center max-w-xl mx-auto" : ""}`}>
      {tag && <div className="text-xs font-bold tracking-[2.5px] uppercase mb-3" style={{ color: C.teal }}>{tag}</div>}
      <h2 className="font-display text-3xl md:text-4xl font-semibold leading-tight">{title}</h2>
      {sub && <p className="mt-3 text-lg leading-relaxed" style={{ color: C.textSec }}>{sub}</p>}
    </div>
  );
}

// ── Card ──
export function Card({ children, className = "", hover = true, ...props }) {
  return (
    <div
      className={`prana-card-light border rounded-2xl prana-reveal prana-stagger-item transition-all duration-300 ${hover ? "hover:-translate-y-0.5" : ""} ${className}`}
      style={{ borderColor: C.border }}
      {...props}
    >
      {children}
    </div>
  );
}

// ── Button ──
export function Button({ children, variant = "primary", size = "md", className = "", ...props }) {
  const base = "inline-flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer";
  const sizes = { sm: "px-5 py-2 text-sm", md: "px-8 py-3.5 text-[15px]", lg: "px-10 py-4 text-base" };
  const variants = {
    primary: `prana-btn-primary hover:-translate-y-0.5`,
    outline: `prana-btn-outline border`,
    ghost: `hover:bg-gray-100`,
  };
  const bg = variant === "primary" ? {} : variant === "outline" ? {} : { color: C.textSec };

  return (
    <button type="button" className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} style={bg} {...props}>
      {children}
    </button>
  );
}

// ── Input ──
export function Input({ label, className = "", ...props }) {
  return (
    <div className={className}>
      {label && <label className="block text-sm font-semibold mb-1.5" style={{ color: C.textMut }}>{label}</label>}
      <input
        className="w-full px-4 py-3 border-[1.5px] rounded-xl text-sm outline-none transition-all focus:ring-2 focus:ring-[var(--milk-dim)]"
        style={{ borderColor: C.border, background: C.card }}
        {...props}
      />
    </div>
  );
}

export function Select({ label, children, className = "", ...props }) {
  return (
    <div className={className}>
      {label && <label className="block text-sm font-semibold mb-1.5" style={{ color: C.textMut }}>{label}</label>}
      <select
        className="w-full px-4 py-3 border-[1.5px] rounded-xl text-sm outline-none appearance-none cursor-pointer transition-all focus:ring-2 focus:ring-[var(--milk-dim)]"
        style={{ borderColor: C.border, background: C.card }}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

function navLinkActive(to, pathname) {
  if (to === "/dashboard") return pathname === "/dashboard";
  if (to === "/subscribe") return pathname === "/subscribe";
  if (to === "/admin") return pathname === "/admin" || pathname.startsWith("/admin/");
  if (to === "/lab") return pathname === "/lab";
  if (to === "/lab/reports") return pathname === "/lab/reports" || pathname.startsWith("/lab/reports/");
  return pathname === to || pathname.startsWith(`${to}/`);
}

// ── App Bar (authenticated pages) ──
export function AppBar() {
  const { user, isAuthenticated, logout, subscription, subscriptionLoading } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  if (!isAuthenticated) return null;

  const isLab = user?.role === "lab";
  const isAdmin = user?.role === "admin";
  const inTrial = !!user?.in_trial;
  const subInactive =
    !isLab &&
    !isAdmin &&
    !subscriptionLoading &&
    (!subscription || subscription.status !== "active");

  const patientLinks = [
    { label: "Dashboard", to: "/dashboard" },
    { label: "Schedule", to: "/schedule" },
    { label: "Reports", to: "/reports" },
    { label: "Orders", to: "/orders" },
    { label: "Subscription", to: "/subscribe", badge: subInactive && !inTrial },
    { label: "Profile", to: "/profile" },
  ];

  const labLinks = [
    { label: "Orders", to: "/lab" },
    { label: "Lab Reports", to: "/lab/reports" },
  ];

  const adminLinks = [{ label: "Admin", to: "/admin" }];

  const links = isAdmin ? adminLinks : isLab ? labLinks : patientLinks;

  return (
    <nav className="prana-header sticky top-0 z-50 border-b backdrop-blur-xl" style={{ borderColor: "rgba(255,255,255,0.16)" }}>
      <div className="max-w-[1180px] mx-auto px-6 h-14 flex items-center justify-between gap-4 prana-header-inner">
        <div className="flex items-center gap-4 min-w-0">
          <Logo onClick={() => navigate(isAdmin ? "/admin" : isLab ? "/lab" : "/dashboard")} />
          <div className="hidden md:flex items-center gap-0.5 flex-wrap">
            {links.map(l => {
              const active = navLinkActive(l.to, location.pathname);
              return (
                <button
                  type="button"
                  key={l.to}
                  onClick={() => navigate(l.to)}
                  className="relative px-3 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
                  style={{ color: "var(--milk)", background: active ? "rgba(255,255,255,0.14)" : "transparent" }}
                >
                  {l.label}
                  {l.badge && (
                    <span className="absolute top-1.5 right-1 w-2 h-2 rounded-full" style={{ background: "var(--gold)" }} aria-hidden />
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:block text-sm font-medium truncate max-w-[120px]" style={{ color: "var(--milk-dim)" }} title={user?.name}>
            {user?.name?.split(" ")[0]}
          </span>
          <button
            type="button"
            onClick={() => { void logout().then(() => navigate("/")); }}
            className="px-4 py-2 text-sm font-semibold border transition-all prana-btn-outline"
            style={{ color: "var(--milk)", borderColor: "var(--plum-light)" }}
          >
            Logout
          </button>
        </div>
      </div>
    </nav>
  );
}

// ── Footer ──
export function Footer() {
  return (
    <footer className="border-t py-8 px-6" style={{ borderColor: C.border }}>
      <div className="max-w-[1140px] mx-auto flex justify-between items-center flex-wrap gap-3">
        <Logo />
        <p className="text-sm" style={{ color: C.textMut }}>© 2026 Prāna Health Pvt. Ltd. · Mumbai, India</p>
      </div>
    </footer>
  );
}

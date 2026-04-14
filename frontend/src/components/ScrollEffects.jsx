import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";

// ScrollEffects:
// - IO for reveal + stagger + count-up
// - scroll listener for header transition + progress bar + parallax
// - hashchange/click helper for smooth anchor scrolling with easing
export default function ScrollEffects() {
  const location = useLocation();

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    const progressEl = document.getElementById("prana-scroll-progress");
    const headers = Array.from(document.querySelectorAll(".prana-header"));

    const parallaxSections = Array.from(document.querySelectorAll("[data-prana-parallax]"));
    const parallaxLayers = Array.from(document.querySelectorAll(".prana-parallax-layer"));

    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

    const getHeaderOffset = () => {
      const h = headers[0];
      return h ? Math.round(h.getBoundingClientRect().height) + 10 : 10;
    };

    const animateScrollToY = (targetY) => {
      if (reduced) {
        window.scrollTo(0, targetY);
        return;
      }

      const startY = window.scrollY || document.documentElement.scrollTop || 0;
      const delta = targetY - startY;
      const duration = 550;
      const start = performance.now();

      const raf = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = easeOutCubic(t);
        window.scrollTo(0, startY + delta * eased);
        if (t < 1) requestAnimationFrame(raf);
      };

      requestAnimationFrame(raf);
    };

    const animateToHash = (hash) => {
      const id = String(hash || "").replace("#", "");
      if (!id) return false;

      const el = document.getElementById(id);
      if (!el) return false;

      const rect = el.getBoundingClientRect();
      const targetY = rect.top + (window.scrollY || 0) - getHeaderOffset();
      animateScrollToY(Math.max(0, targetY));
      return true;
    };

    const tryAnimateToHash = (hash, attempt = 0) => {
      const ok = animateToHash(hash);
      if (ok) return;
      if (attempt >= 10) return;
      setTimeout(() => tryAnimateToHash(hash, attempt + 1), 50);
    };

    // Hash / anchor smooth scrolling with easing.
    // - Same-page hash links: prevent jump and animate immediately when possible.
    // - Cross-page hash links: let router navigate, then animate on `hashchange`.
    const onDocClickCapture = (e) => {
      const a = e.target?.closest?.("a[href]");
      if (!a) return;
      const href = a.getAttribute("href") || "";
      if (!href.includes("#")) return;

      const url = (() => {
        try {
          return new URL(href, window.location.href);
        } catch {
          return null;
        }
      })();
      if (!url?.hash) return;

      const samePath = url.pathname === window.location.pathname;
      if (!samePath) return;

      const el = document.getElementById(url.hash.slice(1));
      if (!el) return;

      e.preventDefault();
      window.history.pushState(null, "", `${url.pathname}${url.hash}`);
      tryAnimateToHash(url.hash);
    };

    document.addEventListener("click", onDocClickCapture, true);
    const onHashChange = () => {
      // After route changes, target nodes may not exist immediately.
      setTimeout(() => tryAnimateToHash(window.location.hash), 60);
    };
    window.addEventListener("hashchange", onHashChange);

    if (window.location.hash) setTimeout(() => tryAnimateToHash(window.location.hash), 60);

    // Scroll listener: progress bar + header shadow + parallax.
    let scrollRaf = 0;
    let parallaxIdleTimer = 0;

    const updateScrollEffects = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;

      // 4) Sticky header transition: shadow/backdrop intensity with scroll depth.
      const isScrolled = y > 8;
      headers.forEach((h) => h.classList.toggle("is-scrolled", isScrolled));

      // 5) Scroll progress indicator.
      if (progressEl) {
        const doc = document.documentElement;
        const scrollMax = Math.max(1, doc.scrollHeight - window.innerHeight);
        const p = Math.min(1, Math.max(0, y / scrollMax));
        progressEl.style.width = `${p * 100}%`;
      }

      // 2) Parallax backgrounds.
      if (!reduced && parallaxSections.length && parallaxLayers.length) {
        parallaxLayers.forEach((layer) => {
          layer.classList.add("is-animating");
        });

        parallaxSections.forEach((section) => {
          const speed = parseFloat(section.getAttribute("data-prana-parallax")) || 0.4;
          const rect = section.getBoundingClientRect();
          // Subtle offset based on section's position in the viewport.
          const offset = rect.top * speed * -0.06;
          const layers = section.querySelectorAll(".prana-parallax-layer");
          layers.forEach((layer) => {
            layer.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
          });
        });

        clearTimeout(parallaxIdleTimer);
        parallaxIdleTimer = window.setTimeout(() => {
          parallaxLayers.forEach((layer) => layer.classList.remove("is-animating"));
        }, 160);
      }
    };

    const onScroll = () => {
      if (scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = 0;
        updateScrollEffects();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    updateScrollEffects();

    // IntersectionObserver effects: reveal + stagger + count-up.
    // Skip motion when user prefers reduced motion.
    const countupEls = Array.from(document.querySelectorAll(".prana-countup[data-countup-target]"));

    const formatCountValue = (el, value) => {
      const suffix = el.getAttribute("data-countup-suffix") || "";
      const prefix = el.getAttribute("data-countup-prefix") || "";
      const fmt = el.getAttribute("data-countup-format") || "int";
      const decimals = parseInt(el.getAttribute("data-countup-decimals") || "0", 10);

      if (fmt === "compact") {
        const compact = new Intl.NumberFormat("en", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(value);
        return `${prefix}${compact}${suffix}`;
      }
      if (fmt === "decimal") {
        return `${prefix}${value.toFixed(decimals)}${suffix}`;
      }
      // Default: integer.
      return `${prefix}${Math.round(value)}${suffix}`;
    };

    if (reduced) {
      // In reduced motion mode:
      // - reveal immediately via CSS
      // - show final count values immediately (do not count from 0)
      countupEls.forEach((el) => {
        const target = Number(el.getAttribute("data-countup-target"));
        if (Number.isFinite(target)) el.textContent = formatCountValue(el, target);
      });
    } else {
      // Set count-up initial display to 0 (hidden by reveal when applicable).
      countupEls.forEach((el) => {
        const target = Number(el.getAttribute("data-countup-target"));
        if (!Number.isFinite(target)) return;
        el.textContent = formatCountValue(el, 0);
      });
    }

    // Stagger containers: detect grid/flex parents that contain Card items.
    const staggerItems = Array.from(document.querySelectorAll(".prana-stagger-item"));
    const staggerItemSet = new Set();
    const staggerContainers = new Set();

    staggerItems.forEach((item) => {
      const parent = item.parentElement;
      if (!parent) return;
      const cls = parent.getAttribute("class") || "";
      const looksLikeLayout = cls.includes("grid") || cls.includes("flex") || cls.includes("list");
      if (!looksLikeLayout) return;

      const children = Array.from(parent.querySelectorAll(":scope > .prana-stagger-item"));
      if (children.length >= 3) {
        children.forEach((c, idx) => {
          staggerItemSet.add(c);
          c.style.setProperty("--stagger-index", String(idx));
          c.style.setProperty("--stagger-step", "70ms");
        });
        staggerContainers.add(parent);
      }
    });

    const ioReveal = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-revealed", "prana-is-animating");
          window.setTimeout(() => entry.target.classList.remove("prana-is-animating"), 620);
          ioReveal.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -10% 0px" }
    );

    const ioStagger = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const container = entry.target;
          container.classList.add("is-stagger-revealed");

          const children = Array.from(container.querySelectorAll(":scope > .prana-stagger-item"));
          children.forEach((child) => {
            child.classList.add("is-revealed", "prana-is-animating");
            window.setTimeout(() => child.classList.remove("prana-is-animating"), 620);
          });

          ioStagger.unobserve(container);
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -10% 0px" }
    );

    const animateCountUp = (el) => {
      const target = Number(el.getAttribute("data-countup-target"));
      if (!Number.isFinite(target)) return;
      if (el.dataset.pranaCounted === "1") return;
      el.dataset.pranaCounted = "1";

      const duration = 560;
      const start = performance.now();
      const from = 0;
      const to = target;

      const raf = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = easeOutCubic(t);
        const v = from + (to - from) * eased;
        el.textContent = formatCountValue(el, v);
        if (t < 1) requestAnimationFrame(raf);
      };

      requestAnimationFrame(raf);
    };

    const ioCount = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          animateCountUp(entry.target);
          ioCount.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -10% 0px" }
    );

    // Setup observations.
    // Reveal sections + any elements tagged for reveal.
    const autoSectionReveal = Array.from(document.querySelectorAll("section"));
    const autoContentReveal = Array.from(document.querySelectorAll(".min-h-screen > *"));

    // Tag major blocks for reveal (even in reduced motion mode, CSS will make them visible).
    autoSectionReveal.forEach((s) => s.classList.add("prana-reveal"));
    autoContentReveal.forEach((el) => {
      if (staggerContainers.has(el)) return;
      el.classList.add("prana-reveal");
    });

    if (!reduced) {
      const revealElsNow = Array.from(document.querySelectorAll(".prana-reveal"));
      const filteredRevealEls = revealElsNow.filter((el) => !staggerItemSet.has(el));

      filteredRevealEls.forEach((el) => ioReveal.observe(el));
      staggerContainers.forEach((c) => ioStagger.observe(c));
      countupEls.forEach((el) => ioCount.observe(el));
    } else {
      // No stagger: CSS reduced-motion disables motion, so show everything.
      // No count-up animation: we already set final values.
    }

    return () => {
      document.removeEventListener("click", onDocClickCapture, true);
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("scroll", onScroll);
      ioReveal.disconnect();
      ioStagger.disconnect();
      ioCount.disconnect();
    };
  }, [location.pathname]);

  return (
    <div
      id="prana-scroll-progress"
      className="prana-scroll-progress"
      style={{ background: "#0A9396" }}
      aria-hidden="true"
    />
  );
}


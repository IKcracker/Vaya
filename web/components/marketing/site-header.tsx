"use client";

import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

const navItems = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#riders", label: "For riders" },
  { href: "#routes", label: "Routes" },
  { href: "#drivers", label: "For drivers" },
  { href: "#safety", label: "Safety" },
];

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const closeMobileNav = () => setMobileOpen(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // The header floats over the dark hero photo: transparent at the top of the page,
  // a blurred ink bar once the page scrolls under it.
  const elevated = scrolled || mobileOpen;

  return (
    <header
      data-surface="ink"
      className={`fixed inset-x-0 top-0 z-50 border-b transition-[background-color,box-shadow,border-color] duration-300 ${elevated ? "header-elevated border-ink-line/70! bg-ink/90 backdrop-blur-xl" : "border-transparent! bg-transparent"}`}>
      <div
        className={`mx-auto flex max-w-[1280px] items-center justify-between px-5 transition-[height] duration-300 sm:px-8 lg:px-10 ${elevated ? "h-16" : "h-16 sm:h-[76px]"}`}>
        <Link
          href="/"
          className="group inline-flex items-center gap-2.5 rounded-xl"
          aria-label="Vaya home"
          onClick={closeMobileNav}>
          <span
            aria-hidden="true"
            className="grid size-9 place-items-center rounded-xl bg-lime text-[17px] font-black leading-none tracking-[-.06em] text-on-lime transition-transform duration-200 group-hover:-rotate-6">
            v.
          </span>
          <span className="inline-flex items-baseline text-[23px] font-extrabold leading-none tracking-[-.05em] text-on-ink">
            vaya
            <span className="text-lime transition-transform duration-200 group-hover:-translate-y-0.5">.</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-8 text-[13px] font-semibold text-on-ink-muted lg:flex" aria-label="Primary navigation">
          {navItems.map((item) => (
            <a key={item.href} href={item.href} className="nav-link">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 sm:flex">
          <a
            href="#drivers"
            className="inline-flex h-10 items-center rounded-full px-4 text-[13px] font-semibold text-on-ink transition-colors duration-200 hover:bg-white/10">
            Drive with Vaya
          </a>
          <a
            href="#download"
            className="group button-lift inline-flex h-10 items-center gap-1.5 rounded-full bg-lime px-5 text-[13px] font-bold text-on-lime shadow-[0_8px_24px_rgba(212,255,58,.22)] hover:bg-lime-pressed hover:shadow-[0_10px_30px_rgba(212,255,58,.32)]">
            Get the app
            <ArrowRight size={15} className="arrow-shift" />
          </a>
        </div>

        <div className="relative sm:hidden">
          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            onClick={() => setMobileOpen((open) => !open)}
            className="button-lift grid size-10 place-items-center rounded-full border border-white/15! bg-white/10 text-on-ink backdrop-blur-md hover:bg-white/15">
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>

          {mobileOpen ? (
            <div
              id="mobile-navigation"
              className="mobile-menu-enter absolute right-0 top-13 w-[min(300px,calc(100vw-2.5rem))] rounded-3xl border border-ink-line! bg-ink p-2 shadow-[0_24px_60px_rgba(0,0,0,.45)]">
              <nav className="grid text-[15px] font-semibold text-on-ink-muted" aria-label="Mobile navigation">
                {navItems.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={closeMobileNav}
                    className="flex items-center justify-between rounded-2xl px-4 py-3 transition-colors hover:bg-ink-raised hover:text-on-ink">
                    {item.label}
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-ink-line" />
                  </a>
                ))}
              </nav>
              <a
                href="#download"
                onClick={closeMobileNav}
                className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full bg-lime px-4 text-[14px] font-bold text-on-lime hover:bg-lime-pressed">
                Get the app
                <ArrowRight size={16} />
              </a>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

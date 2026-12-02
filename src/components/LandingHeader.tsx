"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { en } from "@/lib/i18n";

export function LandingHeader() {
  const { welcome } = en;
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinks = [
    { href: "#about", label: welcome.nav.about },
    { href: "#journey", label: welcome.nav.journey },
    { href: "#trust", label: welcome.nav.trust },
    { href: "#clinics", label: welcome.nav.clinics },
    { href: "#care-notice", label: welcome.nav.careNotice },
  ] as const;

  return (
    <header className="sticky top-0 z-50 border-b border-[#230A49]/10 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between gap-4 px-6 lg:px-10">
        <BrandMark variant="compact" href="/" />

        <nav
          aria-label={welcome.nav.ariaLabel}
          className="hidden items-center gap-8 text-sm font-semibold text-[#230A49] md:flex"
        >
          {navLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="transition-colors hover:text-[#5B21B6]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="hidden min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm font-semibold text-[#230A49] transition-colors hover:bg-[#F5F0FA] sm:inline-flex"
          >
            {welcome.nav.signIn}
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#5B21B6] px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(91,33,182,0.5)] transition-colors hover:bg-[#4B1D8C] sm:px-5"
          >
            {welcome.nav.getStarted}
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="landing-mobile-menu"
            aria-label={
              menuOpen ? welcome.nav.closeMenu : welcome.nav.openMenu
            }
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#230A49]/15 text-[#230A49] transition-colors hover:bg-[#F5F0FA] md:hidden"
          >
            {menuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div
          id="landing-mobile-menu"
          className="border-t border-[#230A49]/10 bg-white px-6 pb-6 pt-4 shadow-lg md:hidden"
        >
          <nav
            aria-label={welcome.nav.mobileMenuLabel}
            className="flex flex-col gap-1"
          >
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-11 items-center rounded-2xl px-3 text-sm font-semibold text-[#230A49] transition-colors hover:bg-[#F5F0FA] hover:text-[#5B21B6]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-[#230A49]/10 pt-4">
            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="mh-btn-secondary w-full text-sm"
            >
              {welcome.nav.signIn}
            </Link>
            <Link
              href="/register"
              onClick={() => setMenuOpen(false)}
              className="mh-btn-primary w-full text-sm"
            >
              {welcome.nav.getStarted}
            </Link>
            <Link
              href="/clinic/login"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center justify-center rounded-full text-sm font-semibold text-[#5B21B6] underline underline-offset-4 hover:text-[#230A49]"
            >
              {welcome.hero.clinicCta}
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}

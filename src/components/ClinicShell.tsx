"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { SignOutButton } from "@/components/SignOutButton";
import type { UserRole } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";

interface ClinicShellProps {
  role: UserRole;
  isDesignatedVerifier: boolean;
  email: string;
  clinicName: string | null;
  children: React.ReactNode;
}

export function ClinicShell({
  role,
  isDesignatedVerifier,
  email,
  clinicName,
  children,
}: ClinicShellProps) {
  const pathname = usePathname();
  const isAccountHolder = role === "CLINIC_ACCOUNT_HOLDER";
  const roleLabel = isAccountHolder
    ? en.clinicHome.roleAccountHolder
    : en.clinicHome.roleHealthcareWorker;

  const navLinks = isAccountHolder
    ? [
        { href: "/clinic", label: en.clinicNav.overview },
        { href: "/clinic/requests", label: en.clinicNav.requests },
        { href: "/clinic/records", label: en.clinicRecords.navLabel },
        { href: "/clinic/staff", label: en.clinicNav.staff },
      ]
    : [
        { href: "/clinic", label: en.clinicNav.overview },
        { href: "/clinic/records", label: en.clinicRecords.navLabel },
        {
          href: "/clinic/correction-requests",
          label: en.clinicRecords.correctionsNavLabel,
        },
        {
          href: "/clinic/reminders",
          label: en.clinicReminders.navLabel,
        },
      ];

  return (
    <div className="flex flex-1 flex-col bg-[var(--bg-ivory)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-[var(--brand-purple)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        {en.common.skipToMain}
      </a>

      <header className="sticky top-0 z-30 border-b border-[#230A49]/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <BrandMark variant="compact" href="/clinic" />
            {clinicName ? (
              <span className="hidden text-sm font-semibold text-[var(--brand-plum)] lg:inline">
                · {clinicName}
              </span>
            ) : null}
            <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
              {roleLabel}
            </span>
            {isDesignatedVerifier ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3 py-1 text-xs font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{en.clinicHome.designatedVerifierBadge}</span>
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-[var(--text-muted)] md:inline">
              {email}
            </span>
            <SignOutButton className="inline-flex min-h-10 items-center justify-center rounded-full bg-[var(--surface-lilac)] px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)] disabled:cursor-not-allowed disabled:opacity-60" />
          </div>
        </div>

        <nav
          aria-label={en.clinicNav.ariaLabel}
          className="border-t border-[#230A49]/5 bg-[var(--surface-lilac)]/50"
        >
          <div className="mx-auto flex w-full max-w-6xl items-center gap-2 overflow-x-auto px-4 py-2 sm:px-6">
            {navLinks.map((link) => {
              const isActive =
                link.href === "/clinic"
                  ? pathname === "/clinic"
                  : link.href === "/clinic/records"
                    ? pathname === "/clinic/records" ||
                      pathname?.startsWith("/clinic/records/") ||
                      pathname?.startsWith("/clinic/pregnancies/") ||
                      pathname?.startsWith("/clinic/children/")
                    : pathname === link.href ||
                      pathname?.startsWith(`${link.href}/`);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex min-h-9 shrink-0 items-center rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-[var(--brand-purple)] text-white"
                      : "text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6"
      >
        {children}
      </main>
    </div>
  );
}

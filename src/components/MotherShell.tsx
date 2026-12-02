"use client";

import { Bell, CalendarHeart, Home, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { SignOutButton } from "@/components/SignOutButton";
import { en } from "@/lib/i18n";

export type MotherNavTab = "home" | "journey" | "reminders" | "profile";

interface MotherShellProps {
  activeTab?: MotherNavTab;
  children: React.ReactNode;
}

interface NavItem {
  id: MotherNavTab;
  label: string;
  href: string;
  icon: typeof Home;
}

const NAV_ITEMS: ReadonlyArray<NavItem> = [
  {
    id: "home",
    label: en.motherNav.home,
    href: "/home",
    icon: Home,
  },
  {
    id: "journey",
    label: en.motherNav.journey,
    href: "/journey",
    icon: CalendarHeart,
  },
  {
    id: "reminders",
    label: en.motherNav.reminders,
    href: "/reminders",
    icon: Bell,
  },
  {
    id: "profile",
    label: en.motherNav.profile,
    href: "/profile",
    icon: User,
  },
];

function resolveActiveTab(
  pathname: string | null,
  fallback?: MotherNavTab,
): MotherNavTab {
  if (pathname) {
    if (
      pathname === "/journey" ||
      pathname.startsWith("/journey/") ||
      pathname.startsWith("/pregnancies") ||
      pathname === "/children" ||
      pathname.startsWith("/children/")
    ) {
      return "journey";
    }
    if (
      pathname === "/reminders" ||
      pathname.startsWith("/reminders/")
    ) {
      return "reminders";
    }
    if (
      pathname === "/profile" ||
      pathname.startsWith("/profile/") ||
      pathname === "/clinics" ||
      pathname.startsWith("/clinics/") ||
      pathname === "/sharing" ||
      pathname.startsWith("/sharing/") ||
      pathname === "/notifications" ||
      pathname.startsWith("/notifications/")
    ) {
      return "profile";
    }
    if (pathname === "/home") {
      return fallback ?? "home";
    }
  }
  return fallback ?? "home";
}

export function MotherShell({ activeTab, children }: MotherShellProps) {
  const pathname = usePathname();
  const currentTab = resolveActiveTab(pathname, activeTab);

  return (
    <div className="flex flex-1 flex-col bg-[var(--bg-ivory)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-[var(--brand-purple)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        {en.common.skipToMain}
      </a>

      <header className="sticky top-0 z-20 border-b border-[#230A49]/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-md items-center justify-between px-4 py-3 md:max-w-2xl">
          <BrandMark variant="compact" href="/home" />
          <SignOutButton className="inline-flex min-h-10 items-center justify-center rounded-full bg-[var(--surface-lilac)] px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)] disabled:cursor-not-allowed disabled:opacity-60" />
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 md:max-w-2xl"
      >
        {children}
      </main>

      <nav
        aria-label={en.motherNav.ariaLabel}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#230A49]/10 bg-white/95 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 pt-2 md:max-w-2xl">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === currentTab;

            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-xs font-medium transition-colors"
              >
                <span
                  className={`inline-flex h-8 w-12 items-center justify-center rounded-full transition-colors ${
                    isActive
                      ? "bg-[var(--surface-lavender)] text-[var(--brand-royal)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-lilac)] hover:text-[var(--brand-plum)]"
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span
                  className={
                    isActive
                      ? "font-semibold text-[var(--brand-plum)]"
                      : "text-[var(--text-muted)]"
                  }
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

import {
  Baby,
  Bell,
  Calendar,
  HeartPulse,
  ShieldCheck,
  UserCircle2,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MotherShell } from "@/components/MotherShell";
import { UserRole } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

function extractFirstName(fullName: string | undefined, fallback: string): string {
  const trimmed = fullName?.trim();
  if (!trimmed) {
    return fallback;
  }
  return trimmed.split(/\s+/)[0] ?? fallback;
}

export default async function MotherHomePage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== UserRole.MOTHER) {
    redirect("/clinic");
  }

  const mother = user.motherId
    ? await prisma.mother.findUnique({
        where: { id: user.motherId },
        select: { fullName: true },
      })
    : null;

  const firstName = extractFirstName(mother?.fullName, user.email);

  const quickActions = [
    {
      href: "#journey",
      label: en.motherHome.quickActions.pregnancy,
      icon: HeartPulse,
    },
    {
      href: "#children",
      label: en.motherHome.quickActions.children,
      icon: Baby,
    },
    {
      href: "#reminders",
      label: en.motherHome.quickActions.reminders,
      icon: Bell,
    },
    {
      href: "#profile",
      label: en.motherHome.quickActions.clinics,
      icon: ShieldCheck,
    },
  ] as const;

  return (
    <MotherShell activeTab="home">
      <div className="space-y-5">
        <section className="relative overflow-hidden rounded-[1.75rem] bg-[var(--surface-lilac)] p-6 shadow-[0_14px_40px_-16px_rgba(73,52,95,0.12)]">
          <svg
            viewBox="0 0 360 120"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-6 h-36 w-60 opacity-80"
          >
            <path
              d="M36 96C88 26 184 8 278 24C316 30 344 54 358 84V0H0V96H36Z"
              fill="#E8DDF3"
            />
            <path
              d="M72 112C136 52 222 36 334 52"
              stroke="#A58BC8"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeOpacity="0.45"
            />
          </svg>

          <div className="relative">
            <h1 className="font-serif text-2xl font-semibold leading-tight tracking-tight text-[var(--brand-plum)] sm:text-3xl">
              {en.motherHome.greetingPrefix} {firstName}
            </h1>
            <p className="mt-2 max-w-xs text-sm font-medium leading-relaxed text-[var(--brand-plum)]">
              {en.motherHome.subtitle}
            </p>
          </div>
        </section>

        <nav aria-label={en.motherHome.quickActionsLabel}>
          <ul className="flex gap-2.5 overflow-x-auto pb-1">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <li key={action.label} className="shrink-0">
                  <Link
                    href={action.href}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-purple-950/5 bg-[var(--surface-white)] px-4 py-2 text-sm font-semibold text-[var(--brand-plum)] shadow-[0_6px_20px_-8px_rgba(73,52,95,0.08)] transition-colors hover:bg-[var(--surface-lilac)]"
                  >
                    <Icon
                      className="h-4 w-4 text-[var(--brand-purple)]"
                      aria-hidden="true"
                    />
                    <span>{action.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <section id="journey" className="mh-card p-6">
          <div className="flex items-start gap-4">
            <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-plum)]">
              <HeartPulse className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-xl font-semibold text-[var(--brand-plum)]">
                {en.motherHome.pregnancyCard.title}
              </h2>
              <p className="mt-1 text-sm font-semibold text-[var(--text-charcoal)]">
                {en.motherHome.pregnancyCard.emptyTitle}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.motherHome.pregnancyCard.emptyBody}
              </p>
            </div>
          </div>
        </section>

        <section id="children" className="mh-card p-6">
          <div className="flex items-start gap-4">
            <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-plum)]">
              <Baby className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-xl font-semibold text-[var(--brand-plum)]">
                {en.motherHome.childrenCard.title}
              </h2>
              <p className="mt-1 text-sm font-semibold text-[var(--text-charcoal)]">
                {en.motherHome.childrenCard.emptyTitle}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.motherHome.childrenCard.emptyBody}
              </p>
            </div>
          </div>
        </section>

        <section id="reminders" className="mh-card-soft p-5">
          <div className="flex items-start gap-3.5">
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-plum)]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-lg font-semibold text-[var(--brand-plum)]">
                {en.motherHome.reminderCard.title}
              </h2>
              <p className="mt-1 text-sm font-semibold text-[var(--text-charcoal)]">
                {en.motherHome.reminderCard.emptyTitle}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.motherHome.reminderCard.emptyBody}
              </p>
            </div>
          </div>
        </section>

        <section id="profile" className="mh-card-soft p-5">
          <div className="flex items-center gap-3.5">
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lilac)] text-[var(--accent-sage)]">
              <UserCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-base font-semibold text-[var(--brand-plum)]">
                {en.motherHome.profileCard.title}
              </h2>
              <p className="mt-0.5 truncate text-sm text-[var(--text-muted)]">
                {en.motherHome.profileCard.emailLabel}: {user.email}
              </p>
            </div>
          </div>
        </section>
      </div>
    </MotherShell>
  );
}

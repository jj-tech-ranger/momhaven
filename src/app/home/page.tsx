import {
  ArrowRight,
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
import {
  PregnancyState,
  ProposalState,
  RecordOrigin,
  ReminderPlanState,
  UserRole,
} from "@/generated/prisma/client";
import { todayInNairobi } from "@/lib/clock";
import { en } from "@/lib/i18n";
import {
  computeEstimateFromDatingEntries,
  formatDateOnly,
  parseIsoDateOnly,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { toNairobiDateIso, toNairobiTimeHHMM } from "@/lib/reminders";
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

  const todayUtcMidnight = parseIsoDateOnly(todayInNairobi());
  const nairobiTodayStartUtc = todayUtcMidnight
    ? new Date(todayUtcMidnight.getTime() - 3 * 60 * 60 * 1000)
    : new Date();

  const [
    mother,
    activePregnancy,
    confirmedChildrenCount,
    pendingProposalsCount,
    nextReminder,
  ] = await Promise.all([
    user.motherId
      ? prisma.mother.findUnique({
          where: { id: user.motherId },
          select: { fullName: true },
        })
      : Promise.resolve(null),
    user.motherId
      ? prisma.pregnancyEpisode.findFirst({
          where: {
            motherId: user.motherId,
            currentState: PregnancyState.ACTIVE,
          },
          include: {
            datingEntries: {
              where: { isCurrent: true },
              include: {
                entry: {
                  include: {
                    creatingClinic: { select: { name: true } },
                  },
                },
              },
            },
            _count: {
              select: {
                ancContacts: {
                  where: { isCurrent: true },
                },
              },
            },
          },
        })
      : Promise.resolve(null),
    user.motherId
      ? prisma.childProfile.count({
          where: { motherId: user.motherId },
        })
      : Promise.resolve(0),
    user.motherId
      ? prisma.childProfileProposal.count({
          where: {
            motherId: user.motherId,
            state: ProposalState.PENDING,
          },
        })
      : Promise.resolve(0),
    user.motherId
      ? prisma.reminderPlan.findFirst({
          where: {
            motherId: user.motherId,
            state: ReminderPlanState.PLANNED,
            motherCompletion: null,
            visitScheduledFor: { gte: nairobiTodayStartUtc },
          },
          orderBy: { visitScheduledFor: "asc" },
          include: {
            creatingClinic: { select: { name: true } },
          },
        })
      : Promise.resolve(null),
  ]);

  const firstName = extractFirstName(mother?.fullName, user.email);

  const gestationalEstimate = activePregnancy
    ? computeEstimateFromDatingEntries(
        activePregnancy.currentState,
        activePregnancy.datingEntries,
      )
    : null;

  const latestEddEntry = activePregnancy
    ? activePregnancy.datingEntries.find(
        (item) =>
          item.entry.origin === RecordOrigin.CLINIC_RECORDED &&
          item.eddDate !== null,
      ) ??
      activePregnancy.datingEntries.find((item) => item.eddDate !== null) ??
      null
    : null;

  const activeEdd = latestEddEntry?.eddDate
    ? formatDateOnly(latestEddEntry.eddDate)
    : null;
  const activeAncCount = activePregnancy?._count.ancContacts ?? 0;

  const quickActions = [
    {
      href: activePregnancy
        ? `/pregnancies/${activePregnancy.id}`
        : "/pregnancies/new",
      label: en.motherHome.quickActions.pregnancy,
      icon: HeartPulse,
    },
    {
      href: "/children",
      label: en.motherHome.quickActions.children,
      icon: Baby,
    },
    {
      href: "/reminders",
      label: en.motherHome.quickActions.reminders,
      icon: Bell,
    },
    {
      href: "/journey",
      label: en.motherNav.journey,
      icon: ShieldCheck,
    },
  ] as const;

  return (
    <MotherShell activeTab="home">
      <div className="space-y-5">
        <section className="relative overflow-hidden rounded-3xl bg-[var(--surface-lilac)] p-6 shadow-[0_14px_40px_-16px_rgba(35,10,73,0.12)]">
          <svg
            viewBox="0 0 360 120"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-6 h-36 w-60 opacity-85"
          >
            <path
              d="M36 96C88 26 184 8 278 24C316 30 344 54 358 84V0H0V96H36Z"
              fill="#EAE0F7"
            />
            <path
              d="M72 112C136 52 222 36 334 52"
              stroke="#9A72C8"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeOpacity="0.45"
            />
          </svg>

          <div className="relative">
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-[var(--brand-plum)] sm:text-3xl">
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
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#230A49]/10 bg-white px-4 py-2 text-sm font-semibold text-[var(--brand-plum)] shadow-[0_6px_20px_-10px_rgba(35,10,73,0.08)] transition-colors hover:bg-[var(--surface-lilac)]"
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
            <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <HeartPulse className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-[var(--brand-plum)]">
                  {en.motherHome.pregnancyCard.title}
                </h2>
                {activePregnancy ? (
                  <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                    {en.motherHome.pregnancyCard.activeBadge}
                  </span>
                ) : null}
              </div>

              {activePregnancy ? (
                <div className="mt-3 space-y-3">
                  {gestationalEstimate ? (
                    <div className="rounded-2xl bg-[var(--surface-lilac)] px-4 py-3">
                      <p className="text-lg font-extrabold text-[var(--brand-plum)]">
                        {en.pregnancy.estimate.weekPrefix}{" "}
                        {gestationalEstimate.weeks}{" "}
                        <span className="text-sm font-semibold text-[var(--brand-royal)]">
                          {en.pregnancy.estimate.estimateTag}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                        {gestationalEstimate.basisSource === "CLINIC_RECORDED"
                          ? en.pregnancy.estimate.basisClinic
                          : en.pregnancy.estimate.basisMother}
                        {gestationalEstimate.clinicName
                          ? ` · ${gestationalEstimate.clinicName}`
                          : ""}
                      </p>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--text-charcoal)]">
                    {activeEdd ? (
                      <p>
                        <span className="font-semibold text-[var(--brand-plum)]">
                          {en.journey.eddLabel}:
                        </span>{" "}
                        {activeEdd}
                      </p>
                    ) : null}
                    <p>
                      <span className="font-semibold text-[var(--brand-plum)]">
                        {activeAncCount}
                      </span>{" "}
                      {activeAncCount === 1
                        ? en.journey.visitSingular
                        : en.journey.visitPlural}
                    </p>
                  </div>

                  <div className="pt-1">
                    <Link
                      href={`/pregnancies/${activePregnancy.id}`}
                      className="mh-btn-primary w-full gap-2 text-sm"
                    >
                      <span>{en.motherHome.pregnancyCard.openCta}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-charcoal)]">
                    {en.motherHome.pregnancyCard.emptyTitle}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                    {en.motherHome.pregnancyCard.emptyBody}
                  </p>
                  <div className="mt-4">
                    <Link
                      href="/pregnancies/new"
                      className="mh-btn-primary w-full gap-2 text-sm"
                    >
                      <span>{en.motherHome.pregnancyCard.startCta}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>

        <section id="children" className="mh-card p-6">
          <div className="flex items-start gap-4">
            <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <Baby className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-[var(--brand-plum)]">
                  {en.motherHome.childrenCard.title}
                </h2>
                {confirmedChildrenCount > 0 ? (
                  <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                    {confirmedChildrenCount === 1
                      ? en.children.homeCard.countSingular
                      : `${confirmedChildrenCount} ${en.children.homeCard.countPlural}`}
                  </span>
                ) : null}
              </div>

              {confirmedChildrenCount === 0 ? (
                <>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-charcoal)]">
                    {en.motherHome.childrenCard.emptyTitle}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                    {en.children.emptyBody}
                  </p>
                </>
              ) : (
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                  {en.children.subtitle}
                </p>
              )}

              {pendingProposalsCount > 0 ? (
                <div className="mt-3 rounded-2xl bg-[var(--surface-lilac)] px-4 py-3">
                  <p className="text-xs font-semibold text-[var(--brand-plum)]">
                    {pendingProposalsCount === 1
                      ? en.children.homeCard.pendingSingular
                      : `${pendingProposalsCount} ${en.children.homeCard.pendingPlural}`}
                  </p>
                  <Link
                    href="/children"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
                  >
                    <span>{en.children.homeCard.reviewProposalsCta}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ) : null}

              <div className="mt-4">
                <Link
                  href="/children"
                  className="mh-btn-secondary w-full gap-2 text-sm"
                >
                  <span>{en.children.homeCard.openCta}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section id="reminders" className="mh-card-soft p-5">
          <div className="flex items-start gap-3.5">
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[var(--brand-plum)]">
                  {en.motherHome.reminderCard.title}
                </h2>
                {nextReminder ? (
                  <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                    {nextReminder.creatingClinic
                      ? `${en.reminders.sourceClinic} · ${nextReminder.creatingClinic.name}`
                      : en.reminders.sourceMother}
                  </span>
                ) : null}
              </div>

              {nextReminder ? (
                <div className="mt-2 space-y-1.5">
                  <p className="text-sm font-bold text-[var(--brand-plum)]">
                    {nextReminder.title}
                  </p>
                  <p className="text-xs font-semibold text-[var(--text-charcoal)]">
                    {toNairobiDateIso(nextReminder.visitScheduledFor)} ·{" "}
                    {toNairobiTimeHHMM(nextReminder.visitScheduledFor)}{" "}
                    {en.reminders.eatLabel}
                  </p>
                </div>
              ) : (
                <>
                  <p className="mt-1 text-sm font-semibold text-[var(--text-charcoal)]">
                    {en.motherHome.reminderCard.emptyTitle}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
                    {en.motherHome.reminderCard.emptyBody}
                  </p>
                </>
              )}

              <div className="mt-3.5">
                <Link
                  href="/reminders"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
                >
                  <span>{en.reminders.openRemindersCta}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section id="profile" className="mh-card-soft p-5">
          <div className="flex items-center gap-3.5">
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lilac)] text-[var(--accent-sage)]">
              <UserCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-[var(--brand-plum)]">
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

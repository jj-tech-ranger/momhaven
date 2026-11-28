import {
  Building2,
  ClipboardCheck,
  FolderHeart,
  ShieldCheck,
  Users,
} from "lucide-react";
import { redirect } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { SignOutButton } from "@/components/SignOutButton";
import { UserRole } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function ClinicWorkspacePage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/clinic/login");
  }

  if (user.role === UserRole.MOTHER) {
    redirect("/home");
  }

  const [facility, staffIdentity] = await Promise.all([
    user.clinicId
      ? prisma.clinicFacility.findUnique({
          where: { id: user.clinicId },
          select: { name: true, locationSummary: true },
        })
      : Promise.resolve(null),
    user.staffId
      ? prisma.clinicStaffIdentity.findUnique({
          where: { id: user.staffId },
          select: { fullName: true },
        })
      : Promise.resolve(null),
  ]);

  const isAccountHolder = user.role === UserRole.CLINIC_ACCOUNT_HOLDER;
  const roleLabel = isAccountHolder
    ? en.clinicHome.roleAccountHolder
    : en.clinicHome.roleHealthcareWorker;

  const workflowCards = isAccountHolder
    ? [
        {
          title: en.clinicHome.cards.connectionsTitle,
          body: en.clinicHome.cards.connectionsBody,
          icon: Building2,
        },
        {
          title: en.clinicHome.cards.grantedRecordsTitle,
          body: en.clinicHome.cards.grantedRecordsBody,
          icon: FolderHeart,
        },
        {
          title: en.clinicHome.cards.staffLoginsTitle,
          body: en.clinicHome.cards.staffLoginsBody,
          icon: Users,
        },
      ]
    : [
        {
          title: en.clinicHome.cards.grantedRecordsTitle,
          body: en.clinicHome.cards.grantedRecordsBody,
          icon: FolderHeart,
        },
        {
          title: en.clinicHome.cards.correctionRequestsTitle,
          body: en.clinicHome.cards.correctionRequestsBody,
          icon: ClipboardCheck,
        },
      ];

  return (
    <div className="flex flex-1 flex-col bg-[var(--bg-ivory)]">
      <header className="border-b border-purple-950/5 bg-[var(--surface-white)]">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <BrandMark variant="compact" href="/clinic" />
            <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
              {roleLabel}
            </span>
            {user.isDesignatedVerifier ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3 py-1 text-xs font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{en.clinicHome.designatedVerifierBadge}</span>
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-[var(--text-muted)] sm:inline">
              {user.email}
            </span>
            <SignOutButton className="inline-flex min-h-10 items-center justify-center rounded-full bg-[var(--surface-lilac)] px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)] disabled:cursor-not-allowed disabled:opacity-60" />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
        <section className="rounded-[1.75rem] bg-[var(--surface-lilac)] p-6 shadow-[0_14px_40px_-16px_rgba(73,52,95,0.12)] sm:p-8">
          <p className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold tracking-wide text-[var(--brand-plum)]">
            {en.clinicHome.eyebrow}
          </p>

          <h1 className="mt-3 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
            {staffIdentity?.fullName ?? facility?.name ?? en.clinicHome.title}
          </h1>

          <p className="mt-2 max-w-2xl text-sm font-medium leading-relaxed text-[var(--brand-plum)]">
            {en.clinicHome.subtitle}
          </p>

          <dl className="mt-6 grid gap-4 rounded-2xl bg-[var(--surface-white)]/85 p-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {en.clinicHome.roleLabel}
              </dt>
              <dd className="mt-1 text-sm font-semibold text-[var(--brand-plum)]">
                {roleLabel}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {en.clinicHome.emailLabel}
              </dt>
              <dd className="mt-1 break-all text-sm font-medium text-[var(--text-charcoal)]">
                {user.email}
              </dd>
            </div>
            {facility ? (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {en.clinicHome.facilityLabel}
                </dt>
                <dd className="mt-1 text-sm font-medium text-[var(--text-charcoal)]">
                  {facility.name}
                  {facility.locationSummary
                    ? ` · ${facility.locationSummary}`
                    : ""}
                </dd>
              </div>
            ) : null}
          </dl>
        </section>

        <section aria-labelledby="clinic-workflows-heading">
          <h2
            id="clinic-workflows-heading"
            className="font-serif text-lg font-semibold text-[var(--brand-plum)]"
          >
            {en.clinicHome.workflowsHeading}
          </h2>

          <div
            className={`mt-4 grid gap-5 ${
              isAccountHolder ? "sm:grid-cols-3" : "sm:grid-cols-2"
            }`}
          >
            {workflowCards.map((card) => {
              const Icon = card.icon;
              return (
                <article key={card.title} className="mh-card-soft p-6">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-plum)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-serif text-lg font-semibold text-[var(--brand-plum)]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                    {card.body}
                  </p>
                  <p className="mt-4 inline-flex items-center rounded-full bg-[var(--surface-lilac)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
                    {en.common.comingSoon}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

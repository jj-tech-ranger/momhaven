import { ArrowRight, Baby, Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ChildProposalsClient,
  type SerializedChildProposal,
} from "@/components/ChildProposalsClient";
import { MotherShell } from "@/components/MotherShell";
import {
  ChildSex,
  ChildState,
  ProposalState,
  UserRole,
} from "@/generated/prisma/client";
import {
  computeEffectiveChildState,
  computeElapsedAge,
} from "@/lib/child";
import { todayInNairobi } from "@/lib/clock";
import { en } from "@/lib/i18n";
import { formatDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function ChildrenPage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== UserRole.MOTHER) {
    redirect("/clinic");
  }

  const motherId = user.motherId;
  if (!motherId) {
    redirect("/home");
  }

  const todayIso = todayInNairobi();

  const [childRows, proposalRows] = await Promise.all([
    prisma.childProfile.findMany({
      where: { motherId },
      orderBy: { createdAt: "desc" },
      include: {
        profileEntries: {
          where: { isCurrent: true },
          take: 1,
        },
        _count: {
          select: {
            immunizationAdministrations: { where: { isCurrent: true } },
            growthMeasurements: { where: { isCurrent: true } },
          },
        },
      },
    }),
    prisma.childProfileProposal.findMany({
      where: {
        motherId,
        state: { in: [ProposalState.PENDING, ProposalState.ON_HOLD] },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const proposals: SerializedChildProposal[] = proposalRows.map((proposal) => ({
    id: proposal.id,
    state: proposal.state,
    provisionalName: proposal.provisionalName,
    sex: proposal.sex,
    birthDate: formatDateOnly(proposal.birthDate),
  }));

  const children = childRows.map((child) => {
    const currentEntry = child.profileEntries[0] ?? null;
    const dobIso = currentEntry
      ? formatDateOnly(currentEntry.dateOfBirth)
      : formatDateOnly(child.createdAt);
    const effectiveState = computeEffectiveChildState(
      child.currentState,
      dobIso,
    );
    const elapsedAge = computeElapsedAge(dobIso, todayIso);

    return {
      id: child.id,
      fullName: currentEntry?.fullName ?? null,
      sex: currentEntry?.sex ?? ChildSex.UNSPECIFIED,
      dateOfBirth: dobIso,
      effectiveState,
      elapsedAge,
      immunizationCount: child._count.immunizationAdministrations,
      growthCount: child._count.growthMeasurements,
    };
  });

  return (
    <MotherShell activeTab="journey">
      <div className="space-y-6">
        <section className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
              {en.children.title}
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
              {en.children.subtitle}
            </p>
          </div>
          <Link
            href="/children/new"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-royal)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{en.children.addExistingButton}</span>
          </Link>
        </section>

        {/* Proposals Section — strictly separate from Confirmed Child Profiles */}
        {proposals.length > 0 ? (
          <ChildProposalsClient proposals={proposals} />
        ) : null}

        {/* Confirmed Child Profiles Section */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[var(--brand-plum)]">
            {en.children.confirmedHeading}
          </h2>

          {children.length === 0 ? (
            <div className="mh-card p-6 text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                <Baby className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="mt-3 text-base font-bold text-[var(--brand-plum)]">
                {en.children.emptyTitle}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.children.emptyBody}
              </p>
              <div className="mt-4">
                <Link
                  href="/children/new"
                  className="mh-btn-primary w-full gap-2 text-sm"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{en.children.addExistingButton}</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {children.map((child) => {
                const badgeClass =
                  child.effectiveState === ChildState.ACTIVE
                    ? "bg-[var(--surface-lavender)] text-[var(--brand-plum)]"
                    : "bg-[var(--surface-lilac)] text-[var(--brand-plum)]";

                return (
                  <article key={child.id} className="mh-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-bold text-[var(--brand-plum)]">
                          {child.fullName ?? en.children.unnamedChild}
                        </h3>
                        <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
                          {en.children.bornOnLabel}: {child.dateOfBirth} ·{" "}
                          {en.birth.sexOptions[child.sex]}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold ${badgeClass}`}
                      >
                        {en.children.states[child.effectiveState]}
                      </span>
                    </div>

                    <p className="mt-2.5 text-xs font-semibold text-[var(--brand-plum)]">
                      {en.children.elapsedAgePrefix}: {child.elapsedAge.label}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--text-charcoal)]">
                      <span>
                        <strong className="font-semibold text-[var(--brand-plum)]">
                          {child.immunizationCount}
                        </strong>{" "}
                        {child.immunizationCount === 1
                          ? en.children.immunizationSingular
                          : en.children.immunizationPlural}
                      </span>
                      <span>
                        <strong className="font-semibold text-[var(--brand-plum)]">
                          {child.growthCount}
                        </strong>{" "}
                        {child.growthCount === 1
                          ? en.children.growthSingular
                          : en.children.growthPlural}
                      </span>
                    </div>

                    <div className="mt-4">
                      <Link
                        href={`/children/${child.id}`}
                        className="mh-btn-secondary w-full gap-2 text-sm"
                      >
                        <span>{en.children.openChildCta}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </MotherShell>
  );
}

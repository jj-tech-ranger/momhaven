import { ArrowLeft, ArrowRight, ClipboardCheck } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MotherShell } from "@/components/MotherShell";
import {
  CorrectionRequestState,
  GrantTargetType,
  UserRole,
} from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function MotherCorrectionRequestsPage() {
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

  const rows = await prisma.correctionRequest.findMany({
    where: { motherId },
    orderBy: { createdAt: "desc" },
    include: {
      responsibleClinic: { select: { name: true } },
      targetEntry: {
        select: {
          recordType: true,
          targetType: true,
          targetId: true,
        },
      },
      resolvedByStaff: { select: { fullName: true } },
    },
  });

  return (
    <MotherShell activeTab="profile">
      <div className="space-y-5">
        <Link
          href="/profile"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{en.motherCorrections.backToProfile}</span>
        </Link>

        <section>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
            {en.motherCorrections.pageTitle}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.motherCorrections.pageSubtitle}
          </p>
        </section>

        {rows.length === 0 ? (
          <section className="mh-card p-6 text-center">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-3 text-base font-bold text-[var(--brand-plum)]">
              {en.motherCorrections.emptyTitle}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
              {en.motherCorrections.emptyBody}
            </p>
          </section>
        ) : (
          <div className="space-y-4">
            {rows.map((req) => {
              const recordHref =
                req.targetEntry.targetType === GrantTargetType.PREGNANCY
                  ? `/pregnancies/${req.targetEntry.targetId}`
                  : `/children/${req.targetEntry.targetId}`;

              const badgeClass =
                req.status === CorrectionRequestState.OPEN
                  ? "bg-[var(--brand-purple)] text-white"
                  : req.status === CorrectionRequestState.CORRECTED
                    ? "border border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-ink)]"
                    : "bg-[var(--surface-lavender)] text-[var(--brand-plum)]";

              return (
                <article key={req.id} className="mh-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-[var(--brand-plum)]">
                        {
                          en.clinicCorrections.recordTypes[
                            req.targetEntry.recordType
                          ]
                        }
                      </h2>
                      <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
                        {en.motherCorrections.clinicPrefix}{" "}
                        {req.responsibleClinic.name}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                    >
                      {en.clinicCorrections.status[req.status]}
                    </span>
                  </div>

                  <p className="mt-3 rounded-2xl bg-[var(--surface-lilac)]/70 p-3 text-xs leading-relaxed text-[var(--text-charcoal)]">
                    {req.note}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    <span>
                      {en.motherCorrections.requestedOnPrefix}{" "}
                      {req.createdAt.toISOString().slice(0, 10)}
                      {req.resolvedAt
                        ? ` · ${en.motherCorrections.resolvedOnPrefix} ${req.resolvedAt.toISOString().slice(0, 10)}`
                        : ""}
                    </span>
                    <Link
                      href={recordHref}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
                    >
                      <span>{en.motherCorrections.viewRecordLink}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </MotherShell>
  );
}

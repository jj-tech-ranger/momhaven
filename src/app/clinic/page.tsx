import {
  ArrowRight,
  Building2,
  CalendarClock,
  ClipboardCheck,
  FolderHeart,
  Users,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClinicShell } from "@/components/ClinicShell";
import {
  CorrectionRequestState,
  GrantState,
  GrantTargetType,
  RelationshipState,
  UserRole,
} from "@/generated/prisma/client";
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

  const clinicId = user.clinicId;

  const [
    facility,
    staffIdentity,
    pendingRequestCount,
    approvedConnectionCount,
    activeGrants,
    activeStaffCount,
    openCorrectionRows,
  ] = await Promise.all([
    clinicId
      ? prisma.clinicFacility.findUnique({
          where: { id: clinicId },
          select: { name: true, locationSummary: true },
        })
      : Promise.resolve(null),
    user.staffId
      ? prisma.clinicStaffIdentity.findUnique({
          where: { id: user.staffId },
          select: { fullName: true },
        })
      : Promise.resolve(null),
    clinicId
      ? prisma.clinicRelationship.count({
          where: { clinicId, currentState: RelationshipState.PENDING },
        })
      : Promise.resolve(0),
    clinicId
      ? prisma.clinicRelationship.count({
          where: { clinicId, currentState: RelationshipState.APPROVED },
        })
      : Promise.resolve(0),
    clinicId
      ? prisma.recordAccessGrant.findMany({
          where: {
            clinicId,
            currentState: GrantState.ACTIVE,
            relationship: { currentState: RelationshipState.APPROVED },
          },
          select: {
            targetType: true,
            pregnancyId: true,
            childId: true,
          },
        })
      : Promise.resolve([]),
    clinicId
      ? prisma.clinicStaffIdentity.count({
          where: { clinicId, isActive: true },
        })
      : Promise.resolve(0),
    clinicId && user.role === UserRole.HEALTHCARE_WORKER
      ? prisma.correctionRequest.findMany({
          where: {
            responsibleClinicId: clinicId,
            status: CorrectionRequestState.OPEN,
          },
          select: {
            targetEntry: {
              select: { targetType: true, targetId: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const activeGrantCount = activeGrants.length;
  const grantedPregnancyIds = new Set(
    activeGrants
      .filter((g) => g.targetType === GrantTargetType.PREGNANCY && g.pregnancyId)
      .map((g) => g.pregnancyId as string),
  );
  const grantedChildIds = new Set(
    activeGrants
      .filter((g) => g.targetType === GrantTargetType.CHILD && g.childId)
      .map((g) => g.childId as string),
  );
  const openCorrectionCount = openCorrectionRows.filter((row) =>
    row.targetEntry.targetType === GrantTargetType.PREGNANCY
      ? grantedPregnancyIds.has(row.targetEntry.targetId)
      : grantedChildIds.has(row.targetEntry.targetId),
  ).length;

  const isAccountHolder = user.role === UserRole.CLINIC_ACCOUNT_HOLDER;
  const roleLabel = isAccountHolder
    ? en.clinicHome.roleAccountHolder
    : en.clinicHome.roleHealthcareWorker;

  return (
    <ClinicShell
      role={user.role}
      isDesignatedVerifier={user.isDesignatedVerifier}
      email={user.email}
      clinicName={facility?.name ?? null}
    >
      <section className="rounded-3xl bg-[var(--surface-lilac)] p-6 shadow-[0_14px_40px_-16px_rgba(35,10,73,0.12)] sm:p-8">
        <p className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold tracking-wide text-[var(--brand-plum)]">
          {en.clinicHome.eyebrow}
        </p>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
          {staffIdentity?.fullName ?? facility?.name ?? en.clinicHome.title}
        </h1>

        <p className="mt-2 max-w-2xl text-sm font-medium leading-relaxed text-[var(--brand-plum)]">
          {en.clinicHome.subtitle}
        </p>

        <dl className="mt-6 grid gap-4 rounded-2xl bg-white p-4 sm:grid-cols-3">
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
          className="text-lg font-bold text-[var(--brand-plum)]"
        >
          {en.clinicHome.workflowsHeading}
        </h2>

        {isAccountHolder ? (
          <div className="mt-4 grid gap-5 sm:grid-cols-3">
            <Link
              href="/clinic/requests"
              className="mh-card-soft flex flex-col justify-between p-6 transition-colors hover:bg-[var(--surface-lilac)]/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  {pendingRequestCount > 0 ? (
                    <span className="inline-flex items-center rounded-full bg-[var(--brand-purple)] px-2.5 py-0.5 text-xs font-semibold text-white">
                      {pendingRequestCount} {en.clinicRequests.pendingHeading.toLowerCase()}
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-4 text-lg font-bold text-[var(--brand-plum)]">
                  {en.clinicHome.cards.connectionsTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  {en.clinicHome.cards.connectionsBody}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between text-xs font-semibold text-[var(--brand-purple)]">
                <span>
                  {approvedConnectionCount}{" "}
                  {en.clinicRequests.connectedHeading.toLowerCase()}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </Link>

            <Link
              href="/clinic/staff"
              className="mh-card-soft flex flex-col justify-between p-6 transition-colors hover:bg-[var(--surface-lilac)]/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                    <Users className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                    {activeStaffCount} {en.clinicStaff.statusActive.toLowerCase()}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-[var(--brand-plum)]">
                  {en.clinicHome.cards.staffLoginsTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  {en.clinicHome.cards.staffLoginsBody}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between text-xs font-semibold text-[var(--brand-purple)]">
                <span>{en.clinicNav.staff}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </Link>

            <Link
              href="/clinic/records"
              className="mh-card-soft flex flex-col justify-between p-6 transition-colors hover:bg-[var(--surface-lilac)]/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                    <FolderHeart className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                    {activeGrantCount} {en.clinicStaff.statusActive.toLowerCase()}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-[var(--brand-plum)]">
                  {en.clinicHome.cards.grantedRecordsTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  {en.clinicHome.cards.grantedRecordsBody}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between text-xs font-semibold text-[var(--brand-purple)]">
                <span>{en.clinicRecords.readOnlyBadge}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-5 sm:grid-cols-3">
            <Link
              href="/clinic/records"
              className="mh-card-soft flex flex-col justify-between p-6 transition-colors hover:bg-[var(--surface-lilac)]/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                    <FolderHeart className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                    {activeGrantCount} {en.clinicStaff.statusActive.toLowerCase()}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-[var(--brand-plum)]">
                  {en.clinicHome.cards.grantedRecordsTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  {en.clinicHome.cards.grantedRecordsBody}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between text-xs font-semibold text-[var(--brand-purple)]">
                <span>{en.clinicRecords.navLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </Link>

            <Link
              href="/clinic/correction-requests"
              className="mh-card-soft flex flex-col justify-between p-6 transition-colors hover:bg-[var(--surface-lilac)]/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                    <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  {openCorrectionCount > 0 ? (
                    <span className="inline-flex items-center rounded-full bg-[var(--brand-purple)] px-2.5 py-0.5 text-xs font-semibold text-white">
                      {openCorrectionCount === 1
                        ? en.clinicRecords.openCountSingular
                        : `${openCorrectionCount} ${en.clinicRecords.openCountPlural}`}
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-4 text-lg font-bold text-[var(--brand-plum)]">
                  {en.clinicHome.cards.correctionRequestsTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  {en.clinicHome.cards.correctionRequestsBody}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between text-xs font-semibold text-[var(--brand-purple)]">
                <span>{en.clinicRecords.correctionsNavLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </Link>

            <Link
              href="/clinic/reminders"
              className="mh-card-soft flex flex-col justify-between p-6 transition-colors hover:bg-[var(--surface-lilac)]/50"
            >
              <div>
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                  <CalendarClock className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-[var(--brand-plum)]">
                  {en.clinicReminders.cardTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  {en.clinicReminders.cardBody}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between text-xs font-semibold text-[var(--brand-purple)]">
                <span>{en.clinicReminders.navLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </Link>
          </div>
        )}
      </section>
    </ClinicShell>
  );
}

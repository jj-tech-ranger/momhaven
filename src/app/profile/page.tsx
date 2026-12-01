import {
  Bell,
  Building2,
  ChevronRight,
  ClipboardCheck,
  HelpCircle,
  KeyRound,
  Share2,
  SlidersHorizontal,
  UserCircle2,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  MotherObstetricForm,
  type SerializedObstetricSummary,
} from "@/components/MotherObstetricForm";
import { MotherShell } from "@/components/MotherShell";
import { SignOutButton } from "@/components/SignOutButton";
import {
  CorrectionRequestState,
  GrantState,
  RelationshipState,
  UserRole,
} from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import { formatDateOnly, resolveAuthorName } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function MotherProfilePage() {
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

  const [
    mother,
    currentObstetric,
    activeClinicCount,
    activeGrantCount,
    unreadCount,
    openCorrectionCount,
  ] = await Promise.all([
    prisma.mother.findUnique({
      where: { id: motherId },
      select: {
        fullName: true,
        dateOfBirth: true,
        phone: true,
      },
    }),
    prisma.maternalObstetricEntry.findFirst({
      where: {
        motherId,
        isCurrent: true,
      },
      include: {
        entry: {
          include: {
            authorUser: {
              select: {
                email: true,
                mother: { select: { fullName: true } },
                clinicStaffIdentity: { select: { fullName: true } },
                clinicFacility: { select: { name: true } },
              },
            },
            creatingClinic: { select: { name: true } },
          },
        },
      },
    }),
    prisma.clinicRelationship.count({
      where: {
        motherId,
        currentState: RelationshipState.APPROVED,
      },
    }),
    prisma.recordAccessGrant.count({
      where: {
        motherId,
        currentState: GrantState.ACTIVE,
      },
    }),
    prisma.inAppNotification.count({
      where: {
        userId: user.userId,
        readAt: null,
      },
    }),
    prisma.correctionRequest.count({
      where: {
        motherId,
        status: CorrectionRequestState.OPEN,
      },
    }),
  ]);

  const serializedObstetric: SerializedObstetricSummary | null = currentObstetric
    ? {
        entryId: currentObstetric.entryId,
        gravida: currentObstetric.gravida,
        parity: currentObstetric.parity,
        origin: currentObstetric.entry.origin,
        authorName: resolveAuthorName(currentObstetric.entry.authorUser),
        clinicName: currentObstetric.entry.creatingClinic?.name ?? null,
      }
    : null;

  return (
    <MotherShell activeTab="profile">
      <div className="space-y-6">
        <section>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
            {en.profile.title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.profile.subtitle}
          </p>
        </section>

        <section className="mh-card p-6">
          <div className="flex items-center gap-3">
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <UserCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.profile.personalDetailsHeading}
            </h2>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">
                {en.profile.fullNameLabel}
              </dt>
              <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                {mother?.fullName ?? user.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">
                {en.profile.emailLabel}
              </dt>
              <dd className="mt-0.5 break-all font-medium text-[var(--text-charcoal)]">
                {user.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">
                {en.profile.dobLabel}
              </dt>
              <dd className="mt-0.5 font-medium text-[var(--text-charcoal)]">
                {mother ? formatDateOnly(mother.dateOfBirth) : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">
                {en.profile.phoneLabel}
              </dt>
              <dd className="mt-0.5 font-medium text-[var(--text-charcoal)]">
                {mother?.phone ?? en.profile.phoneNotProvided}
              </dd>
            </div>
          </dl>

          <MotherObstetricForm current={serializedObstetric} />
        </section>

        <section aria-labelledby="profile-access-heading" className="space-y-3">
          <h2
            id="profile-access-heading"
            className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--brand-purple)]"
          >
            {en.profile.sectionsHeading}
          </h2>

          <Link
            href="/clinics"
            className="mh-card-soft flex items-center gap-4 p-5 transition-colors hover:bg-[var(--surface-lilac)]/60"
          >
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[var(--brand-plum)]">
                  {en.profile.clinicsCardTitle}
                </h3>
                <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                  {activeClinicCount === 1
                    ? en.profile.clinicsCountSingular
                    : `${activeClinicCount} ${en.profile.clinicsCountPlural}`}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.profile.clinicsCardBody}
              </p>
            </div>
            <ChevronRight
              className="h-5 w-5 shrink-0 text-[var(--brand-plum)]"
              aria-hidden="true"
            />
          </Link>

          <Link
            href="/sharing"
            className="mh-card-soft flex items-center gap-4 p-5 transition-colors hover:bg-[var(--surface-lilac)]/60"
          >
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <Share2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[var(--brand-plum)]">
                  {en.profile.sharingCardTitle}
                </h3>
                <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                  {activeGrantCount === 1
                    ? en.profile.grantsCountSingular
                    : `${activeGrantCount} ${en.profile.grantsCountPlural}`}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.profile.sharingCardBody}
              </p>
            </div>
            <ChevronRight
              className="h-5 w-5 shrink-0 text-[var(--brand-plum)]"
              aria-hidden="true"
            />
          </Link>

          <Link
            href="/correction-requests"
            className="mh-card-soft flex items-center gap-4 p-5 transition-colors hover:bg-[var(--surface-lilac)]/60"
          >
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[var(--brand-plum)]">
                  {en.motherCorrections.profileCardTitle}
                </h3>
                {openCorrectionCount > 0 ? (
                  <span className="inline-flex items-center rounded-full bg-[var(--brand-purple)] px-2.5 py-0.5 text-xs font-semibold text-white">
                    {openCorrectionCount === 1
                      ? en.motherCorrections.openSingular
                      : `${openCorrectionCount} ${en.motherCorrections.openPlural}`}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.motherCorrections.profileCardBody}
              </p>
            </div>
            <ChevronRight
              className="h-5 w-5 shrink-0 text-[var(--brand-plum)]"
              aria-hidden="true"
            />
          </Link>

          <Link
            href="/reminders/preferences"
            className="mh-card-soft flex items-center gap-4 p-5 transition-colors hover:bg-[var(--surface-lilac)]/60"
          >
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-bold text-[var(--brand-plum)]">
                {en.reminderPrefs.profileCardTitle}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.reminderPrefs.profileCardBody}
              </p>
            </div>
            <ChevronRight
              className="h-5 w-5 shrink-0 text-[var(--brand-plum)]"
              aria-hidden="true"
            />
          </Link>

          <Link
            href="/notifications"
            className="mh-card-soft flex items-center gap-4 p-5 transition-colors hover:bg-[var(--surface-lilac)]/60"
          >
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[var(--brand-plum)]">
                  {en.profile.notificationsCardTitle}
                </h3>
                {unreadCount > 0 ? (
                  <span className="inline-flex items-center rounded-full bg-[var(--brand-purple)] px-2.5 py-0.5 text-xs font-semibold text-white">
                    {unreadCount === 1
                      ? en.profile.unreadSingular
                      : `${unreadCount} ${en.profile.unreadPlural}`}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.profile.notificationsCardBody}
              </p>
            </div>
            <ChevronRight
              className="h-5 w-5 shrink-0 text-[var(--brand-plum)]"
              aria-hidden="true"
            />
          </Link>

          <Link
            href="/help"
            className="mh-card-soft flex items-center gap-4 p-5 transition-colors hover:bg-[var(--surface-lilac)]/60"
          >
            <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <HelpCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-bold text-[var(--brand-plum)]">
                {en.help.profileCardTitle}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.help.profileCardBody}
              </p>
            </div>
            <ChevronRight
              className="h-5 w-5 shrink-0 text-[var(--brand-plum)]"
              aria-hidden="true"
            />
          </Link>
        </section>

        <section
          aria-labelledby="profile-account-heading"
          className="mh-card p-6"
        >
          <h2
            id="profile-account-heading"
            className="text-base font-bold text-[var(--brand-plum)]"
          >
            {en.help.accountSettingsHeading}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            {en.help.resetPasswordHint}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link
              href="/forgot-password"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#230A49]/20 bg-white px-4 py-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{en.help.resetPasswordLink}</span>
            </Link>
            <SignOutButton className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--surface-lilac)] px-5 py-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)] disabled:cursor-not-allowed disabled:opacity-60" />
          </div>
        </section>
      </div>
    </MotherShell>
  );
}

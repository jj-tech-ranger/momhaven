import { ArrowRight, CalendarHeart, Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MotherShell } from "@/components/MotherShell";
import {
  PregnancyState,
  RecordOrigin,
  UserRole,
} from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import {
  computeEstimateFromDatingEntries,
  formatDateOnly,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function JourneyPage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== UserRole.MOTHER) {
    redirect("/clinic");
  }

  const episodes = user.motherId
    ? await prisma.pregnancyEpisode.findMany({
        where: { motherId: user.motherId },
        orderBy: { createdAt: "desc" },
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
    : [];

  const activeEpisode =
    episodes.find((item) => item.currentState === PregnancyState.ACTIVE) ??
    null;
  const pastEpisodes = episodes.filter(
    (item) => item.currentState !== PregnancyState.ACTIVE,
  );

  const activeEstimate = activeEpisode
    ? computeEstimateFromDatingEntries(
        activeEpisode.currentState,
        activeEpisode.datingEntries,
      )
    : null;

  const activeEddEntry = activeEpisode
    ? activeEpisode.datingEntries.find(
        (item) =>
          item.entry.origin === RecordOrigin.CLINIC_RECORDED &&
          item.eddDate !== null,
      ) ??
      activeEpisode.datingEntries.find((item) => item.eddDate !== null) ??
      null
    : null;

  const activeLmpEntry = activeEpisode
    ? activeEpisode.datingEntries.find(
        (item) =>
          item.entry.origin === RecordOrigin.CLINIC_RECORDED &&
          item.lmpDate !== null,
      ) ??
      activeEpisode.datingEntries.find((item) => item.lmpDate !== null) ??
      null
    : null;

  return (
    <MotherShell activeTab="journey">
      <div className="space-y-6">
        <section>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
            {en.journey.title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.journey.subtitle}
          </p>
        </section>

        <section aria-labelledby="active-pregnancy-heading" className="space-y-3">
          <h2
            id="active-pregnancy-heading"
            className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--brand-purple)]"
          >
            {en.journey.activeSectionTitle}
          </h2>

          {activeEpisode ? (
            <article className="mh-card p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                  <CalendarHeart className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
                  {en.pregnancy.states[activeEpisode.currentState]}
                </span>
              </div>

              {activeEstimate ? (
                <div className="mt-4 rounded-2xl bg-[var(--surface-lilac)] px-4 py-3.5">
                  <p className="text-xl font-extrabold text-[var(--brand-plum)]">
                    {en.pregnancy.estimate.weekPrefix} {activeEstimate.weeks}{" "}
                    <span className="text-sm font-semibold text-[var(--brand-royal)]">
                      {en.pregnancy.estimate.estimateTag}
                    </span>
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[var(--brand-plum)]">
                    {activeEstimate.basisSource === "CLINIC_RECORDED"
                      ? en.pregnancy.estimate.basisClinic
                      : en.pregnancy.estimate.basisMother}
                    {activeEstimate.clinicName
                      ? ` · ${activeEstimate.clinicName}`
                      : ""}
                  </p>
                </div>
              ) : null}

              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                {activeLmpEntry?.lmpDate ? (
                  <div>
                    <dt className="text-xs font-semibold text-[var(--text-muted)]">
                      {en.journey.lmpLabel}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                      {formatDateOnly(activeLmpEntry.lmpDate)}
                    </dd>
                  </div>
                ) : null}
                {activeEddEntry?.eddDate ? (
                  <div>
                    <dt className="text-xs font-semibold text-[var(--text-muted)]">
                      {en.journey.eddLabel}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                      {formatDateOnly(activeEddEntry.eddDate)}
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">
                    {en.journey.startedLabel}
                  </dt>
                  <dd className="mt-0.5 font-medium text-[var(--text-charcoal)]">
                    {formatDateOnly(activeEpisode.createdAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">
                    {en.pregnancy.detail.ancHeading}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--brand-plum)]">
                    {activeEpisode._count.ancContacts}{" "}
                    {activeEpisode._count.ancContacts === 1
                      ? en.journey.visitSingular
                      : en.journey.visitPlural}
                  </dd>
                </div>
              </dl>

              <div className="mt-5">
                <Link
                  href={`/pregnancies/${activeEpisode.id}`}
                  className="mh-btn-primary w-full gap-2 text-sm"
                >
                  <span>{en.journey.openRecordCta}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ) : (
            <article className="mh-card p-6 text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                <CalendarHeart className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-[var(--brand-plum)]">
                {en.journey.emptyTitle}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.journey.emptyBody}
              </p>
              <div className="mt-5">
                <Link
                  href="/pregnancies/new"
                  className="mh-btn-primary w-full gap-2 text-sm"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{en.journey.startPregnancyCta}</span>
                </Link>
              </div>
            </article>
          )}
        </section>

        {pastEpisodes.length > 0 ? (
          <section aria-labelledby="past-pregnancies-heading" className="space-y-3">
            <h2
              id="past-pregnancies-heading"
              className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--brand-purple)]"
            >
              {en.journey.pastSectionTitle}
            </h2>

            <div className="space-y-3">
              {pastEpisodes.map((episode) => (
                <article key={episode.id} className="mh-card-soft p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-lilac)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
                      {en.pregnancy.states[episode.currentState]}
                    </span>
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      {episode._count.ancContacts}{" "}
                      {episode._count.ancContacts === 1
                        ? en.journey.visitSingular
                        : en.journey.visitPlural}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[var(--text-muted)]">
                    <span>
                      {en.journey.startedLabel}:{" "}
                      <strong className="font-semibold text-[var(--text-charcoal)]">
                        {formatDateOnly(episode.createdAt)}
                      </strong>
                    </span>
                    {episode.closedAt ? (
                      <span>
                        {en.journey.closedLabel}:{" "}
                        <strong className="font-semibold text-[var(--text-charcoal)]">
                          {formatDateOnly(episode.closedAt)}
                        </strong>
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-4">
                    <Link
                      href={`/pregnancies/${episode.id}`}
                      className="mh-btn-secondary w-full gap-2 text-sm"
                    >
                      <span>{en.journey.viewRecordCta}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </MotherShell>
  );
}

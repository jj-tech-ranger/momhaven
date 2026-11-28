import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BirthReportFormClient } from "@/components/BirthReportFormClient";
import { MotherShell } from "@/components/MotherShell";
import { PregnancyState, UserRole } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import { isValidUuid } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

interface PregnancyBirthPageProps {
  params: Promise<{ id: string }>;
}

export default async function PregnancyBirthPage({
  params,
}: PregnancyBirthPageProps) {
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

  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }

  const episode = await prisma.pregnancyEpisode.findFirst({
    where: { id, motherId },
    select: { id: true, currentState: true },
  });

  if (!episode) {
    notFound();
  }

  if (episode.currentState === PregnancyState.ENDED_WITHOUT_LIVE_BIRTH) {
    return (
      <MotherShell activeTab="journey">
        <div className="space-y-5">
          <Link
            href={`/pregnancies/${episode.id}`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{en.birth.backToPregnancy}</span>
          </Link>

          <section className="mh-card p-6">
            <h1 className="text-xl font-extrabold tracking-tight text-[var(--brand-plum)]">
              {en.birth.cannotReportTitle}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              {en.birth.cannotReportBody}
            </p>
            <div className="mt-5">
              <Link
                href={`/pregnancies/${episode.id}`}
                className="mh-btn-secondary w-full text-sm"
              >
                {en.birth.backToPregnancy}
              </Link>
            </div>
          </section>
        </div>
      </MotherShell>
    );
  }

  return (
    <MotherShell activeTab="journey">
      <BirthReportFormClient pregnancyId={episode.id} />
    </MotherShell>
  );
}

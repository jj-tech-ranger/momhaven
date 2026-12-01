import { ArrowLeft, BookOpen, ShieldCheck, Tag } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MotherShell } from "@/components/MotherShell";
import { UserRole } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import { getServerSessionUser } from "@/lib/server-auth";

export default async function HelpAndSupportPage() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== UserRole.MOTHER) {
    redirect("/clinic");
  }

  return (
    <MotherShell activeTab="profile">
      <div className="space-y-6">
        <Link
          href="/profile"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{en.help.backToProfile}</span>
        </Link>

        <section>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
            {en.help.title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.help.subtitle}
          </p>
        </section>

        {/* How MomHaven Works */}
        <section className="mh-card p-6">
          <div className="flex items-center gap-3">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.help.howItWorksHeading}
            </h2>
          </div>

          <div className="mt-4 space-y-4 text-sm">
            <div>
              <h3 className="font-bold text-[var(--brand-plum)]">
                {en.help.recordsTitle}
              </h3>
              <p className="mt-1 leading-relaxed text-[var(--text-muted)]">
                {en.help.recordsBody}
              </p>
            </div>
            <div>
              <h3 className="font-bold text-[var(--brand-plum)]">
                {en.help.sharingTitle}
              </h3>
              <p className="mt-1 leading-relaxed text-[var(--text-muted)]">
                {en.help.sharingBody}
              </p>
            </div>
            <div>
              <h3 className="font-bold text-[var(--brand-plum)]">
                {en.help.remindersTitle}
              </h3>
              <p className="mt-1 leading-relaxed text-[var(--text-muted)]">
                {en.help.remindersBody}
              </p>
            </div>
          </div>
        </section>

        {/* Understanding Labels */}
        <section className="mh-card p-6">
          <div className="flex items-center gap-3">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <Tag className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.help.labelsHeading}
            </h2>
          </div>

          <dl className="mt-4 space-y-3.5 text-sm">
            <div className="rounded-2xl bg-[var(--surface-lilac)]/60 p-3.5">
              <dt className="font-bold text-[var(--brand-plum)]">
                {en.help.motherReportedLabel}
              </dt>
              <dd className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.help.motherReportedBody}
              </dd>
            </div>

            <div className="rounded-2xl bg-[var(--surface-lilac)]/60 p-3.5">
              <dt className="font-bold text-[var(--brand-plum)]">
                {en.help.clinicRecordedLabel}
              </dt>
              <dd className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.help.clinicRecordedBody}
              </dd>
            </div>

            <div className="rounded-2xl bg-[var(--surface-lilac)]/60 p-3.5">
              <dt className="font-bold text-[var(--brand-plum)]">
                {en.help.verifiedLabel}
              </dt>
              <dd className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.help.verifiedBody}
              </dd>
            </div>
          </dl>
        </section>

        {/* Care Notice — Strictly no emergency numbers, danger signs, or clinical advice */}
        <section className="mh-card-soft p-6">
          <div className="flex items-center gap-3">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-[var(--brand-plum)]">
              {en.help.careNoticeHeading}
            </h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-charcoal)]">
            {en.help.careNoticeBody}
          </p>
        </section>
      </div>
    </MotherShell>
  );
}

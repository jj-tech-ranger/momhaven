import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { en } from "@/lib/i18n";

export default function WelcomePage() {
  return (
    <div className="mh-hero-glow flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-12 sm:py-16">
        <section className="mh-card w-full p-7 text-center sm:p-9">
          <div className="flex justify-center">
            <BrandMark variant="full" size="hero" href={null} />
          </div>

          <p className="mt-5 inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3.5 py-1 text-xs font-semibold tracking-wide text-[var(--brand-plum)]">
            {en.welcome.eyebrow}
          </p>

          <h1 className="mt-4 font-serif text-3xl font-semibold leading-tight tracking-tight text-[var(--brand-plum)]">
            {en.welcome.heading}
          </h1>

          <p className="mt-3 text-base leading-relaxed text-[var(--text-muted)]">
            {en.welcome.body}
          </p>

          <div className="mt-8 flex flex-col gap-3">
            <Link href="/register" className="mh-btn-primary w-full text-base">
              {en.welcome.primaryCta}
            </Link>
            <Link href="/login" className="mh-btn-secondary w-full text-base">
              {en.welcome.secondaryCta}
            </Link>
          </div>
        </section>

        <p className="mt-7 text-center text-sm text-[var(--text-muted)]">
          {en.welcome.clinicPrompt}{" "}
          <Link
            href="/clinic/login"
            className="font-semibold text-[var(--brand-plum)] underline decoration-[var(--brand-violet)] underline-offset-4 transition-colors hover:text-[var(--brand-purple)]"
          >
            {en.welcome.clinicCta}
          </Link>
        </p>
      </main>
    </div>
  );
}

import {
  ArrowRight,
  BookOpenCheck,
  HeartHandshake,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { en } from "@/lib/i18n";

export default function LandingPage() {
  const { welcome } = en;

  const navLinks = [
    { href: "#about", label: welcome.nav.about },
    { href: "#journey", label: welcome.nav.journey },
    { href: "#trust", label: welcome.nav.trust },
    { href: "#clinics", label: welcome.nav.clinics },
  ] as const;

  const storyHighlights = [
    {
      icon: ShieldCheck,
      title: welcome.story.highlights.ownershipTitle,
      body: welcome.story.highlights.ownershipBody,
    },
    {
      icon: BookOpenCheck,
      title: welcome.story.highlights.provenanceTitle,
      body: welcome.story.highlights.provenanceBody,
    },
    {
      icon: HeartHandshake,
      title: welcome.story.highlights.consentTitle,
      body: welcome.story.highlights.consentBody,
    },
  ] as const;

  const journeyStages = [
    {
      key: "pregnancy",
      image: "/images/stage-pregnancy.png",
      objectPosition: "object-top",
      number: welcome.journey.stages.pregnancy.number,
      title: welcome.journey.stages.pregnancy.title,
      body: welcome.journey.stages.pregnancy.body,
      alt: welcome.journey.stages.pregnancy.imageAlt,
    },
    {
      key: "birth",
      image: "/images/stage-birth.png",
      objectPosition: "object-center",
      number: welcome.journey.stages.birth.number,
      title: welcome.journey.stages.birth.title,
      body: welcome.journey.stages.birth.body,
      alt: welcome.journey.stages.birth.imageAlt,
    },
    {
      key: "child",
      image: "/images/stage-child.png",
      objectPosition: "object-top",
      number: welcome.journey.stages.child.number,
      title: welcome.journey.stages.child.title,
      body: welcome.journey.stages.child.body,
      alt: welcome.journey.stages.child.imageAlt,
    },
    {
      key: "clinic",
      image: "/images/stage-clinic.png",
      objectPosition: "object-center",
      number: welcome.journey.stages.clinic.number,
      title: welcome.journey.stages.clinic.title,
      body: welcome.journey.stages.clinic.body,
      alt: welcome.journey.stages.clinic.imageAlt,
    },
  ] as const;

  const trustPillars = [
    {
      number: welcome.trust.pillars.provenanceNumber,
      title: welcome.trust.pillars.provenanceTitle,
      body: welcome.trust.pillars.provenanceBody,
    },
    {
      number: welcome.trust.pillars.historyNumber,
      title: welcome.trust.pillars.historyTitle,
      body: welcome.trust.pillars.historyBody,
    },
    {
      number: welcome.trust.pillars.remindersNumber,
      title: welcome.trust.pillars.remindersTitle,
      body: welcome.trust.pillars.remindersBody,
    },
  ] as const;

  return (
    <div className="flex flex-1 flex-col bg-white text-[var(--text-charcoal)]">
      {/* Section 1 — Sleek Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-50 border-b border-[#230A49]/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between gap-4 px-6 lg:px-10">
          <BrandMark variant="compact" href="/" />

          <nav
            aria-label={welcome.nav.ariaLabel}
            className="hidden items-center gap-8 text-sm font-semibold text-[#230A49] md:flex"
          >
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="transition-colors hover:text-[#5B21B6]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm font-semibold text-[#230A49] transition-colors hover:bg-[#F5F0FA]"
            >
              {welcome.nav.signIn}
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#5B21B6] px-5 py-2 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(91,33,182,0.5)] transition-colors hover:bg-[#4B1D8C]"
            >
              {welcome.nav.getStarted}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Section 2 — Full-Viewport Bold Editorial Hero */}
        <section className="relative flex min-h-[82vh] items-center overflow-hidden bg-[#230A49] lg:min-h-[88vh]">
          <Image
            src="/images/hero-image.png"
            alt={welcome.hero.imageAlt}
            fill
            priority
            sizes="100vw"
            className="object-cover object-[78%_center]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#230A49]/92 via-[#230A49]/75 to-[#230A49]/85 lg:bg-gradient-to-r lg:from-[#230A49] lg:via-[#230A49]/85 lg:via-45% lg:to-transparent"
          />

          <div className="relative z-10 mx-auto w-full max-w-7xl px-6 py-20 lg:px-10">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D8B4FE]">
                {welcome.hero.eyebrow}
              </p>

              <h1 className="mt-5 text-4xl font-extrabold leading-[1.06] tracking-tight text-white sm:text-5xl lg:text-6xl">
                {welcome.hero.heading}
              </h1>

              <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#F3EDF8] sm:text-xl">
                {welcome.hero.body}
              </p>

              <div className="mt-9 flex flex-col gap-3.5 sm:flex-row sm:items-center">
                <Link
                  href="/register"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-base font-bold text-[#230A49] shadow-lg shadow-black/15 transition-colors hover:bg-[#F5F0FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>{welcome.hero.primaryCta}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/40 bg-white/10 px-7 py-3.5 text-base font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {welcome.hero.secondaryCta}
                </Link>
              </div>

              <p className="mt-7 text-sm font-medium text-[#EAE0F7]">
                {welcome.hero.clinicPrompt}{" "}
                <Link
                  href="/clinic/login"
                  className="font-semibold text-white underline underline-offset-4 transition-colors hover:text-[#D8B4FE] focus-visible:outline-white"
                >
                  {welcome.hero.clinicCta}
                </Link>
              </p>
            </div>
          </div>
        </section>

        {/* Section 3 — Editorial Welcome & Mission Split (#about) */}
        <section
          id="about"
          className="scroll-mt-24 bg-white py-24 lg:py-32"
        >
          <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-12 px-6 lg:grid-cols-12 lg:gap-16 lg:px-10">
            <div className="lg:col-span-6">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#5B21B6]">
                {welcome.story.eyebrow}
              </p>

              <h2 className="mt-4 text-3xl font-extrabold leading-tight text-[#230A49] sm:text-4xl lg:text-[42px]">
                {welcome.story.heading}
              </h2>

              <p className="mt-5 text-base leading-relaxed text-[#1A1523]">
                {welcome.story.body}
              </p>

              <ul className="mt-9 space-y-5">
                {storyHighlights.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.title} className="flex items-start gap-4">
                      <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EAE0F7] text-[#4B1D8C]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#230A49]">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-[#5B5566]">
                          {item.body}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="lg:col-span-6">
              <div className="relative mx-auto w-full max-w-lg">
                <div className="relative aspect-[4/5] w-full overflow-hidden rounded-3xl bg-[#F5F0FA] shadow-2xl shadow-[#230A49]/15">
                  <Image
                    src="/images/story-care.png"
                    alt={welcome.story.imageAlt}
                    fill
                    sizes="(max-width: 1024px) 100vw, 512px"
                    className="object-cover object-top"
                  />
                </div>

                <div className="mt-4 rounded-2xl bg-[#230A49] px-6 py-5 text-white shadow-xl shadow-[#230A49]/25 sm:absolute sm:-bottom-6 sm:-left-6 sm:mt-0 sm:max-w-xs">
                  <p className="font-[family-name:var(--font-jakarta)] text-base font-bold text-white">
                    {welcome.story.captionTitle}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#EAE0F7]">
                    {welcome.story.captionSubtitle}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4 — Braeburn-Style Full-Bleed 4-Stage Photo Showcase (#journey) */}
        <section
          id="journey"
          className="scroll-mt-24 bg-[#230A49] py-24 lg:py-32"
        >
          <div className="mx-auto w-full max-w-7xl px-6 lg:px-10">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D8B4FE]">
                {welcome.journey.eyebrow}
              </p>
              <h2 className="mt-4 text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-[42px]">
                {welcome.journey.heading}
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#EAE0F7] sm:text-lg">
                {welcome.journey.subtitle}
              </p>
            </div>

            <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {journeyStages.map((stage) => (
                <article
                  key={stage.key}
                  className="group relative aspect-[3/4] overflow-hidden rounded-2xl bg-[#160630] shadow-xl"
                >
                  <Image
                    src={stage.image}
                    alt={stage.alt}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className={`object-cover ${stage.objectPosition} transition-transform duration-700 group-hover:scale-105`}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#160630] via-[#160630]/65 to-transparent"
                  />

                  <div className="absolute inset-x-0 bottom-0 p-6">
                    <span className="inline-flex items-center rounded-full bg-[#5B21B6]/90 px-3 py-1 text-xs font-bold tracking-wider text-white">
                      {stage.number}
                    </span>
                    <h3 className="mt-3 text-xl font-bold leading-snug text-white">
                      {stage.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#EAE0F7]">
                      {stage.body}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Section 5 — Privacy & Trust Strip (#trust) */}
        <section
          id="trust"
          className="scroll-mt-24 bg-white py-24"
        >
          <div className="mx-auto w-full max-w-7xl px-6 lg:px-10">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#5B21B6]">
                {welcome.trust.eyebrow}
              </p>
              <h2 className="mt-4 text-3xl font-extrabold leading-tight text-[#230A49] sm:text-4xl">
                {welcome.trust.heading}
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
              {trustPillars.map((pillar) => (
                <article
                  key={pillar.number}
                  className="rounded-2xl border border-[#5B21B6]/10 bg-[#F5F0FA] p-8"
                >
                  <p className="font-[family-name:var(--font-jakarta)] text-2xl font-extrabold text-[#5B21B6]">
                    {pillar.number}
                  </p>
                  <h3 className="mt-4 text-xl font-bold text-[#230A49]">
                    {pillar.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#1A1523]">
                    {pillar.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Section 6 — For Mothers & For Clinics Feature Split (#clinics) */}
        <section
          id="clinics"
          className="scroll-mt-24 bg-[#F5F0FA] py-24"
        >
          <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-8 px-6 lg:grid-cols-2 lg:px-10">
            {/* For Mothers */}
            <article className="flex flex-col justify-between rounded-3xl border border-[#230A49]/10 bg-white p-10 shadow-lg shadow-[#230A49]/5 lg:p-12">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#5B21B6]">
                  {welcome.audience.mothers.eyebrow}
                </p>
                <h2 className="mt-4 text-3xl font-extrabold leading-tight text-[#230A49]">
                  {welcome.audience.mothers.heading}
                </h2>
                <p className="mt-3.5 text-base leading-relaxed text-[#5B5566]">
                  {welcome.audience.mothers.body}
                </p>
              </div>

              <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/register"
                  className="mh-btn-primary gap-2 px-7 text-sm sm:text-base"
                >
                  <span>{welcome.audience.mothers.primaryCta}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#230A49]/20 bg-white px-7 py-3 text-sm font-semibold text-[#230A49] transition-colors hover:bg-[#F5F0FA] sm:text-base"
                >
                  {welcome.audience.mothers.secondaryCta}
                </Link>
              </div>
            </article>

            {/* For Clinic Teams */}
            <article className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-[#230A49] p-10 text-white shadow-xl lg:p-12">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D8B4FE]">
                  {welcome.audience.clinics.eyebrow}
                </p>
                <h2 className="mt-4 text-3xl font-extrabold leading-tight text-white">
                  {welcome.audience.clinics.heading}
                </h2>
                <p className="mt-3.5 text-base leading-relaxed text-[#EAE0F7]">
                  {welcome.audience.clinics.body}
                </p>
              </div>

              <div className="mt-9">
                <Link
                  href="/clinic/login"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-bold text-[#230A49] transition-colors hover:bg-[#F5F0FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-base"
                >
                  <span>{welcome.audience.clinics.cta}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </article>
          </div>
        </section>
      </main>

      {/* Section 7 — Bold Deep Royal Footer */}
      <footer className="bg-[#160630] py-16 text-white">
        <div className="mx-auto w-full max-w-7xl px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-4">
              <BrandMark variant="compact" inverted href="/" />
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#EAE0F7]">
                {en.brand.tagline}
              </p>
            </div>

            <div className="md:col-span-3">
              <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-[#D8B4FE]">
                {welcome.footer.quickLinksHeading}
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link
                    href="/register"
                    className="font-medium text-white transition-colors hover:text-[#D8B4FE] focus-visible:outline-white"
                  >
                    {welcome.footer.getStarted}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/login"
                    className="font-medium text-white transition-colors hover:text-[#D8B4FE] focus-visible:outline-white"
                  >
                    {welcome.footer.motherSignIn}
                  </Link>
                </li>
                <li>
                  <Link
                    href="/clinic/login"
                    className="font-medium text-white transition-colors hover:text-[#D8B4FE] focus-visible:outline-white"
                  >
                    {welcome.footer.clinicSignIn}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-5">
              <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-[#D8B4FE]">
                {welcome.footer.disclaimerHeading}
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#EAE0F7]">
                {welcome.footer.disclaimer}
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

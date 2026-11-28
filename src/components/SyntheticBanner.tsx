import { ShieldAlert } from "lucide-react";
import { en } from "@/lib/i18n";

export function SyntheticBanner() {
  return (
    <div
      role="region"
      aria-label={en.syntheticBanner.badge}
      className="w-full bg-[var(--brand-plum)] px-4 py-2 text-xs text-white sm:text-sm"
    >
      <div className="mx-auto flex max-w-5xl items-center justify-center gap-2 text-center">
        <ShieldAlert
          className="h-4 w-4 shrink-0 text-[var(--surface-lavender)]"
          aria-hidden="true"
        />
        <p className="font-medium leading-snug">
          <span className="font-semibold">{en.syntheticBanner.badge}:</span>{" "}
          {en.syntheticBanner.message}
        </p>
      </div>
    </div>
  );
}

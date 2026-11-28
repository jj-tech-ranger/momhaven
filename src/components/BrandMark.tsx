import Image from "next/image";
import Link from "next/link";
import { en } from "@/lib/i18n";

interface BrandMarkProps {
  variant?: "full" | "compact";
  size?: "hero" | "auth" | "sm" | "md";
  href?: string | null;
  inverted?: boolean;
  className?: string;
}

const FULL_SIZE_CLASSES: Record<"hero" | "auth" | "sm" | "md", string> = {
  hero: "h-24 sm:h-28 w-auto",
  auth: "h-16 w-auto",
  sm: "h-14 w-auto",
  md: "h-20 w-auto",
};

export function BrandMark({
  variant = "full",
  size = "hero",
  href = "/",
  inverted = false,
  className,
}: BrandMarkProps) {
  const visual =
    variant === "compact" ? (
      <span className="inline-flex items-center gap-2.5">
        <Image
          src="/favicon.svg"
          alt=""
          width={36}
          height={36}
          className="h-9 w-9 shrink-0 rounded-xl shadow-xs"
        />
        <span
          className={`font-[family-name:var(--font-jakarta)] text-xl font-extrabold tracking-tight ${
            inverted ? "text-white" : "text-[var(--brand-plum)]"
          }`}
        >
          {en.brand.name}
        </span>
      </span>
    ) : (
      <Image
        src="/logo.svg"
        alt={en.brand.name}
        width={1402}
        height={1122}
        priority={size === "hero"}
        className={`rounded-2xl object-contain ${FULL_SIZE_CLASSES[size]}`}
      />
    );

  if (!href) {
    return (
      <span className={`inline-flex items-center ${className ?? ""}`}>
        {visual}
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label={en.brand.name}
      className={`inline-flex items-center rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 ${
        inverted
          ? "focus-visible:outline-white"
          : "focus-visible:outline-[var(--brand-purple)]"
      } ${className ?? ""}`}
    >
      {visual}
    </Link>
  );
}

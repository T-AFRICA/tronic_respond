import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { CartBadge } from "@/components/catalog/CartWidgets";
import { storeContainer } from "@/components/catalog/StoreParts";
import type { CatalogDict, CatalogLang } from "@/lib/catalog/i18n";
import { otherLang } from "@/lib/catalog/i18n";

export function catalogQuery(
  lang: CatalogLang,
  token: string | undefined,
  extra: Record<string, string | undefined> = {},
): string {
  const params = new URLSearchParams();
  if (lang === "sw") params.set("lang", "sw");
  if (token) params.set("t", token);
  for (const [k, v] of Object.entries(extra)) {
    if (v) params.set(k, v);
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

function GlobeIcon() {
  return (
    <svg
      className="h-5 w-5 sm:h-[22px] sm:w-[22px] shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

/** Solid TRONIC red bar: white logo left, language + Your Items right. */
export function CatalogHeader({
  lang,
  dict,
  token,
}: {
  lang: CatalogLang;
  dict: CatalogDict;
  token?: string;
}) {
  return (
    <header className="on-red sticky top-0 z-40 bg-tronic-red text-white">
      <div
        className={`${storeContainer} h-14 sm:h-16 lg:h-[68px] flex items-center justify-between gap-3`}
      >
        <Link
          href={`/catalog${catalogQuery(lang, token)}`}
          className="inline-flex items-center shrink-0 py-1"
          aria-label="TRONIC catalog home"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/tronic-logo-white.webp"
            alt="TRONIC"
            className="h-6 sm:h-8 lg:h-9 w-auto"
          />
        </Link>

        <nav className="flex items-center gap-3 sm:gap-5">
          <Link
            href={`/catalog${catalogQuery(otherLang(lang), token)}`}
            className="inline-flex items-center gap-1.5 sm:gap-2 h-10 text-[14px] sm:text-[16px] font-semibold text-white hover:text-white/80"
            title={dict.language}
            aria-label={dict.language}
          >
            <GlobeIcon />
            <span className="hidden sm:inline">{dict.language}</span>
            <ChevronDown
              size={16}
              strokeWidth={2.2}
              className="hidden sm:block -ml-0.5"
              aria-hidden
            />
          </Link>
          <span className="h-6 w-px bg-white/40" aria-hidden />
          <CartBadge
            href={`/catalog/cart${catalogQuery(lang, token)}`}
            label={dict.cart_title}
          />
        </nav>
      </div>
    </header>
  );
}

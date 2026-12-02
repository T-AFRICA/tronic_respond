import Link from "next/link";
import { CartBadge } from "@/components/catalog/CartWidgets";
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

const icon = "h-[17px] w-[17px] shrink-0";

function GlobeIcon() {
  return (
    <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z" />
    </svg>
  );
}

const storeNavItem =
  "relative inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full text-[13px] text-store-ink/80 hover:text-store-ink hover:bg-black/[0.04]";

export function CatalogHeader({
  lang,
  dict,
  token,
}: {
  lang: CatalogLang;
  dict: CatalogDict;
  token?: string;
}) {
  const waNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER;

  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl backdrop-saturate-150 border-b border-black/[0.06]">
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <Link
          href={`/catalog${catalogQuery(lang, token)}`}
          className="inline-flex items-center shrink-0 -ml-1 px-1 py-1"
          aria-label="TRONIC catalog home"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/tronic-logo.webp"
            alt="TRONIC"
            className="h-[18px] sm:h-5 w-auto"
          />
        </Link>

        <nav className="flex items-center gap-0.5 sm:gap-1">
          <Link
            href={`/catalog${catalogQuery(otherLang(lang), token)}`}
            className={storeNavItem}
            title={dict.language}
          >
            <GlobeIcon />
            <span className="hidden sm:inline">{dict.language}</span>
          </Link>
          {waNumber && (
            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className={storeNavItem}
              title={dict.talk_to_sales}
            >
              <ChatIcon />
              <span className="hidden lg:inline">{dict.talk_to_sales}</span>
            </a>
          )}
          <CartBadge
            href={`/catalog/cart${catalogQuery(lang, token)}`}
            label={dict.cart_title}
          />
        </nav>
      </div>
    </header>
  );
}

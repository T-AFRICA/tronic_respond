import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { AddToCartButton } from "@/components/catalog/CartWidgets";
import { ProductSearchBox } from "@/components/search/ProductSearchBox";
import type { CatalogDict, CatalogLang } from "@/lib/catalog/i18n";
import { formatAmount, titleCase } from "@/lib/catalog/format";

/** Page container shared by every catalog page. */
export const storeContainer = "max-w-[1180px] mx-auto px-4 sm:px-6";

/** Large page heading block (Arial Black title + quiet supporting line). */
export function StoreHeading({
  title,
  subtitle,
  aside,
}: {
  title: string;
  subtitle?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 pt-8 sm:pt-12 pb-6 sm:pb-8">
      <div className="min-w-0">
        <h1 className="display text-[28px] sm:text-[40px] leading-[1.08] text-store-ink">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 text-[15px] sm:text-[19px] text-store-muted leading-snug">
            {subtitle}
          </p>
        )}
      </div>
      {aside}
    </div>
  );
}

/** Search + category filter. Plain GET form — same params as before. */
export function StoreToolbar({
  action,
  lang,
  token,
  dict,
  q,
  category,
  skus,
  categories,
}: {
  action: string;
  lang: CatalogLang;
  token?: string;
  dict: CatalogDict;
  q?: string;
  category?: string;
  skus?: string;
  categories: { id: string; name: string }[];
}) {
  return (
    <form action={action} className="flex flex-wrap gap-2.5">
      {lang === "sw" && <input type="hidden" name="lang" value="sw" />}
      {token && <input type="hidden" name="t" value={token} />}
      {skus && <input type="hidden" name="skus" value={skus} />}
      <ProductSearchBox
        scope="catalog"
        defaultValue={q ?? ""}
        placeholder={dict.search_placeholder}
        className="flex-1 basis-full sm:basis-auto min-w-0 sm:min-w-64"
        iconClassName="left-4"
        inputClassName="w-full h-11 rounded-full bg-white border border-transparent pl-11 pr-10 text-[15px] text-store-ink placeholder:text-store-muted shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
        linkParams={{ lang: lang === "sw" ? "sw" : undefined, t: token }}
      />
      <div className="relative flex-1 sm:flex-none">
        <select
          name="category"
          defaultValue={category ?? ""}
          className="appearance-none w-full sm:w-auto h-11 rounded-full bg-white border border-transparent pl-4 pr-10 text-[15px] text-store-ink shadow-[0_1px_3px_rgba(0,0,0,0.06)] cursor-pointer"
        >
          <option value="">{dict.all_categories}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <ChevronDown
          size={16}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-store-muted pointer-events-none"
        />
      </div>
      <button className="h-11 rounded-full bg-store-ink hover:bg-black text-white text-[15px] font-semibold px-6">
        {dict.filter}
      </button>
    </form>
  );
}

/** Product tile: photography first, then name → reference → price → action. */
export function ProductCard({
  href,
  name,
  sku,
  meta,
  image,
  price,
  currency,
  offer = false,
  note,
  dict,
}: {
  href: string;
  name: string;
  sku: string;
  /** Secondary spec line, e.g. model number. */
  meta?: string | null;
  image: string | null;
  price: number | null;
  currency: string;
  /** Offer prices are shown in TRONIC red. */
  offer?: boolean;
  note?: string | null;
  dict: CatalogDict;
}) {
  const display = titleCase(name);
  return (
    <div className="group flex flex-col rounded-[18px] bg-white overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:shadow-[0_12px_34px_rgba(0,0,0,0.09)] motion-safe:hover:-translate-y-0.5 transition-[box-shadow,transform] duration-300 ease-out">
      <Link href={href} className="block" tabIndex={-1} aria-hidden>
        <div className="aspect-square flex items-center justify-center p-5 sm:p-8">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt=""
              className="max-h-full max-w-full object-contain motion-safe:group-hover:scale-[1.04] transition-transform duration-500 ease-out"
              loading="lazy"
            />
          ) : (
            <span className="display text-3xl text-store-line">T</span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col px-4 sm:px-5 pb-4 sm:pb-5">
        <Link
          href={href}
          className="text-[14px] sm:text-[16px] font-semibold leading-[1.3] text-store-ink line-clamp-2 min-h-[2.6em] hover:text-tronic-red"
        >
          {display}
        </Link>
        <p className="mt-1 text-[12px] text-store-muted truncate">
          {sku}
          {meta ? ` · ${meta}` : ""}
        </p>
        {note && (
          <p className="mt-0.5 text-[12px] text-store-muted">{note}</p>
        )}

        <div className="mt-auto pt-3 sm:pt-4">
          {price !== null && (
            <p
              className={`mb-3 text-[15px] sm:text-[17px] tabular-nums ${
                offer ? "text-tronic-red font-semibold" : "text-store-ink"
              }`}
            >
              {formatAmount(price)}{" "}
              <span className="text-[12px] text-store-muted font-normal">
                {currency}
              </span>
            </p>
          )}
          <AddToCartButton
            sku={sku}
            name={name}
            price={price}
            currency={currency}
            imageUrl={image}
            label={dict.add_to_cart}
            addedLabel={dict.in_cart}
          />
        </div>
      </div>
    </div>
  );
}

export function StoreGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
      {children}
    </div>
  );
}

export function StoreEmpty({ text }: { text: string }) {
  return (
    <div className="rounded-[18px] bg-white px-6 py-16 text-center">
      <p className="text-[15px] text-store-muted">{text}</p>
    </div>
  );
}

/** Previous / next pills around a quiet page indicator. */
export function StorePagination({
  page,
  totalPages,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
}) {
  if (totalPages <= 1) return null;
  const pill =
    "inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-store-ink shadow-[0_1px_3px_rgba(0,0,0,0.06)] hover:bg-store-ink hover:text-white";
  const off =
    "inline-flex h-10 w-10 items-center justify-center rounded-full text-store-line";
  return (
    <nav
      className="flex items-center justify-center gap-4 pt-10"
      aria-label="Pagination"
    >
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={pill} aria-label="Previous page">
          <ChevronLeft size={18} />
        </Link>
      ) : (
        <span className={off} aria-hidden>
          <ChevronLeft size={18} />
        </span>
      )}
      <span className="text-[13px] text-store-muted tabular-nums min-w-14 text-center">
        {page} / {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className={pill} aria-label="Next page">
          <ChevronRight size={18} />
        </Link>
      ) : (
        <span className={off} aria-hidden>
          <ChevronRight size={18} />
        </span>
      )}
    </nav>
  );
}

export function StoreFootnote({ text }: { text: string }) {
  return (
    <p className="pt-8 pb-12 text-center text-[12px] text-store-muted">
      {text}.
    </p>
  );
}

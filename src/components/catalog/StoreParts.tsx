import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Filter } from "lucide-react";
import { AddToCartButton } from "@/components/catalog/CartWidgets";
import { ProductSearchBox } from "@/components/search/ProductSearchBox";
import type { CatalogDict, CatalogLang } from "@/lib/catalog/i18n";
import { formatAmount, titleCase } from "@/lib/catalog/format";

/** Page container shared by every catalog page (and the nav bar). */
export const storeContainer = "max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8";

/** Page heading: Arial Black title + quiet supporting line. */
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
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 pt-5 sm:pt-7 pb-4 sm:pb-5">
      <div className="min-w-0">
        <h1 className="display text-[24px] sm:text-[28px] lg:text-[32px] leading-[1.15] text-store-ink">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-[14px] sm:text-[17px] text-store-muted leading-snug">
            {subtitle}
          </p>
        )}
      </div>
      {aside}
    </div>
  );
}

/** "98 products" line above the grid. */
export function StoreCount({
  count,
  label,
  children,
}: {
  count: number;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <p className="pt-4 sm:pt-5 pb-3 sm:pb-4 text-[14px] sm:text-[15px] text-store-ink">
      <span className="font-bold tabular-nums">
        {count.toLocaleString("en-US")}
      </span>{" "}
      {label}
      {children}
    </p>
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
    <form
      action={action}
      className="grid grid-cols-[1fr_auto] lg:grid-cols-[minmax(0,1fr)_minmax(220px,320px)_auto] gap-2.5 sm:gap-3"
    >
      {lang === "sw" && <input type="hidden" name="lang" value="sw" />}
      {token && <input type="hidden" name="t" value={token} />}
      {skus && <input type="hidden" name="skus" value={skus} />}
      <ProductSearchBox
        scope="catalog"
        defaultValue={q ?? ""}
        placeholder={dict.search_placeholder}
        className="col-span-2 lg:col-span-1 min-w-0"
        iconClassName="left-3.5"
        inputClassName="w-full h-11 sm:h-12 rounded-xl bg-white border border-store-line hover:border-[#b9b9c0] pl-11 pr-10 text-[15px] sm:text-[16px] text-store-ink placeholder:text-store-muted"
        linkParams={{ lang: lang === "sw" ? "sw" : undefined, t: token }}
      />
      <div className="relative min-w-0">
        <select
          name="category"
          defaultValue={category ?? ""}
          aria-label={dict.all_categories}
          className="appearance-none w-full h-11 sm:h-12 rounded-xl bg-white border border-store-line hover:border-[#b9b9c0] pl-4 pr-10 text-[15px] sm:text-[16px] text-store-ink cursor-pointer truncate"
        >
          <option value="">{dict.all_categories}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <ChevronDown
          size={18}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-store-ink pointer-events-none"
        />
      </div>
      <button className="inline-flex items-center justify-center gap-2 h-11 sm:h-12 rounded-xl bg-[#1d1d1f] hover:bg-black text-white text-[15px] sm:text-[16px] font-semibold px-5 sm:px-8">
        <Filter size={17} strokeWidth={2} aria-hidden />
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
  meta: _meta,
  image,
  price,
  currency,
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
  /** Offer listing (prices stay carbon black; the note carries the offer). */
  offer?: boolean;
  note?: string | null;
  dict: CatalogDict;
}) {
  // Card shows the product name as stored (re-cased only); no separate
  // spec/colour row.
  const title = titleCase(name);
  return (
    <div className="group flex flex-col rounded-2xl bg-white overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)] transition-shadow duration-300 ease-out">
      <Link href={href} className="block" tabIndex={-1} aria-hidden>
        <div className="aspect-[4/3] flex items-center justify-center px-3 pt-3 sm:px-4 sm:pt-4 overflow-hidden">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt=""
              className="h-full w-full object-contain group-hover:scale-110 transition-transform duration-500 ease-out"
              loading="lazy"
            />
          ) : (
            <span className="display text-3xl text-store-line">T</span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col px-3 sm:px-4 pt-3 pb-3 sm:pb-4">
        {/* Name + SKU sit together; the block reserves two name lines so
            every card has the same height and the spare room falls above
            the price, not between name and SKU. */}
        <div className="min-h-[calc(2.6*var(--name-size)+1.75em)] [--name-size:14px] sm:[--name-size:16px]">
          <Link
            href={href}
            title={title}
            className="text-[14px] sm:text-[16px] font-bold leading-[1.3] text-store-ink line-clamp-2 hover:text-tronic-red"
          >
            {title}
          </Link>
          <p className="mt-1 text-[12.5px] sm:text-[13.5px] text-store-muted truncate">
            {dict.sku}: {sku}
          </p>
        </div>
        {note && (
          <p className="mt-0.5 text-[12px] text-store-muted">{note}</p>
        )}

        <div className="mt-auto pt-2">
          <p className="mb-2.5 sm:mb-3 min-h-[1.4em] text-[16px] sm:text-[19px] font-bold leading-tight text-store-ink tabular-nums">
            {price !== null && (
              <>
                {formatAmount(price)} {currency}
              </>
            )}
          </p>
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
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-4">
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

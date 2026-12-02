import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getLang, t } from "@/lib/catalog/i18n";
import { CatalogHeader, catalogQuery } from "@/components/catalog/CatalogHeader";
import {
  ProductCard,
  StoreEmpty,
  StoreFootnote,
  StoreGrid,
  StoreHeading,
  StorePagination,
  StoreToolbar,
  storeContainer,
} from "@/components/catalog/StoreParts";

export const metadata = { title: "TRONIC Special Offers" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

/**
 * Public, mobile-first catalog of ACTIVE offers only.
 * Shows exclusively published products whose offer price has been verified —
 * unverified pilot pricing never reaches customers.
 */
export default async function OffersCatalogPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    page?: string;
    lang?: string;
    t?: string;
  }>;
}) {
  const sp = await searchParams;
  const lang = getLang(sp.lang);
  const dict = t(lang);
  const token = sp.t;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createSupabaseServerClient();

  let query = supabase
    .from("active_offer_products")
    .select(
      "product_id, sku, product_name, category_id, ends_at, offer_price, currency",
      { count: "exact" },
    )
    .eq("price_verified", true)
    .eq("visibility", "published")
    .order("product_name")
    .range(from, from + PAGE_SIZE - 1);

  if (sp.q) query = query.ilike("search_text", `%${sp.q.trim().toLowerCase()}%`);
  if (sp.category) query = query.eq("category_id", sp.category);

  const [{ data: rows, count }, { data: categories }] = await Promise.all([
    query,
    supabase.from("categories").select("id, name").eq("is_active", true).order("name"),
  ]);

  const ids = (rows ?? []).map((r) => r.product_id);
  const { data: images } = ids.length
    ? await supabase
        .from("product_images")
        .select("product_id, public_url, is_primary")
        .in("product_id", ids)
    : { data: [] };

  const imageOf = (id: string) => {
    const list = (images ?? []).filter((i) => i.product_id === id);
    return list.find((i) => i.is_primary)?.public_url ?? list[0]?.public_url ?? null;
  };

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const baseExtra = { q: sp.q, category: sp.category };

  return (
    <>
      <CatalogHeader lang={lang} dict={dict} token={token} />

      <main className={storeContainer}>
        <StoreHeading
          title={dict.offers_title}
          aside={
            <Link
              href={`/catalog${catalogQuery(lang, token)}`}
              className="text-[15px] text-tronic-red hover:underline underline-offset-4"
            >
              {dict.browse_catalog}
            </Link>
          }
        />

        <StoreToolbar
          action="/catalog/offers"
          lang={lang}
          token={token}
          dict={dict}
          q={sp.q}
          category={sp.category}
          categories={categories ?? []}
        />

        <p className="pt-6 pb-4 text-[13px] text-store-muted">
          {(count ?? 0).toLocaleString("en-US")} {dict.products}
        </p>

        {(rows ?? []).length === 0 ? (
          <StoreEmpty text={dict.no_offers} />
        ) : (
          <StoreGrid>
            {(rows ?? []).map((r) => (
              <ProductCard
                key={r.product_id}
                href={`/catalog/p/${encodeURIComponent(r.sku)}${catalogQuery(lang, token, baseExtra)}`}
                name={r.product_name}
                sku={r.sku}
                image={imageOf(r.product_id)}
                price={Number(r.offer_price)}
                currency={r.currency}
                offer
                note={
                  r.ends_at
                    ? `${dict.offer_valid_until} ${new Date(r.ends_at).toLocaleDateString("en-GB")}`
                    : null
                }
                dict={dict}
              />
            ))}
          </StoreGrid>
        )}

        <StorePagination
          page={page}
          totalPages={totalPages}
          hrefFor={(n) =>
            `/catalog/offers${catalogQuery(lang, token, { ...baseExtra, page: String(n) })}`
          }
        />

        <StoreFootnote text={dict.offer_price_note} />
      </main>
    </>
  );
}

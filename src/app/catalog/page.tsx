import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getLang, t } from "@/lib/catalog/i18n";
import {
  CatalogHeader,
  catalogQuery,
} from "@/components/catalog/CatalogHeader";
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

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    skus?: string;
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
    .from("products")
    .select(
      "id, sku, name, brand, model_number, currency, availability, product_images(public_url, is_primary)",
      { count: "exact" },
    )
    .eq("visibility", "published")
    .order("name")
    .range(from, from + PAGE_SIZE - 1);

  if (sp.q) query = query.ilike("search_text", `%${sp.q.trim().toLowerCase()}%`);
  if (sp.category) query = query.eq("category_id", sp.category);
  if (sp.skus) {
    const skuList = sp.skus.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 50);
    if (skuList.length > 0) query = query.in("sku", skuList);
  }

  const [{ data: products, count }, { data: categories }] = await Promise.all([
    query,
    supabase
      .from("categories")
      .select("id, name")
      .eq("is_active", true)
      .order("name"),
  ]);

  const ids = (products ?? []).map((p) => p.id);
  const { data: prices } = ids.length
    ? await supabase
        .from("product_prices")
        .select("product_id, amount, currency, effective_from")
        .eq("price_type", "retail")
        .in("product_id", ids)
        .order("effective_from", { ascending: false })
    : { data: [] };

  const priceOf = (id: string) => prices?.find((p) => p.product_id === id);
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const baseExtra = { q: sp.q, category: sp.category, skus: sp.skus };

  return (
    <>
      <CatalogHeader lang={lang} dict={dict} token={token} />

      <main className={storeContainer}>
        <StoreHeading title={dict.title} subtitle={dict.tagline} />

        <StoreToolbar
          action="/catalog"
          lang={lang}
          token={token}
          dict={dict}
          q={sp.q}
          category={sp.category}
          skus={sp.skus}
          categories={categories ?? []}
        />

        <p className="pt-6 pb-4 text-[13px] text-store-muted">
          {(count ?? 0).toLocaleString("en-US")} {dict.products}
          {sp.skus && (
            <>
              {" · "}
              <Link
                href={`/catalog${catalogQuery(lang, token)}`}
                className="text-tronic-red hover:underline underline-offset-2"
              >
                {dict.browse_catalog}
              </Link>
            </>
          )}
        </p>

        {(products ?? []).length === 0 ? (
          <StoreEmpty text={dict.no_products} />
        ) : (
          <StoreGrid>
            {(products ?? []).map((p) => {
              const images = (p.product_images ?? []) as {
                public_url: string;
                is_primary: boolean;
              }[];
              const image =
                images.find((i) => i.is_primary)?.public_url ??
                images[0]?.public_url ??
                null;
              const price = priceOf(p.id);
              const model =
                p.model_number && p.model_number !== p.sku
                  ? p.model_number
                  : null;
              return (
                <ProductCard
                  key={p.id}
                  href={`/catalog/p/${encodeURIComponent(p.sku)}${catalogQuery(lang, token, baseExtra)}`}
                  name={p.name}
                  sku={p.sku}
                  meta={model}
                  image={image}
                  price={price ? Number(price.amount) : null}
                  currency={price?.currency ?? p.currency}
                  dict={dict}
                />
              );
            })}
          </StoreGrid>
        )}

        <StorePagination
          page={page}
          totalPages={totalPages}
          hrefFor={(n) =>
            `/catalog${catalogQuery(lang, token, { ...baseExtra, page: String(n) })}`
          }
        />

        <StoreFootnote text={dict.price_note} />
      </main>
    </>
  );
}

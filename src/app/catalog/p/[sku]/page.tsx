import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, MessageCircle } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getLang, t } from "@/lib/catalog/i18n";
import {
  CatalogHeader,
  catalogQuery,
} from "@/components/catalog/CatalogHeader";
import { AddToCartButton } from "@/components/catalog/CartWidgets";
import { storeContainer } from "@/components/catalog/StoreParts";
import { formatAmount, splitProductName } from "@/lib/catalog/format";

export const dynamic = "force-dynamic";

export default async function CatalogProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ sku: string }>;
  searchParams: Promise<{ lang?: string; t?: string; q?: string; category?: string; skus?: string }>;
}) {
  const { sku } = await params;
  const sp = await searchParams;
  const lang = getLang(sp.lang);
  const dict = t(lang);
  const token = sp.t;

  const supabase = await createSupabaseServerClient();
  const { data: product } = await supabase
    .from("products")
    .select(
      "id, sku, name, brand, model_number, description, currency, availability, unit_of_measure, product_images(public_url, is_primary, sort_order), product_specifications(spec_key, spec_value, unit, sort_order), categories(name)",
    )
    .eq("sku", decodeURIComponent(sku))
    .eq("visibility", "published")
    .single();

  if (!product) notFound();

  const { data: prices } = await supabase
    .from("product_prices")
    .select("amount, currency, effective_from")
    .eq("product_id", product.id)
    .eq("price_type", "retail")
    .order("effective_from", { ascending: false })
    .limit(1);

  const price = prices?.[0];
  const images = ((product.product_images ?? []) as {
    public_url: string;
    is_primary: boolean;
    sort_order: number;
  }[]).sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
  const specs = ((product.product_specifications ?? []) as {
    spec_key: string;
    spec_value: string;
    unit: string;
    sort_order: number;
  }[]).sort((a, b) => a.sort_order - b.sort_order);
  const category = Array.isArray(product.categories)
    ? product.categories[0]
    : product.categories;

  const availabilityLabel =
    product.availability === "available"
      ? dict.available
      : product.availability === "on_request"
        ? dict.on_request
        : dict.discontinued;
  const availabilityDot =
    product.availability === "available"
      ? "bg-green-600"
      : product.availability === "on_request"
        ? "bg-amber-500"
        : "bg-store-muted";

  const details: { label: string; value: React.ReactNode }[] = [
    { label: dict.sku, value: product.sku },
    ...(product.brand ? [{ label: dict.brand, value: product.brand }] : []),
    ...(product.model_number
      ? [{ label: dict.model, value: product.model_number }]
      : []),
    ...(category
      ? [
          {
            label: dict.all_categories.replace("All ", "").replace("Aina zote", "Aina"),
            value: category.name,
          },
        ]
      : []),
    {
      label: dict.availability,
      value: (
        <span className="inline-flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${availabilityDot}`} />
          {availabilityLabel}
        </span>
      ),
    },
  ];

  const { title: name, rating, colour } = splitProductName(product.name, product.sku);
  const specLine = [rating, colour].filter(Boolean).join(" · ");
  // Many imported descriptions just repeat the product name — skip those.
  const description =
    product.description &&
    product.description.trim().toLowerCase() !== product.name.trim().toLowerCase()
      ? product.description
      : null;

  return (
    <>
      <CatalogHeader lang={lang} dict={dict} token={token} />

      <main className={`${storeContainer} pb-16`}>
        <div className="pt-6 sm:pt-8">
          <Link
            href={`/catalog${catalogQuery(lang, token, { q: sp.q, category: sp.category, skus: sp.skus })}`}
            className="inline-flex items-center gap-1 text-[13px] text-store-muted hover:text-store-ink"
          >
            <ChevronLeft size={15} />
            {dict.back_to_catalog}
          </Link>
        </div>

        <div className="mt-5 grid gap-6 lg:gap-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-start">
          {/* Photography */}
          <div>
            <div className="aspect-square rounded-[28px] bg-white flex items-center justify-center p-8 sm:p-14 overflow-hidden">
              {images[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={images[0].public_url}
                  alt={name}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="display text-6xl text-store-line">T</span>
              )}
            </div>
            {images.length > 1 && (
              <div className="mt-3 flex gap-3 overflow-x-auto">
                {images.slice(1, 6).map((img, i) => (
                  <div
                    key={i}
                    className="h-20 w-20 shrink-0 rounded-2xl bg-white p-2 flex items-center justify-center"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.public_url}
                      alt=""
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Buying column */}
          <div className="lg:sticky lg:top-24 space-y-6">
            <div>
              {category && (
                <p className="text-[13px] text-store-muted mb-2">{category.name}</p>
              )}
              <h1 className="display text-[26px] sm:text-[34px] leading-[1.12] text-store-ink">
                {name}
              </h1>
              {specLine && (
                <p className="mt-2 text-[16px] text-store-ink">{specLine}</p>
              )}
              <p className="mt-1 text-[14px] text-store-muted">
                {dict.sku}: {product.sku}
              </p>
            </div>

            {price && (
              <div>
                <p className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-store-ink tabular-nums">
                  {formatAmount(Number(price.amount))}{" "}
                  <span className="text-[15px] font-normal text-store-muted">
                    {price.currency}
                  </span>
                </p>
                <p className="mt-1 text-[12px] text-store-muted">{dict.price_note}</p>
              </div>
            )}

            <AddToCartButton
              sku={product.sku}
              name={product.name}
              price={price ? Number(price.amount) : null}
              currency={price?.currency ?? product.currency}
              imageUrl={images[0]?.public_url ?? null}
              label={dict.add_to_cart}
              addedLabel={dict.in_cart}
              withQty
              qtyLabel={dict.quantity}
            />

            {process.env.NEXT_PUBLIC_WHATSAPP_NUMBER && (
              <a
                href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER}?text=${encodeURIComponent(`${product.name} (${product.sku})`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-[15px] text-store-ink ring-1 ring-store-line hover:ring-store-ink/40"
              >
                <MessageCircle size={17} className="text-green-600" />
                {dict.talk_to_sales}
              </a>
            )}

            <dl className="rounded-[18px] bg-white px-5 divide-y divide-black/[0.06]">
              {details.map((d) => (
                <div
                  key={d.label}
                  className="flex items-center justify-between gap-4 py-3.5 text-[14px]"
                >
                  <dt className="text-store-muted">{d.label}</dt>
                  <dd className="text-store-ink text-right">{d.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {(description || specs.length > 0) && (
          <div className="mt-12 sm:mt-16 grid gap-5 lg:grid-cols-2 items-start">
            {description && (
              <section className="rounded-[18px] bg-white p-6 sm:p-8">
                <h2 className="text-[21px] font-semibold tracking-tight text-store-ink mb-3">
                  {dict.description}
                </h2>
                <p className="text-[15px] leading-relaxed text-store-ink/80 whitespace-pre-wrap">
                  {description}
                </p>
              </section>
            )}

            {specs.length > 0 && (
              <section className="rounded-[18px] bg-white p-6 sm:p-8">
                <h2 className="text-[21px] font-semibold tracking-tight text-store-ink mb-2">
                  {dict.specifications}
                </h2>
                <dl className="divide-y divide-black/[0.06]">
                  {specs.map((s) => (
                    <div
                      key={s.spec_key}
                      className="grid grid-cols-2 gap-4 py-3 text-[14px]"
                    >
                      <dt className="text-store-muted">{s.spec_key}</dt>
                      <dd className="text-store-ink">
                        {s.spec_value}
                        {s.unit ? ` ${s.unit}` : ""}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          </div>
        )}
      </main>
    </>
  );
}

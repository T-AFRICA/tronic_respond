import Link from "next/link";
import { ChevronLeft, MessageCircle } from "lucide-react";
import { getLang, t } from "@/lib/catalog/i18n";
import {
  CatalogHeader,
  catalogQuery,
} from "@/components/catalog/CatalogHeader";
import { CartView } from "@/components/catalog/CartView";
import { storeContainer } from "@/components/catalog/StoreParts";
import { verifyCatalogToken } from "@/lib/catalog/links";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your Selection — TRONIC" };

export default async function CatalogCartPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string; t?: string }>;
}) {
  const sp = await searchParams;
  const lang = getLang(sp.lang);
  const dict = t(lang);
  const token = sp.t;

  // Personalized link (?t=<signed token> from a broadcast): pre-fill the
  // quotation form with the known customer's details. Invalid/expired tokens
  // are simply ignored — the form stays blank.
  let initial: { name: string; phone: string; company: string } | undefined;
  if (token) {
    const customerId = verifyCatalogToken(token);
    if (customerId) {
      const admin = createSupabaseAdminClient();
      const { data: customer } = await admin
        .from("customers")
        .select("full_name, whatsapp_phone, company_name")
        .eq("id", customerId)
        .maybeSingle();
      if (customer) {
        initial = {
          name: customer.full_name ?? "",
          phone: customer.whatsapp_phone ?? "",
          company: customer.company_name ?? "",
        };
      }
    }
  }

  return (
    <>
      <CatalogHeader lang={lang} dict={dict} token={token} />
      <main className={`${storeContainer} pb-16`}>
        <div className="pt-6 sm:pt-8 pb-6 sm:pb-8">
          <Link
            href={`/catalog${catalogQuery(lang, token)}`}
            className="inline-flex items-center gap-1 text-[13px] text-store-muted hover:text-store-ink"
          >
            <ChevronLeft size={15} />
            {dict.back_to_catalog}
          </Link>
          <h1 className="display mt-3 text-[28px] sm:text-[40px] leading-[1.08] text-store-ink">
            {dict.cart_title}
          </h1>
        </div>
        <CartView
          dict={dict}
          catalogHref={`/catalog${catalogQuery(lang, token)}`}
          token={token}
          initial={initial}
        />
        {process.env.NEXT_PUBLIC_WHATSAPP_NUMBER && (
          <p className="text-center pt-10">
            <a
              href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-[14px] text-store-ink/80 hover:text-store-ink"
            >
              <MessageCircle size={16} className="text-green-600" />
              {dict.talk_to_sales}
            </a>
          </p>
        )}
      </main>
    </>
  );
}

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import { computeTotals, type QuotationLineInput } from "@/modules/quotations/service";

/**
 * Turn what staff type into E.164. Tanzanian local formats are the default:
 * "0753 786 125" → "+255753786125", "255753786125" → "+255753786125".
 */
function toE164(raw: string): string | null {
  let s = raw.replace(/[\s\-().]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (/^0\d{9}$/.test(s)) s = `+255${s.slice(1)}`;
  if (/^255\d{9}$/.test(s)) s = `+${s}`;
  if (/^[67]\d{8}$/.test(s)) s = `+255${s}`;
  return /^\+[1-9]\d{6,14}$/.test(s) ? s : null;
}

/**
 * Start a quotation without an RFQ (walk-in, phone call, any customer).
 * Reuses the customer when the number already exists, otherwise creates one,
 * then opens the quotation editor where products are added by SKU.
 */
export async function createDirectQuotation(formData: FormData) {
  const profile = await requirePermission("quotations.write");
  const phone = toE164(String(formData.get("phone") ?? ""));
  const fullName = String(formData.get("full_name") ?? "").trim().slice(0, 120);
  const company = String(formData.get("company_name") ?? "").trim().slice(0, 160);

  // Selected products: [{ product_id, quantity }]. Prices are looked up here,
  // never taken from the browser.
  let picked: { product_id: string; quantity: number }[] = [];
  try {
    const raw = JSON.parse(String(formData.get("items") ?? "[]"));
    if (Array.isArray(raw)) {
      picked = raw
        .map((r) => ({
          product_id: String(r?.product_id ?? ""),
          quantity: Math.min(1_000_000, Math.max(1, Math.floor(Number(r?.quantity) || 1))),
        }))
        .filter((r) => /^[0-9a-f-]{36}$/i.test(r.product_id))
        .slice(0, 200);
    }
  } catch {
    picked = [];
  }
  if (picked.length === 0) redirect("/dashboard/quotations/new?error=items");
  if (!phone) redirect("/dashboard/quotations/new?error=phone");

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("customers")
    .select("id, full_name, company_name")
    .eq("whatsapp_phone", phone)
    .maybeSingle();

  let customerId = existing?.id as string | undefined;
  if (existing) {
    // Fill in blanks only — never overwrite what's already on the record.
    const patch: Record<string, string> = {};
    if (!existing.full_name && fullName) patch.full_name = fullName;
    if (!existing.company_name && company) patch.company_name = company;
    if (Object.keys(patch).length) {
      await admin.from("customers").update(patch).eq("id", existing.id);
    }
  } else {
    if (fullName.length < 2) redirect("/dashboard/quotations/new?error=name");
    const { data: created, error } = await admin
      .from("customers")
      .insert({
        whatsapp_phone: phone,
        full_name: fullName,
        company_name: company,
        country_id: profile.country_id,
        assigned_staff_id: profile.id,
      })
      .select("id")
      .single();
    if (error || !created) redirect("/dashboard/quotations/new?error=customer");
    customerId = created.id;
  }

  const supabase = await createSupabaseServerClient();
  const { data: quotation, error: qError } = await supabase
    .from("quotations")
    .insert({
      customer_id: customerId,
      status: "under_review",
      prepared_by: profile.id,
    })
    .select("id")
    .single();
  if (qError || !quotation) redirect("/dashboard/quotations/new?error=save");

  const ids = picked.map((p) => p.product_id);
  const [{ data: products }, { data: prices }] = await Promise.all([
    supabase.from("products").select("id, sku, name").in("id", ids),
    supabase
      .from("current_product_prices")
      .select("product_id, price_type, amount")
      .in("product_id", ids)
      .eq("price_type", "retail"),
  ]);
  const productById = new Map((products ?? []).map((p) => [p.id, p]));
  const retail = (id: string) =>
    Number(prices?.find((x) => x.product_id === id)?.amount ?? 0);

  const lines: QuotationLineInput[] = picked
    .filter((p) => productById.has(p.product_id))
    .map((p) => {
      const prod = productById.get(p.product_id)!;
      const price = retail(p.product_id);
      return {
        product_id: prod.id,
        sku: prod.sku,
        product_name: prod.name,
        quantity: p.quantity,
        list_price: price,
        price_type: "retail",
        unit_price: price,
        discount_pct: 0,
        tax_pct: 0,
        availability_note: "",
      };
    });

  if (lines.length > 0) {
    const totals = computeTotals(lines, 0);
    await supabase.from("quotation_items").insert(
      totals.lines.map((l, idx) => ({
        quotation_id: quotation.id,
        product_id: l.product_id,
        sku: l.sku,
        product_name: l.product_name,
        quantity: l.quantity,
        list_price: l.list_price,
        price_type: l.price_type,
        unit_price: l.unit_price,
        discount_pct: 0,
        tax_pct: 0,
        line_total: l.line_total,
        availability_note: "",
        sort_order: idx,
      })),
    );
    await supabase
      .from("quotations")
      .update({
        subtotal: totals.subtotal,
        discount_total: totals.discount_total,
        tax_total: totals.tax_total,
        grand_total: totals.grand_total,
      })
      .eq("id", quotation.id);
  }

  await admin.from("audit_logs").insert({
    actor_id: profile.id,
    action: "quotation.created_direct",
    entity_type: "quotation",
    entity_id: quotation.id,
    after: { customer_id: customerId, new_customer: !existing, items: lines.length },
  });

  revalidatePath("/dashboard/quotations");
  redirect(`/dashboard/quotations/${quotation.id}`);
}

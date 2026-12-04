"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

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

  await admin.from("audit_logs").insert({
    actor_id: profile.id,
    action: "quotation.created_direct",
    entity_type: "quotation",
    entity_id: quotation.id,
    after: { customer_id: customerId, new_customer: !existing },
  });

  revalidatePath("/dashboard/quotations");
  redirect(`/dashboard/quotations/${quotation.id}`);
}

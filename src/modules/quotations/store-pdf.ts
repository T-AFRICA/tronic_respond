import type { SupabaseClient } from "@supabase/supabase-js";
import { renderQuotationPdf } from "@/modules/quotations/pdf";

/**
 * Render the quotation PDF with the current design and store it at
 * quotations/<reference>/v<version>.pdf (overwriting), then record the path.
 * Used by "Generate PDF" and right before every send, so customers always
 * receive the latest layout. Returns the storage path, or null on failure.
 */
export async function renderAndStoreQuotationPdf(
  admin: SupabaseClient,
  quotationId: string,
): Promise<string | null> {
  const { data: q } = await admin
    .from("quotations")
    .select("*, quotation_items(*), customers(full_name, company_name, whatsapp_phone, email), preparer:profiles!quotations_prepared_by_fkey(full_name)")
    .eq("id", quotationId)
    .single();
  if (!q) return null;

  const customer = Array.isArray(q.customers) ? q.customers[0] : q.customers;
  const pdfBytes = await renderQuotationPdf({
    quotation: q,
    customer,
    preparedBy: (Array.isArray(q.preparer) ? q.preparer[0] : q.preparer)?.full_name ?? null,
  });

  const storagePath = `${q.reference}/v${q.version}.pdf`;
  const { error } = await admin.storage
    .from("quotations")
    .upload(storagePath, Buffer.from(pdfBytes), {
      contentType: "application/pdf",
      upsert: true,
    });
  if (error) return null;

  if (q.pdf_storage_path !== storagePath) {
    await admin
      .from("quotations")
      .update({ pdf_storage_path: storagePath })
      .eq("id", quotationId);
  }
  return storagePath;
}

/**
 * WhatsApp delivery helpers for quotation PDFs.
 *
 * Inside the customer's 24h window a quotation goes out as a plain document
 * message. Outside it, WhatsApp only allows approved templates, so the PDF is
 * sent as the DOCUMENT header of the quotation template
 * (respondIoConfig.quotationTemplateName, default "tronic_quotation").
 */

import {
  createOrUpdateContact,
  getContact,
  getContactByPhone,
  getMessageStatus,
  listChannelTemplates,
  RespondIoError,
  type ChannelTemplate,
} from "@/integrations/respondio/client";
import { respondIoConfig } from "@/lib/config";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Customers who came in through the website (RFQ form) have never written on
 * WhatsApp, so they have no Respond.io contact. Find the contact by phone, or
 * create it, and remember the id on the customer row. Returns null when
 * Respond.io can't hold the number (e.g. it rejects the phone as invalid).
 */
export async function ensureRespondIoContact(
  admin: SupabaseClient,
  customer: {
    id: string;
    respondio_contact_id: string | number | null;
    whatsapp_phone: string | null;
    full_name: string | null;
    company_name?: string | null;
  },
): Promise<string | null> {
  if (customer.respondio_contact_id) return String(customer.respondio_contact_id);
  const phone = customer.whatsapp_phone?.trim();
  if (!phone || !/^\+[1-9]\d{6,14}$/.test(phone)) return null;

  let contactId: number | null = null;
  try {
    const found = await getContactByPhone(phone);
    if (typeof found?.id === "number") contactId = found.id;
  } catch (e) {
    if (!(e instanceof RespondIoError && e.status === 404)) throw e;
  }

  if (!contactId) {
    const [first, ...rest] = (customer.full_name ?? "").trim().split(/\s+/);
    const created = await createOrUpdateContact(phone, {
      firstName: first || customer.company_name || "Customer",
      lastName: rest.join(" ") || (first ? customer.company_name ?? "" : ""),
    });
    if (typeof created?.id !== "number") return null;
    // Respond.io may accept the request but drop a phone it considers
    // invalid — such a contact can't receive WhatsApp, so don't link it.
    // The phone is attached a few seconds after creation, so poll briefly.
    let hasPhone = false;
    for (let i = 0; i < 6 && !hasPhone; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const check = await getContact(created.id).catch(() => null);
      hasPhone = Boolean(check?.phone);
    }
    if (!hasPhone) return null;
    contactId = created.id;
  }

  await admin
    .from("customers")
    .update({ respondio_contact_id: String(contactId) })
    .eq("id", customer.id);
  return String(contactId);
}

export const WINDOW_MS = 24 * 3600 * 1000;

export type QuotationTemplate = {
  channelId: number;
  name: string;
  languageCode: string;
  hasDocumentHeader: boolean;
  bodyVariableCount: number;
};

function describe(def: ChannelTemplate, channelId: number): QuotationTemplate {
  const header = def.components?.find((c) => /header/i.test(c.type));
  const body = def.components?.find((c) => /body/i.test(c.type));
  const vars = new Set((body?.text ?? "").match(/\{\{\s*\d+\s*\}\}/g) ?? []);
  return {
    channelId,
    name: def.name,
    languageCode: def.languageCode ?? "en",
    hasDocumentHeader: /document/i.test(header?.format ?? ""),
    bodyVariableCount: vars.size,
  };
}

/**
 * Find the approved quotation template, preferring the channel the customer
 * talks on, then the main business channel. Templates belong to a WhatsApp
 * account, so a coexistence number may not have it.
 */
export async function findQuotationTemplate(
  preferredChannelId: number,
): Promise<QuotationTemplate | null> {
  // The approved template on the Broadcasting channel is spelled
  // "tronic_qoutation"; approved names can't be edited, so accept both.
  const names = [
    respondIoConfig.quotationTemplateName(),
    "tronic_quotation",
    "tronic_qoutation",
  ];
  const fallback = Number(respondIoConfig.channelId());
  const channels = [...new Set([preferredChannelId, fallback])];
  for (const channelId of channels) {
    try {
      const defs = await listChannelTemplates(channelId);
      const approved = defs.filter((d) => /approved/i.test(d.status ?? ""));
      const def = names
        .map((n) => approved.find((d) => d.name === n))
        .find(Boolean);
      if (def) return describe(def, channelId);
    } catch {
      // channel listing failed — try the next one
    }
  }
  return null;
}

/** Meta-format components: PDF as the document header + body variables. */
export function quotationTemplateComponents(
  tpl: QuotationTemplate,
  args: {
    pdfUrl: string;
    fileName: string;
    customerName: string;
    reference: string;
    validUntil: string;
  },
): unknown[] {
  const comps: unknown[] = [];
  if (tpl.hasDocumentHeader) {
    comps.push({
      type: "header",
      parameters: [
        {
          type: "document",
          document: { link: args.pdfUrl, filename: args.fileName },
        },
      ],
    });
  }
  // Body order matches the template text: {{1}} name, {{2}} reference,
  // {{3}} valid-until. WhatsApp rejects empty parameters, hence the fallbacks.
  const values = [
    args.customerName || "Customer",
    args.reference,
    args.validUntil || "the date stated in the document",
  ].slice(0, tpl.bodyVariableCount);
  if (values.length > 0) {
    comps.push({
      type: "body",
      parameters: values.map((text) => ({ type: "text", text })),
    });
  }
  return comps;
}

/**
 * respond.io accepts a message first; WhatsApp may reject it seconds later.
 * Poll briefly so "sent" means WhatsApp took it. Returns the failure reason,
 * or null when accepted (or when status stays unknown).
 */
export async function awaitProviderAcceptance(
  contactId: string | number,
  messageId: number,
): Promise<string | null> {
  for (const waitMs of [3000, 4000, 5000]) {
    await new Promise((r) => setTimeout(r, waitMs));
    try {
      const st = await getMessageStatus(contactId, messageId);
      const failed = (st.status ?? []).find((s) => s.value === "failed");
      if (failed) return failed.message ?? "provider failure";
      const accepted =
        Boolean(st.channelMessageId) ||
        (st.status ?? []).some((s) =>
          ["sent", "delivered", "read"].includes(s.value),
        );
      if (accepted) return null;
    } catch {
      // status read hiccup — keep polling, never fail the send on a read error
    }
  }
  return null;
}

export function formatValidUntil(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Dar_es_Salaam",
  });
}

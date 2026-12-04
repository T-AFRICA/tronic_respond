/**
 * WhatsApp delivery helpers for quotation PDFs.
 *
 * Inside the customer's 24h window a quotation goes out as a plain document
 * message. Outside it, WhatsApp only allows approved templates, so the PDF is
 * sent as the DOCUMENT header of the quotation template
 * (respondIoConfig.quotationTemplateName, default "tronic_quotation").
 */

import {
  getMessageStatus,
  listChannelTemplates,
  type ChannelTemplate,
} from "@/integrations/respondio/client";
import { respondIoConfig } from "@/lib/config";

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

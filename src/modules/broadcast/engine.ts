import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isLiveBroadcastingEnabled, respondIoConfig } from "@/lib/config";
import {
  getContactByPhone,
  createOrUpdateContact,
  sendTemplateMessage,
  getMessageStatus,
  addContactTags,
  listChannelTemplates,
  RespondIoError,
} from "@/integrations/respondio/client";
import { signCatalogToken } from "@/lib/catalog/links";
import { getCampaignSendQueue } from "@/lib/queue";

/**
 * Tag the contact with the campaign name after a successful send, so
 * Respond.io Workflows can auto-assign repliers (condition: contact tag).
 * Tagging must never fail the send itself.
 */
async function tagContactSafely(
  contactRef: string | number,
  campaignName: string,
): Promise<void> {
  try {
    await addContactTags(contactRef, [campaignName]);
  } catch {
    // non-fatal — assignment workflows just won't match this contact
  }
}

/**
 * Campaign execution engine — consumed by the BullMQ `campaign-send` worker.
 *
 * SAFETY MODEL (fail closed):
 *  - dry_run  → never calls the provider. Counts/validates eligible recipients.
 *  - test     → sends ONLY to numbers on the system_settings test allowlist.
 *  - live     → requires ALL of: env ENABLE_LIVE_BROADCASTING=true,
 *               system_settings.live_broadcasting_approved=true, an approved
 *               template, and an approved campaign. One live job per campaign,
 *               ever (DB unique index).
 *
 * IDEMPOTENCY / DUPLICATE PREVENTION:
 *  - campaign_recipients are unique per (campaign, customer).
 *  - a recipient is "claimed" by moving status queued→unknown before the API
 *    call; the outcome then settles it to sent/failed. A crash leaves it at
 *    'unknown' — resumed jobs NEVER resend 'unknown' recipients.
 *  - customers who already received the campaign's template in ANY earlier
 *    campaign are skipped (suppressed), unless the job carries the explicit
 *    operator override params.allow_resend = true.
 *  - pause/cancel are honored between batches.
 */

type Job = {
  id: string;
  campaign_id: string;
  kind: "dry_run" | "test" | "live";
  status: string;
  batch_size: number;
  batch_delay_ms: number;
  params: {
    test_numbers?: string[];
    allow_resend?: boolean;
    /** Live only: max unique customers messaged per rolling 24h (all broadcasts). */
    daily_limit?: number;
    /** Set while auto-paused by the daily limit. */
    auto_resume_at?: string;
  } | null;
  processed?: number;
  sent?: number;
  failed?: number;
  skipped?: number;
};

const DAY_MS = 24 * 3600 * 1000;

/**
 * WhatsApp's messaging limit counts unique customers reached in a rolling
 * 24 hours across the whole number. Count broadcast sends in that window
 * (every campaign) and return how many more may go out now, plus when the
 * oldest send in the window ages out.
 */
async function dailyCapacity(
  admin: SupabaseClient,
  limit: number,
): Promise<{ remaining: number; resumeAt: Date }> {
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const { count } = await admin
    .from("campaign_recipients")
    .select("id", { count: "exact", head: true })
    .gte("sent_at", since);
  const { data: oldest } = await admin
    .from("campaign_recipients")
    .select("sent_at")
    .gte("sent_at", since)
    .order("sent_at", { ascending: true })
    .limit(1);
  const first = oldest?.[0]?.sent_at ? new Date(oldest[0].sent_at).getTime() : Date.now();
  return {
    remaining: Math.max(0, limit - (count ?? 0)),
    // +5 min margin so the window has really rolled over.
    resumeAt: new Date(first + DAY_MS + 5 * 60 * 1000),
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Respond.io accepts a message immediately, but WhatsApp/Meta may reject it
 * moments later (e.g. template parameter errors). Poll the message status a
 * few times so "sent" in our logs means WhatsApp actually accepted it.
 */
async function confirmDelivery(
  contactId: string | number,
  messageId: string | number,
): Promise<{ ok: boolean; reason?: string }> {
  for (const waitMs of [3000, 4000, 5000]) {
    await sleep(waitMs);
    try {
      const st = await getMessageStatus(contactId, messageId);
      const failedEntry = (st.status ?? []).find((s) => s.value === "failed");
      if (failedEntry) {
        return { ok: false, reason: failedEntry.message ?? "provider failure" };
      }
      const accepted =
        Boolean(st.channelMessageId) ||
        (st.status ?? []).some((s) =>
          ["sent", "delivered", "read"].includes(s.value),
        );
      if (accepted) return { ok: true };
    } catch {
      // Status endpoint hiccup — keep polling; never fail a send on a read error.
    }
  }
  // No definitive failure seen — treat as accepted (status may lag).
  return { ok: true };
}

/**
 * Standard marketing templates (e.g. tronic_special_offers) have an IMAGE
 * header — Meta requires the header parameter on every send (#132012
 * otherwise). Catalog-format templates (message_templates.category =
 * 'catalog', e.g. tronic_special_offers_v2) cannot carry a media header at
 * all, so no components are sent for them.
 */
function templateComponents(
  isCatalog: boolean,
  urlButtonIndex: number | null = null,
  urlParam: string | null = null,
): unknown[] | undefined {
  const comps: unknown[] = [];
  if (!isCatalog) {
    comps.push({
      type: "header",
      parameters: [
        { type: "image", image: { link: respondIoConfig.templateHeaderImageUrl() } },
      ],
    });
  }
  // Templates with a dynamic URL button (…?t={{1}}) REQUIRE the parameter on
  // every send — it carries the customer's signed catalog token so the public
  // quotation form can pre-fill their name/number. "x" is a harmless filler
  // when no token can be made (verifyCatalogToken ignores invalid tokens).
  if (urlButtonIndex !== null) {
    comps.push({
      type: "button",
      sub_type: "url",
      index: urlButtonIndex,
      parameters: [{ type: "text", text: urlParam || "x" }],
    });
  }
  return comps.length > 0 ? comps : undefined;
}

/**
 * Detect whether the template's URL button ends in a {{1}} variable, and at
 * which button position. Returns null for fully static buttons (older
 * templates keep working unchanged).
 */
async function detectDynamicUrlButton(
  templateName: string,
): Promise<number | null> {
  try {
    const defs = await listChannelTemplates();
    const def = defs.find((d) => d.name === templateName);
    const buttons =
      def?.components?.find((c) => /button/i.test(c.type))?.buttons ?? [];
    const idx = buttons.findIndex(
      (b) => typeof b.url === "string" && b.url.includes("{{1}}"),
    );
    return idx >= 0 ? idx : null;
  } catch {
    return null; // listing hiccup — send without button params (static behavior)
  }
}

/**
 * Does the approved template (as synced on the channel) have an IMAGE header?
 * The live definition beats the locally recorded category, which can go
 * stale when templates are recreated. null = listing unavailable.
 */
async function templateHasImageHeader(templateName: string): Promise<boolean | null> {
  try {
    const defs = await listChannelTemplates();
    const def = defs.find((d) => d.name === templateName);
    if (!def) return null;
    const header = def.components?.find((c) => /header/i.test(c.type));
    return /image/i.test(header?.format ?? "");
  } catch {
    return null;
  }
}

async function failJob(admin: SupabaseClient, jobId: string, error: string) {
  await admin
    .from("campaign_jobs")
    .update({ status: "failed", error, finished_at: new Date().toISOString() })
    .eq("id", jobId);
}

async function getAllowlist(admin: SupabaseClient): Promise<string[]> {
  const { data } = await admin
    .from("system_settings")
    .select("value")
    .eq("key", "test_whatsapp_allowlist")
    .single();
  return Array.isArray(data?.value)
    ? (data.value as unknown[]).map(String).filter(Boolean)
    : [];
}

export async function runCampaignSendJob(campaignJobId: string): Promise<void> {
  const admin = createSupabaseAdminClient();

  const { data: job } = (await admin
    .from("campaign_jobs")
    .select("*")
    .eq("id", campaignJobId)
    .single()) as { data: Job | null };
  if (!job) throw new Error(`campaign_job ${campaignJobId} not found`);
  if (!["queued", "running"].includes(job.status)) return; // paused/cancelled

  const { data: campaign } = await admin
    .from("campaigns")
    .select("*")
    .eq("id", job.campaign_id)
    .single();
  if (!campaign) {
    await failJob(admin, job.id, "Campaign not found");
    return;
  }

  // ---------- Gates ----------
  let isCatalogTemplate = false;
  let urlButtonIndex: number | null = null;
  if (job.kind !== "dry_run") {
    if (!campaign.template_name) {
      await failJob(
        admin,
        job.id,
        "Campaign has no WhatsApp template — marketing messages outside the 24h window require an approved template.",
      );
      return;
    }
    const { data: templates } = await admin
      .from("message_templates")
      .select("status, category")
      .eq("name", campaign.template_name)
      .limit(1);
    isCatalogTemplate = templates?.[0]?.category === "catalog";
    // Prefer the live template definition: send the image header only when
    // the approved template actually has one.
    const hasImageHeader = await templateHasImageHeader(campaign.template_name);
    if (hasImageHeader !== null) isCatalogTemplate = !hasImageHeader;
    if (!templates?.length || templates[0].status !== "approved") {
      await failJob(
        admin,
        job.id,
        `Template "${campaign.template_name}" is not verified as approved. Verify its Meta approval and mark it approved under the campaign's Execution panel first.`,
      );
      return;
    }
    urlButtonIndex = await detectDynamicUrlButton(campaign.template_name);
  }

  const allowlist = await getAllowlist(admin);

  if (job.kind === "test" && allowlist.length === 0) {
    await failJob(
      admin,
      job.id,
      "The internal test allowlist is empty — add internal WhatsApp numbers before test sends.",
    );
    return;
  }

  if (job.kind === "live") {
    if (!isLiveBroadcastingEnabled()) {
      await failJob(
        admin,
        job.id,
        "ENABLE_LIVE_BROADCASTING is not 'true' on the server — live sends are disabled (fail closed).",
      );
      return;
    }
    const { data: approvedSetting } = await admin
      .from("system_settings")
      .select("value")
      .eq("key", "live_broadcasting_approved")
      .single();
    if (approvedSetting?.value !== true) {
      await failJob(
        admin,
        job.id,
        "live_broadcasting_approved is off in system settings — a Super Admin must switch it on (fail closed).",
      );
      return;
    }
    if (!["approved", "scheduled", "running"].includes(campaign.status)) {
      await failJob(admin, job.id, `Campaign status is '${campaign.status}' — live sends need an approved campaign.`);
      return;
    }
    if (campaign.scheduled_at && new Date(campaign.scheduled_at) > new Date()) {
      await failJob(
        admin,
        job.id,
        `Campaign is scheduled for ${campaign.scheduled_at} — start it at/after the scheduled time.`,
      );
      return;
    }
  }

  await admin
    .from("campaign_jobs")
    .update({
      status: "running",
      started_at: new Date().toISOString(),
      error: null,
      // Running again (auto or manual resume) — an older auto-resume timer
      // must not later override a hand pause.
      ...(job.params?.auto_resume_at
        ? { params: { ...job.params, auto_resume_at: undefined } }
        : {}),
    })
    .eq("id", job.id);

  // ---------- TEST: allowlisted internal numbers only ----------
  if (job.kind === "test") {
    const requested = (job.params?.test_numbers ?? []).map(String);
    // Defense in depth: the worker intersects with the allowlist again.
    const numbers = (requested.length > 0 ? requested : allowlist).filter((n) =>
      allowlist.includes(n),
    );
    let sent = 0;
    let failed = 0;
    await admin
      .from("campaign_jobs")
      .update({ total_recipients: numbers.length })
      .eq("id", job.id);

    for (const phone of numbers) {
      try {
        // Allowlisted staff numbers may never have messaged the business —
        // create the contact on first test send instead of failing on 404.
        let contact;
        try {
          contact = await getContactByPhone(phone);
        } catch (e) {
          if (e instanceof RespondIoError && e.status === 404) {
            contact = await createOrUpdateContact(phone);
          } else {
            throw e;
          }
        }
        if (!contact?.id) {
          throw new Error(
            `contact resolution for ${phone} returned no id (${JSON.stringify(contact).slice(0, 200)})`,
          );
        }
        // Test numbers may map to a known customer — personalize if so.
        let testToken: string | null = null;
        if (urlButtonIndex !== null) {
          const { data: cust } = await admin
            .from("customers")
            .select("id")
            .eq("whatsapp_phone", phone)
            .maybeSingle();
          testToken = cust ? signCatalogToken(cust.id) : null;
        }
        const res = await sendTemplateMessage(
          contact.id,
          campaign.template_name,
          "en",
          templateComponents(isCatalogTemplate, urlButtonIndex, testToken),
        );

        // Confirm WhatsApp actually accepted it before reporting success.
        const delivery = res?.messageId
          ? await confirmDelivery(contact.id, res.messageId)
          : { ok: true as const };
        if (!delivery.ok) {
          throw new Error(`WhatsApp rejected the message: ${delivery.reason}`);
        }

        sent++;
        await admin.from("message_logs").insert({
          respondio_contact_id: String(contact.id),
          respondio_message_id: res?.messageId ? String(res.messageId) : null,
          direction: "outbound",
          kind: "template",
          status: "sent",
          body_preview: `[TEST] template:${campaign.template_name}`,
          campaign_id: campaign.id,
        });
        await tagContactSafely(contact.id, campaign.name);
      } catch (e) {
        failed++;
        await admin.from("message_logs").insert({
          direction: "outbound",
          kind: "template",
          status: "failed",
          body_preview: `[TEST→${phone}] ${e instanceof Error ? e.message : "send failed"}`,
          campaign_id: campaign.id,
          payload:
            e instanceof RespondIoError ? { status: e.status, body: e.body } : null,
        });
      }
      await admin
        .from("campaign_jobs")
        .update({ processed: sent + failed, sent, failed })
        .eq("id", job.id);
      await sleep(Math.max(job.batch_delay_ms, 500));
    }

    await admin
      .from("campaign_jobs")
      .update({ status: "completed", finished_at: new Date().toISOString() })
      .eq("id", job.id);
    return;
  }

  // ---------- DRY RUN / LIVE: campaign recipients ----------

  // A customer who already received a broadcast — from ANY campaign, with any
  // template — is skipped, unless the operator explicitly ticked "allow
  // resend" on this job. Matching is by customer AND by WhatsApp number, so a
  // duplicate customer record for the same number is skipped too.
  const allowResend = job.params?.allow_resend === true;
  const alreadySent = new Set<string>();
  const alreadySentPhones = new Set<string>();
  const phoneKey = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "");
  if (!allowResend) {
    // Recipients of other campaigns that were sent (or claimed mid-send).
    for (let fromIdx = 0; ; fromIdx += 1000) {
      const { data: recs } = await admin
        .from("campaign_recipients")
        .select("customer_id")
        .neq("campaign_id", campaign.id)
        .in("status", ["sent", "delivered", "read", "unknown"])
        .order("id")
        .range(fromIdx, fromIdx + 999);
      for (const r of recs ?? []) alreadySent.add(String(r.customer_id));
      if (!recs || recs.length < 1000) break;
    }
    // Earlier broadcast sends recorded only in the message log.
    for (let fromIdx = 0; ; fromIdx += 1000) {
      const { data: logs } = await admin
        .from("message_logs")
        .select("customer_id")
        .eq("direction", "outbound")
        .eq("kind", "template")
        .eq("status", "sent")
        .like("body_preview", "template:%")
        .not("customer_id", "is", null)
        .order("id")
        .range(fromIdx, fromIdx + 999);
      for (const l of logs ?? []) alreadySent.add(String(l.customer_id));
      if (!logs || logs.length < 1000) break;
    }
    const ids = [...alreadySent];
    for (let i = 0; i < ids.length; i += 300) {
      const { data: rows } = await admin
        .from("customers")
        .select("whatsapp_phone")
        .in("id", ids.slice(i, i + 300));
      for (const r of rows ?? []) {
        const k = phoneKey(r.whatsapp_phone);
        if (k) alreadySentPhones.add(k);
      }
    }
  }

  const { count: total } = await admin
    .from("campaign_recipients")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", campaign.id)
    .eq("suppressed", false)
    .eq("status", "queued");
  await admin
    .from("campaign_jobs")
    .update({
      total_recipients:
        (total ?? 0) + (job.kind === "live" ? Number(job.processed ?? 0) : 0),
    })
    .eq("id", job.id);

  // A resumed live job (manual or daily-limit auto-resume) continues its
  // running totals instead of restarting them from zero.
  const resumed = job.kind === "live" ? job : null;
  let processed = Number(resumed?.processed ?? 0);
  let sent = Number(resumed?.sent ?? 0);
  let failed = Number(resumed?.failed ?? 0);
  let skipped = Number(resumed?.skipped ?? 0);
  let lastId: string | null = null; // keyset cursor for dry_run (statuses unchanged)

  for (;;) {
    // Honor pause/cancel between batches
    const { data: fresh } = await admin
      .from("campaign_jobs")
      .select("status")
      .eq("id", job.id)
      .single();
    if (!fresh || ["paused", "cancelled"].includes(fresh.status)) return;

    // Daily messaging limit (live): stop at the cap and resume automatically
    // once the rolling 24h window frees up.
    let batchLimit = job.batch_size;
    const dailyLimit = Number(job.params?.daily_limit ?? 0);
    if (job.kind === "live" && dailyLimit > 0) {
      const { remaining, resumeAt } = await dailyCapacity(admin, dailyLimit);
      if (remaining <= 0) {
        await admin
          .from("campaign_jobs")
          .update({
            status: "paused",
            processed,
            sent,
            failed,
            skipped,
            params: { ...(job.params ?? {}), auto_resume_at: resumeAt.toISOString() },
          })
          .eq("id", job.id);
        await getCampaignSendQueue().add(
          "auto-resume",
          { campaignJobId: job.id },
          { delay: Math.max(60_000, resumeAt.getTime() - Date.now()) },
        );
        return;
      }
      batchLimit = Math.min(batchLimit, remaining);
    }

    let batchQuery = admin
      .from("campaign_recipients")
      .select("id, customer_id, status")
      .eq("campaign_id", campaign.id)
      .eq("suppressed", false)
      .eq("status", "queued")
      .order("id")
      .limit(batchLimit);
    if (job.kind === "dry_run" && lastId) batchQuery = batchQuery.gt("id", lastId);
    const { data: batch } = await batchQuery;
    if (!batch || batch.length === 0) break;
    lastId = batch[batch.length - 1].id;

    const { data: customers } = await admin
      .from("customers")
      .select("id, whatsapp_phone, respondio_contact_id, is_blocked")
      .in("id", batch.map((b) => b.customer_id));
    const customerOf = new Map((customers ?? []).map((c) => [c.id, c]));

    for (const recipient of batch) {
      processed++;
      const customer = customerOf.get(recipient.customer_id);
      const contactRef = customer?.respondio_contact_id
        ? customer.respondio_contact_id
        : customer?.whatsapp_phone
          ? `phone:${customer.whatsapp_phone}`
          : null;

      if (!customer || customer.is_blocked || !contactRef) {
        skipped++;
        if (job.kind === "live") {
          await admin
            .from("campaign_recipients")
            .update({
              status: "failed",
              error: !customer
                ? "customer missing"
                : customer.is_blocked
                  ? "blocked"
                  : "no phone / contact id",
            })
            .eq("id", recipient.id)
            .eq("status", "queued");
        }
        continue;
      }

      // Already received a broadcast (this number, any campaign) — never
      // resend without an explicit operator override (allow_resend).
      const phone = phoneKey(customer.whatsapp_phone);
      if (
        alreadySent.has(recipient.customer_id) ||
        (phone && alreadySentPhones.has(phone))
      ) {
        skipped++;
        if (job.kind === "live") {
          await admin
            .from("campaign_recipients")
            .update({
              suppressed: true,
              suppressed_reason: "already_received_broadcast",
            })
            .eq("id", recipient.id)
            .eq("status", "queued");
        }
        continue;
      }
      // The same number appearing twice in this run is only sent once.
      if (phone && !allowResend) alreadySentPhones.add(phone);

      if (job.kind === "dry_run") {
        sent++; // would-send counter — nothing is transmitted
        continue;
      }

      // LIVE — claim the recipient (queued → unknown) so a crash never double-sends
      const { data: claimed } = await admin
        .from("campaign_recipients")
        .update({
          status: "unknown",
          attempts: 1,
          last_attempt_at: new Date().toISOString(),
        })
        .eq("id", recipient.id)
        .eq("status", "queued")
        .select("id");
      if (!claimed || claimed.length === 0) continue; // already handled elsewhere

      try {
        // Per-customer signed catalog token for dynamic URL buttons: the link
        // the customer opens pre-fills the quotation form with their details.
        const liveToken =
          urlButtonIndex !== null ? signCatalogToken(customer.id) : null;
        let res;
        try {
          res = await sendTemplateMessage(
            contactRef,
            campaign.template_name,
            "en",
            templateComponents(isCatalogTemplate, urlButtonIndex, liveToken),
          );
        } catch (e) {
          // Imported customers may not exist in Respond.io yet — create the
          // contact once and retry, persisting the new contact id.
          if (
            e instanceof RespondIoError &&
            e.status === 404 &&
            customer.whatsapp_phone &&
            !customer.respondio_contact_id
          ) {
            const createdContact = await createOrUpdateContact(
              customer.whatsapp_phone,
            );
            if (!createdContact?.id) throw e;
            await admin
              .from("customers")
              .update({ respondio_contact_id: String(createdContact.id) })
              .eq("id", customer.id);
            customer.respondio_contact_id = String(createdContact.id);
            res = await sendTemplateMessage(
              String(createdContact.id),
              campaign.template_name,
              "en",
              templateComponents(isCatalogTemplate, urlButtonIndex, liveToken),
            );
          } else {
            throw e;
          }
        }
        sent++;
        await admin
          .from("campaign_recipients")
          .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            respondio_message_id: res?.messageId ? String(res.messageId) : null,
            error: null,
          })
          .eq("id", recipient.id);
        await admin.from("message_logs").insert({
          customer_id: customer.id,
          respondio_contact_id: String(customer.respondio_contact_id ?? ""),
          respondio_message_id: res?.messageId ? String(res.messageId) : null,
          direction: "outbound",
          kind: "template",
          status: "sent",
          body_preview: `template:${campaign.template_name}`,
          campaign_id: campaign.id,
        });
        await tagContactSafely(
          customer.respondio_contact_id ?? `phone:${customer.whatsapp_phone}`,
          campaign.name,
        );
      } catch (e) {
        failed++;
        await admin
          .from("campaign_recipients")
          .update({
            status: "failed",
            error: e instanceof Error ? e.message.slice(0, 500) : "send failed",
          })
          .eq("id", recipient.id);
      }
    }

    await admin
      .from("campaign_jobs")
      .update({ processed, sent, failed, skipped })
      .eq("id", job.id);

    if (job.batch_delay_ms > 0) await sleep(job.batch_delay_ms);
  }

  await admin
    .from("campaign_jobs")
    .update({
      status: "completed",
      processed,
      sent,
      failed,
      skipped,
      finished_at: new Date().toISOString(),
    })
    .eq("id", job.id);

  if (job.kind === "live") {
    await admin
      .from("campaigns")
      .update({ status: "completed", finished_at: new Date().toISOString() })
      .eq("id", campaign.id)
      .in("status", ["running", "approved", "scheduled"]);
  }
}

/**
 * Called by the worker when a daily-limit "auto-resume" timer fires.
 * Flips the job back to queued only if it is still paused by the limit
 * (has auto_resume_at); returns whether it should run now.
 */
export async function resumeAutoPausedJob(campaignJobId: string): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  const { data: job } = await admin
    .from("campaign_jobs")
    .select("status, params")
    .eq("id", campaignJobId)
    .single();
  if (!job) return false;
  if (job.status === "queued" || job.status === "running") return false; // already resumed by hand
  if (job.status !== "paused" || !job.params?.auto_resume_at) return false; // paused by hand / cancelled
  const { auto_resume_at: _done, ...rest } = job.params as Record<string, unknown>;
  const { data: updated } = await admin
    .from("campaign_jobs")
    .update({ status: "queued", params: rest })
    .eq("id", campaignJobId)
    .eq("status", "paused")
    .select("id");
  return Boolean(updated?.length);
}

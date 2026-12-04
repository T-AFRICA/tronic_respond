import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  refreshDeliveryStatus,
  createResendCampaign,
} from "@/app/dashboard/broadcasting/delivery-actions";

const LIST_CAP = 100;

type RecipientRow = {
  id: string;
  status: string;
  error: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  suppressed_reason?: string | null;
  customers:
    | { full_name: string | null; whatsapp_phone: string | null }
    | { full_name: string | null; whatsapp_phone: string | null }[]
    | null;
};

function customerOf(r: RecipientRow) {
  return Array.isArray(r.customers) ? r.customers[0] : r.customers;
}

const REASONS: Record<string, string> = {
  already_received_broadcast: "Already received a broadcast",
  already_received_template: "Already received this offer",
  opted_out_or_blocked: "Opted out / blocked",
};

function RecipientTable({
  rows,
  showError,
  showReason,
}: {
  rows: RecipientRow[];
  showError?: boolean;
  showReason?: boolean;
}) {
  if (rows.length === 0) {
    return <p className="text-xs text-charcoal-light px-3 py-2">None.</p>;
  }
  return (
    <div className="max-h-72 overflow-y-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th>Customer</th>
            <th>WhatsApp</th>
            {showError || showReason ? <th>Reason</th> : <th>When</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = customerOf(r);
            return (
              <tr key={r.id}>
                <td>{c?.full_name || "—"}</td>
                <td className="font-mono text-xs">{c?.whatsapp_phone || "—"}</td>
                {showReason ? (
                  <td className="text-xs text-charcoal-light">
                    {REASONS[r.suppressed_reason ?? ""] ?? (r.suppressed_reason || "—")}
                  </td>
                ) : showError ? (
                  <td className="text-xs text-tronic-red max-w-60">{r.error || "—"}</td>
                ) : (
                  <td className="text-xs text-charcoal-light">
                    {r.read_at
                      ? `read ${new Date(r.read_at).toLocaleString()}`
                      : r.delivered_at
                        ? `delivered ${new Date(r.delivered_at).toLocaleString()}`
                        : r.sent_at
                          ? `sent ${new Date(r.sent_at).toLocaleString()}`
                          : "—"}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Post-send delivery report: splits the campaign's recipients into
 * delivered / pending / not-delivered buckets so undelivered customers can
 * be re-targeted with a one-click follow-up ("resend") campaign.
 */
export async function DeliveryReport({
  campaignId,
  canWrite,
  canApprove,
  refreshed,
  changed,
  resendError,
}: {
  campaignId: string;
  canWrite: boolean;
  canApprove: boolean;
  refreshed?: string;
  changed?: string;
  resendError?: string;
}) {
  const admin = createSupabaseAdminClient();

  const select =
    "id, status, error, sent_at, delivered_at, read_at, customers(full_name, whatsapp_phone)";

  const [deliveredRes, pendingRes, failedRes, queuedRes, suppressedRes] =
    await Promise.all([
      admin
        .from("campaign_recipients")
        .select(select, { count: "exact" })
        .eq("campaign_id", campaignId)
        .in("status", ["delivered", "read"])
        .order("delivered_at", { ascending: false })
        .limit(LIST_CAP),
      admin
        .from("campaign_recipients")
        .select(select, { count: "exact" })
        .eq("campaign_id", campaignId)
        .eq("status", "sent")
        .order("sent_at", { ascending: false })
        .limit(LIST_CAP),
      admin
        .from("campaign_recipients")
        .select(select, { count: "exact" })
        .eq("campaign_id", campaignId)
        .eq("status", "failed")
        .eq("suppressed", false)
        .order("id")
        .limit(LIST_CAP),
      admin
        .from("campaign_recipients")
        .select(select, { count: "exact" })
        .eq("campaign_id", campaignId)
        .in("status", ["queued", "unknown"])
        .eq("suppressed", false)
        .order("id")
        .limit(LIST_CAP),
      admin
        .from("campaign_recipients")
        .select(
          "id, status, error, sent_at, delivered_at, read_at, suppressed_reason, customers(full_name, whatsapp_phone)",
          { count: "exact" },
        )
        .eq("campaign_id", campaignId)
        .eq("suppressed", true)
        .order("id")
        .limit(LIST_CAP),
    ]);

  const delivered = (deliveredRes.data ?? []) as RecipientRow[];
  const pending = (pendingRes.data ?? []) as RecipientRow[];
  const failed = (failedRes.data ?? []) as RecipientRow[];
  const deliveredCount = deliveredRes.count ?? 0;
  const pendingCount = pendingRes.count ?? 0;
  const failedCount = failedRes.count ?? 0;
  const remaining = (queuedRes.data ?? []) as RecipientRow[];
  const suppressedRows = (suppressedRes.data ?? []) as RecipientRow[];
  const queuedCount = queuedRes.count ?? 0;
  const suppressedCount = suppressedRes.count ?? 0;

  const anyRecipients =
    deliveredCount + pendingCount + failedCount + queuedCount + suppressedCount > 0;
  if (!anyRecipients) return null;

  const csv = (list: string) =>
    `/dashboard/broadcasting/${campaignId}/export?list=${list}`;
  const download = (list: string, count: number) =>
    count > 0 ? (
      <a
        href={csv(list)}
        className="ml-auto shrink-0 text-[11px] font-semibold underline underline-offset-2 hover:no-underline"
      >
        Download CSV
      </a>
    ) : null;

  const chip = (label: string, value: number, cls: string) => (
    <span className={`text-xs border rounded-full px-2.5 py-0.5 ${cls}`}>
      {label}: <strong>{value.toLocaleString()}</strong>
    </span>
  );

  return (
    <div className="bg-white border border-neutral-border rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-xs uppercase tracking-wide text-charcoal-light font-semibold">
          Delivery report
        </h2>
        <div className="flex gap-2 flex-wrap">
          {chip("Delivered", deliveredCount, "bg-green-50 text-green-700 border-green-200")}
          {chip("Sent — awaiting delivery", pendingCount, "bg-blue-50 text-blue-700 border-blue-200")}
          {chip("Not delivered", failedCount, "bg-tronic-red-soft text-tronic-red border-tronic-red/30")}
          {chip("Remaining (not sent yet)", queuedCount, "bg-amber-50 text-amber-800 border-amber-200")}
          {suppressedCount > 0 &&
            chip("Skipped — already received / blocked", suppressedCount, "bg-neutral-bg text-charcoal-light border-neutral-border")}
        </div>
      </div>

      {refreshed && (
        <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">
          Checked {refreshed} message(s) with WhatsApp — {changed ?? 0} status
          update(s). Click again to continue if more are pending.
        </p>
      )}
      {resendError === "empty" && (
        <p className="text-sm text-tronic-red bg-tronic-red-soft border border-tronic-red/20 rounded px-3 py-2">
          No undelivered recipients to resend to.
        </p>
      )}
      {resendError === "create" && (
        <p className="text-sm text-tronic-red bg-tronic-red-soft border border-tronic-red/20 rounded px-3 py-2">
          Could not create the resend campaign.
        </p>
      )}

      <div className="flex gap-2 flex-wrap items-end">
        {canWrite && (
          <form action={refreshDeliveryStatus.bind(null, campaignId)}>
            <button className="text-sm border border-neutral-border bg-white rounded px-3 py-1.5 hover:border-charcoal-light">
              Refresh delivery status
            </button>
          </form>
        )}
        {canApprove && failedCount + pendingCount > 0 && (
          <form
            action={createResendCampaign.bind(null, campaignId)}
            className="flex gap-3 items-center border border-neutral-border rounded px-3 py-2"
          >
            <label className="flex items-center gap-2 text-xs text-charcoal-light">
              <input type="checkbox" name="include_pending" />
              include sent-but-unconfirmed too
            </label>
            <button className="text-sm bg-charcoal hover:bg-black text-white font-semibold rounded px-3 py-1.5">
              Create resend campaign ({failedCount.toLocaleString()} not delivered)
            </button>
          </form>
        )}
      </div>
      <p className="text-[11px] text-charcoal-light">
        “Refresh” polls WhatsApp for up to 150 messages per click. The resend
        campaign contains only this campaign&apos;s undelivered customers and is
        created pre-approved — run its live send from its own page. If you
        include sent-but-unconfirmed customers, tick “Allow resend” on that
        live send (they already have a sent record).
      </p>

      <p className="text-[11px] text-charcoal-light">
        Customers who already received a broadcast (from any campaign, matched
        by customer and WhatsApp number) are skipped automatically and never
        sent the offer twice — unless “Allow resend” is ticked on a live send.
      </p>

      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="border border-green-200 rounded overflow-hidden">
          <p className="flex items-center gap-2 text-xs font-semibold text-green-700 bg-green-50 px-3 py-2">
            ✓ Delivered / read ({deliveredCount.toLocaleString()}
            {deliveredCount > LIST_CAP ? `, first ${LIST_CAP} shown` : ""})
            {download("delivered", deliveredCount)}
          </p>
          <RecipientTable rows={delivered} />
        </div>
        <div className="border border-blue-200 rounded overflow-hidden">
          <p className="flex items-center gap-2 text-xs font-semibold text-blue-700 bg-blue-50 px-3 py-2">
            ⏳ Sent — awaiting delivery ({pendingCount.toLocaleString()}
            {pendingCount > LIST_CAP ? `, first ${LIST_CAP} shown` : ""})
            {download("pending", pendingCount)}
          </p>
          <RecipientTable rows={pending} />
        </div>
        <div className="border border-tronic-red/30 rounded overflow-hidden">
          <p className="flex items-center gap-2 text-xs font-semibold text-tronic-red bg-tronic-red-soft px-3 py-2">
            ✗ Not delivered ({failedCount.toLocaleString()}
            {failedCount > LIST_CAP ? `, first ${LIST_CAP} shown` : ""})
            {download("failed", failedCount)}
          </p>
          <RecipientTable rows={failed} showError />
        </div>
        <div className="border border-amber-200 rounded overflow-hidden">
          <p className="flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 px-3 py-2">
            … Remaining — not sent yet ({queuedCount.toLocaleString()}
            {queuedCount > LIST_CAP ? `, first ${LIST_CAP} shown` : ""})
            {download("remaining", queuedCount)}
          </p>
          <RecipientTable rows={remaining} />
        </div>
      </div>

      {suppressedCount > 0 && (
        <details className="border border-neutral-border rounded overflow-hidden">
          <summary className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-charcoal-light bg-neutral-bg px-3 py-2">
            Skipped — already received a broadcast or blocked ({suppressedCount.toLocaleString()}
            {suppressedCount > LIST_CAP ? `, first ${LIST_CAP} shown` : ""})
            {download("skipped", suppressedCount)}
          </summary>
          <RecipientTable rows={suppressedRows} showReason />
        </details>
      )}
    </div>
  );
}

import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile, hasPermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * CSV export of a campaign's recipients.
 *  - no ?list → ELIGIBLE recipients (suppressed never exported), for use in
 *    Respond.io's native Broadcast module.
 *  - ?list=delivered | pending | failed | remaining | skipped → that bucket of
 *    the delivery report, with status / reason / timestamps.
 */
const LISTS: Record<
  string,
  { statuses: string[] | null; suppressed: boolean; label: string }
> = {
  delivered: { statuses: ["delivered", "read"], suppressed: false, label: "delivered" },
  pending: { statuses: ["sent"], suppressed: false, label: "sent-awaiting-delivery" },
  failed: { statuses: ["failed"], suppressed: false, label: "not-delivered" },
  remaining: { statuses: ["queued", "unknown"], suppressed: false, label: "remaining" },
  skipped: { statuses: null, suppressed: true, label: "skipped" },
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const profile = await getCurrentProfile();
  if (!profile || !hasPermission(profile, "campaigns.write")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const { data: campaign } = await supabase
    .from("campaigns")
    .select("name, status")
    .eq("id", id)
    .single();
  if (!campaign) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const list = LISTS[request.nextUrl.searchParams.get("list") ?? ""];
  if (list) return exportList(supabase, id, campaign.name, list);

  if (!["approved", "scheduled", "running", "completed"].includes(campaign.status)) {
    return NextResponse.json(
      { error: "campaign is not approved yet" },
      { status: 409 },
    );
  }

  const rows: string[] = ["phone,name,company"];
  let from = 0;
  const page = 1000;
  for (;;) {
    const { data } = await supabase
      .from("campaign_recipients")
      .select("customers(whatsapp_phone, full_name, company_name)")
      .eq("campaign_id", id)
      .eq("suppressed", false)
      .range(from, from + page - 1);
    if (!data || data.length === 0) break;

    for (const r of data) {
      const c = Array.isArray(r.customers) ? r.customers[0] : r.customers;
      if (!c) continue;
      const esc = (s: string) => `"${(s ?? "").replace(/"/g, '""')}"`;
      rows.push([esc(c.whatsapp_phone), esc(c.full_name), esc(c.company_name)].join(","));
    }
    if (data.length < page) break;
    from += page;
  }

  const safeName = campaign.name.replace(/[^a-z0-9-_]+/gi, "-").slice(0, 60);
  return new NextResponse(rows.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="campaign-${safeName}-recipients.csv"`,
    },
  });
}

async function exportList(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  campaignId: string,
  campaignName: string,
  list: { statuses: string[] | null; suppressed: boolean; label: string },
) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows: string[] = [
    "phone,name,company,status,reason,sent_at,delivered_at,read_at",
  ];
  const page = 1000;
  for (let from = 0; ; from += page) {
    let q = supabase
      .from("campaign_recipients")
      .select(
        "status, error, suppressed_reason, sent_at, delivered_at, read_at, customers(whatsapp_phone, full_name, company_name)",
      )
      .eq("campaign_id", campaignId)
      .eq("suppressed", list.suppressed)
      .order("id")
      .range(from, from + page - 1);
    if (list.statuses) q = q.in("status", list.statuses);
    const { data } = await q;
    if (!data || data.length === 0) break;
    for (const r of data) {
      const c = Array.isArray(r.customers) ? r.customers[0] : r.customers;
      rows.push(
        [
          c?.whatsapp_phone,
          c?.full_name,
          c?.company_name,
          r.status,
          list.suppressed ? r.suppressed_reason : r.error,
          r.sent_at,
          r.delivered_at,
          r.read_at,
        ]
          .map(esc)
          .join(","),
      );
    }
    if (data.length < page) break;
  }

  const safeName = campaignName.replace(/[^a-z0-9-_]+/gi, "-").slice(0, 60);
  return new NextResponse(rows.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="campaign-${safeName}-${list.label}.csv"`,
    },
  });
}

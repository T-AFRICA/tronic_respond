import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { createDirectQuotation } from "./actions";

export const metadata = { title: "New Quotation" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  phone: "Enter a valid WhatsApp number, e.g. 0753 786 125 or +255753786125.",
  name: "This is a new customer — enter their name.",
  customer: "Could not save the customer. Check the number and try again.",
  save: "Could not create the quotation. Try again.",
};

const INPUT =
  "w-full rounded-[7px] border border-neutral-border bg-white px-3 py-2 text-sm";
const LABEL = "block text-[12.5px] text-[var(--ink-muted)] mb-1";

export default async function NewQuotationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requirePermission("quotations.write");
  const { error } = await searchParams;

  return (
    <div className="space-y-4 max-w-2xl">
      <div>
        <h1 className="display text-2xl font-black">New Quotation</h1>
        <p className="text-sm text-charcoal-light mt-1">
          For any customer — walk-in, phone call or WhatsApp. Enter who it&apos;s
          for, then add products by SKU on the next screen.
        </p>
      </div>

      {error && (
        <p className="text-sm text-tronic-red bg-tronic-red-soft border border-tronic-red/20 rounded px-3 py-2">
          {ERRORS[error] ?? error}
        </p>
      )}

      <form
        action={createDirectQuotation}
        className="bg-white border border-neutral-border rounded-lg p-5 space-y-3"
        autoComplete="off"
      >
        <div>
          <label className={LABEL} htmlFor="phone">
            Customer WhatsApp number
          </label>
          <input
            id="phone"
            name="phone"
            required
            inputMode="tel"
            maxLength={20}
            placeholder="0753 786 125"
            className={INPUT}
          />
          <p className="text-[11.5px] text-[var(--ink-faint)] mt-1">
            If this number is already a customer, the quotation is added to
            their record. The PDF is sent to this number on WhatsApp.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className={LABEL} htmlFor="full_name">
              Customer name
            </label>
            <input id="full_name" name="full_name" maxLength={120} className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="company_name">
              Company <span className="text-[var(--ink-faint)]">(optional)</span>
            </label>
            <input id="company_name" name="company_name" maxLength={160} className={INPUT} />
          </div>
        </div>
        <div className="flex items-center gap-3 pt-1">
          <button className="text-sm bg-tronic-red hover:bg-tronic-red-dark text-white font-semibold rounded px-4 py-2">
            Create quotation
          </button>
          <Link
            href="/dashboard/quotations"
            className="text-sm text-charcoal-light hover:text-charcoal"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}

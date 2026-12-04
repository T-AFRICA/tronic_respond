import { requirePermission } from "@/lib/auth/session";
import { NewQuotationForm } from "@/components/quotations/NewQuotationForm";

export const metadata = { title: "New Quotation" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  items: "Add at least one product.",
  phone: "Enter a valid WhatsApp number, e.g. 0753 786 125 or +255753786125.",
  name: "This is a new customer — enter their name.",
  customer: "Could not save the customer. Check the number and try again.",
  save: "Could not create the quotation. Try again.",
};

export default async function NewQuotationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requirePermission("quotations.write");
  const { error } = await searchParams;

  return (
    <div className="space-y-4 max-w-3xl">
      <div>
        <h1 className="display text-2xl font-black">New Quotation</h1>
        <p className="text-sm text-charcoal-light mt-1">
          For any customer — walk-in, phone call or WhatsApp. Pick the products,
          enter who it&apos;s for, then review prices on the next screen.
        </p>
      </div>

      {error && (
        <p className="text-sm text-tronic-red bg-tronic-red-soft border border-tronic-red/20 rounded px-3 py-2">
          {ERRORS[error] ?? error}
        </p>
      )}

      <NewQuotationForm />
    </div>
  );
}

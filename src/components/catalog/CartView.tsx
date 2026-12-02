"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  Minus,
  Plus,
  X,
  User,
  Phone,
  Building2,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Check,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import {
  readCart,
  setQty,
  removeFromCart,
  clearCart,
  onCartChange,
  type CartItem,
} from "@/components/catalog/cart-store";
import { submitCatalogRfq } from "@/app/catalog/actions";
import type { CatalogDict } from "@/lib/catalog/i18n";
import { formatAmount, titleCase } from "@/lib/catalog/format";

/** Business WhatsApp number (digits only) the request is forwarded to. */
const BUSINESS_WA =
  (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "+255726370922").replace(/\D/g, "");

function buildWhatsAppUrl(args: {
  reference: string;
  name: string;
  phone: string;
  company: string;
  address: string;
  notes: string;
  items: CartItem[];
}): string {
  const lines = [
    `Quotation Request ${args.reference}`,
    `Name: ${args.name}`,
    `WhatsApp: ${args.phone}`,
    args.company ? `Company: ${args.company}` : "",
    args.address ? `Address: ${args.address}` : "",
    "",
    "Products:",
    ...args.items.map(
      (i) =>
        `• ${i.qty} x ${i.name} (${i.sku})${
          i.price !== null ? ` — ${i.price.toLocaleString()} ${i.currency}` : ""
        }`,
    ),
    args.notes ? `\nNotes: ${args.notes}` : "",
  ].filter((l) => l !== "");
  return `https://wa.me/${BUSINESS_WA}?text=${encodeURIComponent(lines.join("\n"))}`;
}

const inputBase =
  "w-full rounded-xl border border-store-line bg-white pl-10 pr-3 py-3 text-[15px] text-store-ink placeholder:text-store-muted/70";

const card = "rounded-[18px] bg-white";

const primaryPill =
  "inline-flex items-center justify-center gap-2 rounded-full bg-tronic-red hover:bg-tronic-red-dark text-white font-semibold";

function Field({
  id,
  label,
  optionalLabel,
  icon: Icon,
  multiline = false,
  ...props
}: {
  id: string;
  label: string;
  optionalLabel?: string;
  icon: LucideIcon;
  multiline?: boolean;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength: number;
  inputMode?: "tel" | "text";
  autoComplete?: string;
}) {
  const { value, onChange, ...rest } = props;
  return (
    <div>
      <label
        htmlFor={id}
        className="flex items-baseline justify-between text-[13px] font-semibold text-store-ink mb-1.5"
      >
        {label}
        {optionalLabel && (
          <span className="font-normal text-store-muted">{optionalLabel}</span>
        )}
      </label>
      <div className="relative">
        <Icon
          size={16}
          className={`absolute left-3.5 text-store-muted pointer-events-none ${
            multiline ? "top-3.5" : "top-1/2 -translate-y-1/2"
          }`}
        />
        {multiline ? (
          <textarea
            id={id}
            rows={2}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={`${inputBase} resize-none`}
            {...rest}
          />
        ) : (
          <input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={inputBase}
            {...rest}
          />
        )}
      </div>
    </div>
  );
}

export function CartView({
  dict,
  catalogHref,
  token,
  initial,
}: {
  dict: CatalogDict;
  catalogHref: string;
  token?: string;
  /** Pre-filled details resolved server-side from a personalized link token. */
  initial?: { name: string; phone: string; company: string };
}) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [company, setCompany] = useState(initial?.company ?? "");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<
    | { kind: "sent"; reference: string; waUrl: string }
    | { kind: "error"; text: string }
    | null
  >(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const update = () => setItems(readCart());
    update();
    setHydrated(true);
    return onCartChange(update);
  }, []);

  const submit = () =>
    startTransition(async () => {
      setResult(null);
      const res = await submitCatalogRfq({
        name,
        phone,
        company,
        address,
        notes,
        token,
        website: "",
        items: items.map((i) => ({ sku: i.sku, qty: i.qty })),
      });
      if (res.ok) {
        // Build the WhatsApp hand-off BEFORE clearing the cart.
        const waUrl = buildWhatsAppUrl({
          reference: res.reference,
          name,
          phone,
          company,
          address,
          notes,
          items,
        });
        clearCart();
        setResult({ kind: "sent", reference: res.reference, waUrl });
      } else {
        setResult({
          kind: "error",
          text: res.error === "phone" ? dict.phone_invalid : dict.request_error,
        });
      }
    });

  if (!hydrated) return null;

  if (result?.kind === "sent") {
    return (
      <div className={`${card} max-w-md mx-auto p-8 sm:p-10 text-center`}>
        <span className="store-check mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-full bg-green-600 text-white">
          <Check size={28} strokeWidth={3} />
        </span>
        <p className="text-[15px] text-store-ink leading-relaxed">
          {dict.request_sent}
        </p>
        <div className="mt-6 rounded-2xl bg-store-bg px-4 py-4">
          <p className="text-[12px] text-store-muted">{dict.request_ref}</p>
          <p className="mt-0.5 text-[21px] font-semibold tracking-tight text-store-ink">
            {result.reference}
          </p>
        </div>
        <p className="mt-6 text-[13px] text-store-muted">{dict.whatsapp_hint}</p>
        <a
          href={result.waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1ebe5b] text-[15px] font-semibold text-white"
        >
          <MessageSquare size={17} />
          {dict.send_whatsapp}
        </a>
        <Link
          href={catalogHref}
          className="mt-5 inline-block text-[14px] text-tronic-red hover:underline underline-offset-4"
        >
          {dict.browse_catalog}
        </Link>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className={`${card} max-w-md mx-auto px-8 py-14 text-center`}>
        <span className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-full bg-store-bg text-store-ink">
          <ShoppingBag size={24} strokeWidth={1.7} />
        </span>
        <p className="text-[15px] text-store-muted">{dict.cart_empty}</p>
        <Link href={catalogHref} className={`${primaryPill} mt-6 h-11 px-6 text-[15px]`}>
          {dict.browse_catalog}
        </Link>
      </div>
    );
  }

  const unitCount = items.reduce((acc, i) => acc + i.qty, 0);
  const currencies = new Set(items.map((i) => i.currency));
  const allPriced = items.every((i) => i.price !== null);
  const total =
    allPriced && currencies.size === 1
      ? items.reduce((acc, i) => acc + (i.price ?? 0) * i.qty, 0)
      : null;
  const totalCurrency = items[0]?.currency ?? "";
  const canSubmit = name.trim().length >= 2 && phone.trim().length >= 7;

  return (
    <div className="grid gap-5 lg:gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
      {/* Selected products */}
      <div className="space-y-5">
        <section className={`${card} overflow-hidden`}>
          <ul className="divide-y divide-black/[0.06]">
            {items.map((item) => (
              <li key={item.sku} className="flex gap-4 sm:gap-5 p-4 sm:p-5">
                <div className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-2xl bg-store-bg p-2 flex items-center justify-center overflow-hidden">
                  {item.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.image_url}
                      alt=""
                      className="max-h-full max-w-full object-contain mix-blend-multiply"
                    />
                  ) : (
                    <span className="display text-xl text-store-line">T</span>
                  )}
                </div>

                <div className="min-w-0 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] sm:text-[17px] font-semibold leading-snug line-clamp-2 text-store-ink">
                        {titleCase(item.name)}
                      </p>
                      <p className="mt-0.5 text-[12px] text-store-muted">
                        {item.sku}
                        {item.price !== null && (
                          <>
                            {" · "}
                            {formatAmount(item.price)} {item.currency}{" "}
                            {dict.unit_price}
                          </>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.sku)}
                      aria-label={dict.remove}
                      title={dict.remove}
                      className="shrink-0 -mr-1.5 -mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full text-tronic-red bg-tronic-red-soft hover:bg-tronic-red hover:text-white"
                    >
                      <X size={16} strokeWidth={2.5} />
                    </button>
                  </div>

                  <div className="mt-auto pt-3 flex items-center justify-between gap-3">
                    <div
                      className="inline-flex items-center rounded-full bg-store-bg"
                      role="group"
                      aria-label={dict.quantity}
                    >
                      <button
                        type="button"
                        onClick={() => setQty(item.sku, Math.max(1, item.qty - 1))}
                        disabled={item.qty <= 1}
                        aria-label="−"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-store-ink hover:bg-black/[0.05] disabled:text-store-muted/40 disabled:hover:bg-transparent"
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={item.qty}
                        onChange={(e) =>
                          setQty(item.sku, Math.max(1, Number(e.target.value) || 1))
                        }
                        aria-label={dict.quantity}
                        className="w-9 bg-transparent border-0 text-center text-[14px] font-semibold tabular-nums focus:outline-none focus:!shadow-none"
                      />
                      <button
                        type="button"
                        onClick={() => setQty(item.sku, item.qty + 1)}
                        aria-label="+"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-store-ink hover:bg-black/[0.05]"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    {item.price !== null && (
                      <p className="text-[15px] sm:text-[17px] font-semibold tracking-tight text-store-ink tabular-nums">
                        {formatAmount(item.price * item.qty)}{" "}
                        <span className="text-[12px] font-normal text-store-muted">
                          {item.currency}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {total !== null && (
            <div className="flex items-baseline justify-between gap-3 border-t border-black/[0.06] px-4 sm:px-5 py-4">
              <p className="text-[15px] text-store-ink">
                {dict.estimated_total}{" "}
                <span className="text-[13px] text-store-muted">
                  ({unitCount} {dict.items})
                </span>
              </p>
              <p className="text-[21px] sm:text-[24px] font-semibold tracking-tight text-store-ink tabular-nums">
                {formatAmount(total)}{" "}
                <span className="text-[13px] font-normal text-store-muted">
                  {totalCurrency}
                </span>
              </p>
            </div>
          )}
        </section>

        {/* What happens next — a real sequence, so it is numbered */}
        <section className="px-1">
          <h2 className="text-[15px] font-semibold text-store-ink mb-3">
            {dict.how_it_works}
          </h2>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[dict.step_send, dict.step_confirm, dict.step_quote].map((s, i) => (
              <li key={s} className="flex items-start gap-3">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tronic-red text-[12px] font-semibold text-white">
                  {i + 1}
                </span>
                <span className="text-[13px] leading-snug text-store-muted pt-[3px]">
                  {s}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* Contact details + submit */}
      <section className={`${card} lg:sticky lg:top-24 p-5 sm:p-6 space-y-4`}>
        <h2 className="text-[21px] font-semibold tracking-tight text-store-ink">
          {dict.your_details}
        </h2>

        {result?.kind === "error" && (
          <p className="text-[14px] text-tronic-red bg-tronic-red-soft rounded-xl px-3.5 py-2.5">
            {result.text}
          </p>
        )}

        <Field
          id="cart-name"
          label={dict.label_name}
          icon={User}
          value={name}
          onChange={setName}
          maxLength={120}
          autoComplete="name"
        />
        <Field
          id="cart-phone"
          label={dict.label_phone}
          icon={Phone}
          value={phone}
          onChange={setPhone}
          placeholder={dict.phone_placeholder}
          inputMode="tel"
          maxLength={20}
          autoComplete="tel"
        />
        <Field
          id="cart-company"
          label={dict.label_company}
          optionalLabel={dict.optional}
          icon={Building2}
          value={company}
          onChange={setCompany}
          placeholder={dict.company_placeholder}
          maxLength={160}
          autoComplete="organization"
        />
        <Field
          id="cart-address"
          label={dict.label_address}
          icon={MapPin}
          multiline
          value={address}
          onChange={setAddress}
          placeholder={dict.address_placeholder}
          maxLength={300}
          autoComplete="street-address"
        />
        <Field
          id="cart-notes"
          label={dict.label_notes}
          optionalLabel={dict.optional}
          icon={MessageSquare}
          multiline
          value={notes}
          onChange={setNotes}
          placeholder={dict.notes_placeholder}
          maxLength={1000}
        />

        {/* Honeypot — hidden from humans */}
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          className="hidden"
          aria-hidden="true"
        />

        <div className="pt-1">
          <button
            type="button"
            onClick={submit}
            disabled={pending || !canSubmit}
            className={`${primaryPill} w-full h-12 text-[15px] active:scale-[0.98] disabled:bg-black/[0.08] disabled:text-store-muted disabled:cursor-not-allowed disabled:active:scale-100`}
          >
            {pending ? dict.submitting : dict.submit_request}
          </button>
          {!canSubmit && (
            <p className="mt-2.5 text-center text-[12px] text-store-muted">
              {dict.fill_required}
            </p>
          )}
        </div>

        <p className="flex items-center justify-center gap-1.5 border-t border-black/[0.06] pt-4 text-[12px] text-store-muted">
          <ShieldCheck size={14} className="text-green-600" />
          {dict.price_note}
        </p>
      </section>
    </div>
  );
}

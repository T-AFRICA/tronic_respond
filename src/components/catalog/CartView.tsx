"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  Minus,
  Plus,
  Trash2,
  User,
  Phone,
  Building2,
  MapPin,
  MessageSquare,
  Send,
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
  "w-full rounded-xl border border-neutral-border bg-neutral-bg/50 pl-10 pr-3 py-2.5 text-sm placeholder:text-charcoal-light/50 transition-colors focus:outline-none focus:ring-2 focus:ring-tronic-red/25 focus:border-tronic-red/50 focus:bg-white";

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
        className="flex items-baseline justify-between text-xs font-semibold text-charcoal mb-1.5"
      >
        {label}
        {optionalLabel && (
          <span className="font-normal text-charcoal-light/70">
            {optionalLabel}
          </span>
        )}
      </label>
      <div className="relative">
        <Icon
          size={16}
          className={`absolute left-3.5 text-charcoal-light/50 pointer-events-none ${
            multiline ? "top-3" : "top-1/2 -translate-y-1/2"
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
      <div className="max-w-md mx-auto bg-white border border-neutral-border rounded-2xl p-8 text-center shadow-[0_18px_50px_rgba(0,0,0,0.08)]">
        <span className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-full bg-green-50 ring-8 ring-green-50/50 text-green-600">
          <Check size={28} strokeWidth={3} />
        </span>
        <p className="text-sm text-charcoal leading-relaxed">
          {dict.request_sent}
        </p>
        <div className="mt-5 rounded-xl border border-dashed border-neutral-border bg-neutral-bg/60 px-4 py-3">
          <p className="text-[11px] text-charcoal-light">{dict.request_ref}</p>
          <p className="text-lg font-bold tracking-wide text-charcoal">
            {result.reference}
          </p>
        </div>
        <p className="mt-5 text-xs text-charcoal-light">{dict.whatsapp_hint}</p>
        <a
          href={result.waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] px-4 py-3 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(37,211,102,0.35)] transition-colors"
        >
          <MessageSquare size={16} />
          {dict.send_whatsapp}
        </a>
        <Link
          href={catalogHref}
          className="mt-4 inline-block text-sm text-charcoal-light hover:text-tronic-red transition-colors"
        >
          {dict.browse_catalog}
        </Link>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-md mx-auto bg-white border border-neutral-border rounded-2xl p-10 text-center shadow-sm">
        <span className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-tronic-red-soft text-tronic-red">
          <ShoppingBag size={24} />
        </span>
        <p className="text-sm text-charcoal-light">{dict.cart_empty}</p>
        <Link
          href={catalogHref}
          className="mt-5 inline-flex items-center justify-center rounded-xl bg-tronic-red hover:bg-tronic-red-dark px-5 py-2.5 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(214,0,28,0.3)] transition-colors"
        >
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
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      {/* Selected products */}
      <div className="space-y-5">
        <section className="bg-white border border-neutral-border rounded-2xl shadow-sm overflow-hidden">
          <ul className="divide-y divide-neutral-border/70">
            {items.map((item) => (
              <li key={item.sku} className="flex gap-4 p-4">
                <div className="h-20 w-20 shrink-0 rounded-xl border border-neutral-border/70 bg-gradient-to-b from-neutral-bg/30 to-neutral-bg p-2 flex items-center justify-center overflow-hidden">
                  {item.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.image_url}
                      alt=""
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="display text-xl font-black text-neutral-border">
                      T
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold leading-snug line-clamp-2 text-charcoal">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-charcoal-light">
                        {item.sku}
                        {item.price !== null && (
                          <>
                            {" · "}
                            {item.price.toLocaleString()} {item.currency}{" "}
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
                      className="shrink-0 -mr-1 -mt-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-charcoal-light/60 hover:text-tronic-red hover:bg-tronic-red-soft transition-colors"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <div className="mt-auto pt-3 flex items-center justify-between gap-3">
                    <div
                      className="inline-flex items-center rounded-full border border-neutral-border bg-white"
                      role="group"
                      aria-label={dict.quantity}
                    >
                      <button
                        type="button"
                        onClick={() => setQty(item.sku, Math.max(1, item.qty - 1))}
                        disabled={item.qty <= 1}
                        aria-label="−"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-charcoal hover:bg-neutral-bg disabled:text-charcoal-light/30 disabled:hover:bg-transparent transition-colors"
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
                        className="w-10 bg-transparent text-center text-sm font-semibold tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        onClick={() => setQty(item.sku, item.qty + 1)}
                        aria-label="+"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-charcoal hover:bg-neutral-bg transition-colors"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    {item.price !== null && (
                      <p className="text-base font-extrabold tracking-tight text-tronic-red tabular-nums">
                        {(item.price * item.qty).toLocaleString()}{" "}
                        <span className="text-[11px] font-semibold text-charcoal-light">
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
            <div className="flex items-baseline justify-between gap-3 border-t border-neutral-border bg-neutral-bg/40 px-4 py-3.5">
              <p className="text-sm text-charcoal-light">
                {dict.estimated_total}{" "}
                <span className="text-xs">
                  ({unitCount} {dict.items})
                </span>
              </p>
              <p className="text-xl font-extrabold tracking-tight text-charcoal tabular-nums">
                {total.toLocaleString()}{" "}
                <span className="text-xs font-semibold text-charcoal-light">
                  {totalCurrency}
                </span>
              </p>
            </div>
          )}
        </section>

        {/* What happens next — a real sequence, so it is numbered */}
        <section className="rounded-2xl border border-neutral-border bg-white/60 p-4">
          <h2 className="text-xs font-semibold text-charcoal mb-3">
            {dict.how_it_works}
          </h2>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[dict.step_send, dict.step_confirm, dict.step_quote].map((s, i) => (
              <li key={s} className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tronic-red text-[11px] font-bold text-white">
                  {i + 1}
                </span>
                <span className="text-xs leading-snug text-charcoal-light pt-1">
                  {s}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* Contact details + submit */}
      <section className="lg:sticky lg:top-20 bg-white border border-neutral-border rounded-2xl shadow-[0_18px_50px_rgba(0,0,0,0.07)] relative overflow-hidden">
        <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-tronic-red via-tronic-red to-tronic-red/40" />
        <div className="p-5 space-y-4">
          <h2 className="text-base font-bold text-charcoal">{dict.your_details}</h2>

          {result?.kind === "error" && (
            <p className="text-sm text-tronic-red bg-tronic-red-soft border border-tronic-red/20 rounded-xl px-3 py-2">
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
              className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all bg-tronic-red text-white shadow-[0_6px_20px_rgba(214,0,28,0.35)] hover:bg-tronic-red-dark hover:shadow-[0_8px_26px_rgba(214,0,28,0.45)] hover:-translate-y-px disabled:bg-neutral-border disabled:text-charcoal-light disabled:shadow-none disabled:translate-y-0 disabled:cursor-not-allowed"
            >
              <Send size={15} />
              {pending ? dict.submitting : dict.submit_request}
            </button>
            {!canSubmit && (
              <p className="mt-2 text-center text-[11px] text-charcoal-light">
                {dict.fill_required}
              </p>
            )}
          </div>

          <p className="flex items-center justify-center gap-1.5 border-t border-neutral-border/70 pt-3 text-[11px] text-charcoal-light">
            <ShieldCheck size={13} className="text-green-700" />
            {dict.price_note}
          </p>
        </div>
      </section>
    </div>
  );
}

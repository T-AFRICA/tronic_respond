"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Minus, Plus } from "lucide-react";
import {
  addToCart,
  readCart,
  onCartChange,
} from "@/components/catalog/cart-store";

/** Selection link with live item count (header). */
export function CartBadge({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const update = () =>
      setCount(readCart().reduce((acc, i) => acc + i.qty, 0));
    update();
    return onCartChange(update);
  }, []);

  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2 sm:gap-2.5 h-10 text-[14px] sm:text-[16px] font-semibold text-white"
      title={label}
      aria-label={count > 0 ? `${label} (${count})` : label}
    >
      <svg
        className="h-5 w-5 sm:h-[22px] sm:w-[22px] shrink-0 group-hover:opacity-80"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
      <span className="hidden sm:inline group-hover:opacity-80">{label}</span>
      {count > 0 && (
        <span
          key={count}
          className="store-check min-w-6 h-6 px-1.5 rounded-full bg-white text-tronic-red text-[13px] font-bold leading-none inline-flex items-center justify-center tabular-nums"
        >
          {count}
        </span>
      )}
    </Link>
  );
}

/** Add-to-selection button used on cards and the detail page. */
export function AddToCartButton({
  sku,
  name,
  price,
  currency,
  imageUrl,
  label,
  addedLabel,
  withQty = false,
  qtyLabel,
}: {
  sku: string;
  name: string;
  price: number | null;
  currency: string;
  imageUrl: string | null;
  label: string;
  addedLabel: string;
  withQty?: boolean;
  qtyLabel?: string;
}) {
  const [added, setAdded] = useState(false);
  const [qty, setQty] = useState(1);
  // The saved selection is read after hydration; skip the colour transition
  // for that first sync so "Added" doesn't fade in from red on page load.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const update = () => setAdded(readCart().some((i) => i.sku === sku));
    update();
    // Wait until the synced colour has been painted before re-enabling it.
    const timer = setTimeout(() => setReady(true), 150);
    const off = onCartChange(update);
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [sku]);

  // Cards: compact 8px-radius block button. Detail page: pill next to qty.
  const size = withQty
    ? "h-11 text-[15px] rounded-full"
    : "h-10 text-[13px] sm:text-[14px] rounded-lg";

  return (
    <div className="flex items-center gap-2.5">
      {withQty && (
        <div
          className="inline-flex h-11 items-center rounded-full bg-white ring-1 ring-store-line shrink-0"
          role="group"
          aria-label={qtyLabel}
        >
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            aria-label="−"
            className="inline-flex h-11 w-10 items-center justify-center rounded-full text-store-ink hover:bg-black/[0.04] disabled:text-store-muted/40 disabled:hover:bg-transparent"
          >
            <Minus size={15} />
          </button>
          <input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
            aria-label={qtyLabel}
            className="w-9 bg-transparent text-center text-[15px] font-semibold tabular-nums border-0 focus:outline-none focus:!shadow-none"
          />
          <button
            type="button"
            onClick={() => setQty((q) => q + 1)}
            aria-label="+"
            className="inline-flex h-11 w-10 items-center justify-center rounded-full text-store-ink hover:bg-black/[0.04]"
          >
            <Plus size={15} />
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={() =>
          addToCart({ sku, name, price, currency, image_url: imageUrl }, qty)
        }
        style={ready ? undefined : { transition: "none" }}
        className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 px-3 font-bold active:scale-[0.97] ${size} ${
          added
            ? "bg-[#e8e8ed] text-store-ink hover:bg-[#dcdce1]"
            : "bg-tronic-red text-white hover:bg-tronic-red-dark"
        }`}
      >
        {added ? (
          <>
            <Check
              size={16}
              strokeWidth={3}
              className={`shrink-0 ${ready ? "store-check" : ""}`}
              aria-hidden
            />
            {addedLabel}
          </>
        ) : (
          label
        )}
      </button>
    </div>
  );
}

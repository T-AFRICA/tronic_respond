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
      className="inline-flex items-center gap-1.5 sm:gap-3 h-9 px-2.5 sm:px-3 rounded-full text-[13px] text-store-ink/80 hover:text-store-ink hover:bg-black/[0.04]"
      title={label}
      aria-label={count > 0 ? `${label} (${count})` : label}
    >
      <span className="relative inline-flex">
        <svg
          className="h-[17px] w-[17px] shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
          <path d="M3 6h18" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
        {count > 0 && (
          <span
            key={count}
            className="store-check absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-tronic-red text-white text-[10px] font-semibold leading-none inline-flex items-center justify-center tabular-nums ring-2 ring-white"
          >
            {count}
          </span>
        )}
      </span>
      <span className="hidden sm:inline">{label}</span>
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

  useEffect(() => {
    const update = () => setAdded(readCart().some((i) => i.sku === sku));
    update();
    return onCartChange(update);
  }, [sku]);

  const size = withQty ? "h-11 text-[15px]" : "h-9 text-[13px]";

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
        className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-4 font-semibold active:scale-[0.97] ${size} ${
          added
            ? "bg-black/[0.05] text-store-ink hover:bg-black/[0.08]"
            : "bg-tronic-red text-white hover:bg-tronic-red-dark"
        }`}
      >
        {added ? (
          <>
            <span className="store-check inline-flex h-4 w-4 items-center justify-center rounded-full bg-tronic-red text-white">
              <Check size={11} strokeWidth={3.5} />
            </span>
            {addedLabel}
          </>
        ) : (
          label
        )}
      </button>
    </div>
  );
}

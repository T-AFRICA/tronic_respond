"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { lookupProductBySku } from "@/app/dashboard/quotations/[id]/actions";
import { createDirectQuotation } from "@/app/dashboard/quotations/new/actions";

type Hit = {
  id: string;
  sku: string;
  name: string;
  currency: string | null;
  retail_price: number;
  wholesale_price: number | null;
};
type Line = Hit & { quantity: number };

const INPUT =
  "w-full rounded-[7px] border border-neutral-border bg-white px-3 py-2 text-sm";
const LABEL = "block text-[12.5px] text-[var(--ink-muted)] mb-1";
const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

export function NewQuotationForm() {
  const [term, setTerm] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const reqId = useRef(0);

  const runSearch = async (q: string) => {
    const id = ++reqId.current;
    if (q.trim().length < 2) {
      setHits([]);
      setNote(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const res = await lookupProductBySku(q);
    if (id !== reqId.current) return; // a newer search is running
    setSearching(false);
    if (res.ok) {
      setHits(res.products as Hit[]);
      setNote(null);
    } else {
      setHits([]);
      setNote(res.error);
    }
    setOpen(true);
  };

  // Search as you type (short pause so we don't query on every key).
  useEffect(() => {
    const t = setTimeout(() => runSearch(term), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  // Close the dropdown when clicking outside it.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const add = (p: Hit) => {
    setLines((prev) =>
      prev.some((l) => l.id === p.id)
        ? prev.map((l) => (l.id === p.id ? { ...l, quantity: l.quantity + 1 } : l))
        : [...prev, { ...p, quantity: 1 }],
    );
  };

  const setQty = (id: string, q: number) =>
    setLines((prev) =>
      prev.map((l) => (l.id === id ? { ...l, quantity: Math.max(1, q || 1) } : l)),
    );

  const total = lines.reduce((s, l) => s + l.retail_price * l.quantity, 0);

  return (
    <form action={createDirectQuotation} className="space-y-4" autoComplete="off">
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(lines.map((l) => ({ product_id: l.id, quantity: l.quantity })))}
      />

      {/* ---------- Products ---------- */}
      <div className="bg-white border border-neutral-border rounded-lg p-5 space-y-3">
        <p className="text-[15px] font-bold">Products</p>
        <div ref={boxRef} className="relative">
          <Search
            size={15}
            className="absolute left-3 top-[19px] -translate-y-1/2 text-[var(--ink-faint)] pointer-events-none"
            aria-hidden
          />
          <input
            type="search"
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (hits[0]) add(hits[0]);
              }
              if (e.key === "Escape") setOpen(false);
            }}
            placeholder="Type SKU or product name, e.g. TS 5118 or socket"
            aria-label="Search products"
            aria-expanded={open}
            role="combobox"
            autoFocus
            className={`${INPUT} pl-9 pr-24`}
          />
          {searching && (
            <span className="absolute right-3 top-[19px] -translate-y-1/2 text-[11.5px] text-[var(--ink-faint)]">
              Searching…
            </span>
          )}

          {open && term.trim().length >= 2 && !searching && (
            <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-neutral-border rounded-lg shadow-lg overflow-hidden">
              {hits.length === 0 ? (
                <p className="px-4 py-3 text-sm text-charcoal-light">
                  {note ?? `No product matches “${term.trim()}”.`}
                </p>
              ) : (
                <ul className="max-h-80 overflow-y-auto divide-y divide-neutral-border" role="listbox">
                  {hits.map((p) => {
                    const inList = lines.find((l) => l.id === p.id);
                    return (
                      <li
                        key={p.id}
                        className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-neutral-bg"
                      >
                        <span className="font-mono text-xs text-charcoal-light w-28 shrink-0">
                          {p.sku}
                        </span>
                        <span className="flex-1 min-w-0 truncate">{p.name}</span>
                        <span className="tabular-nums text-charcoal-light shrink-0">
                          {p.retail_price ? money(p.retail_price) : "no price"}
                        </span>
                        <button
                          type="button"
                          onClick={() => add(p)}
                          className={`shrink-0 w-20 text-xs rounded px-2.5 py-1.5 font-semibold ${
                            inList
                              ? "border border-green-200 text-green-700 bg-green-50 hover:bg-green-100"
                              : "bg-tronic-red text-white hover:bg-tronic-red-dark"
                          }`}
                        >
                          {inList ? `Added ×${inList.quantity}` : "Add"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {lines.length > 0 ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11.5px] text-[var(--ink-muted)]">
                <th className="py-1.5 font-medium">SKU</th>
                <th className="py-1.5 font-medium">Product</th>
                <th className="py-1.5 font-medium w-20">Qty</th>
                <th className="py-1.5 font-medium text-right">Unit price</th>
                <th className="py-1.5 font-medium text-right">Amount</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-border">
              {lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 font-mono text-xs text-charcoal-light">{l.sku}</td>
                  <td className="py-2">{l.name}</td>
                  <td className="py-2">
                    <input
                      type="number"
                      min={1}
                      value={l.quantity}
                      onChange={(e) => setQty(l.id, Number(e.target.value))}
                      aria-label={`Quantity for ${l.sku}`}
                      className="w-16 rounded border border-neutral-border px-2 py-1 text-sm"
                    />
                  </td>
                  <td className="py-2 text-right tabular-nums">{money(l.retail_price)}</td>
                  <td className="py-2 text-right tabular-nums">
                    {money(l.retail_price * l.quantity)}
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((x) => x.id !== l.id))}
                      aria-label={`Remove ${l.sku}`}
                      className="text-charcoal-light hover:text-tronic-red p-1"
                    >
                      <X size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} className="pt-3 text-right font-semibold">
                  Total ({lines.length} {lines.length === 1 ? "product" : "products"})
                </td>
                <td className="pt-3 text-right font-bold tabular-nums">{money(total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        ) : (
          <p className="text-[12.5px] text-[var(--ink-faint)]">
            No products yet. Search above and press Add. Prices are retail; you
            can change price, discount and tax on the next screen.
          </p>
        )}
      </div>

      {/* ---------- Customer ---------- */}
      <div className="bg-white border border-neutral-border rounded-lg p-5 space-y-3">
        <p className="text-[15px] font-bold">Customer</p>
        <div>
          <label className={LABEL} htmlFor="phone">
            WhatsApp number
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
      </div>

      <div className="flex items-center gap-3">
        <button
          disabled={lines.length === 0}
          className="text-sm bg-tronic-red hover:bg-tronic-red-dark text-white font-semibold rounded px-4 py-2 disabled:opacity-50"
        >
          Create quotation
        </button>
        <a href="/dashboard/quotations" className="text-sm text-charcoal-light hover:text-charcoal">
          Cancel
        </a>
        {lines.length === 0 && (
          <span className="text-[12px] text-[var(--ink-faint)]">Add at least one product.</span>
        )}
      </div>
    </form>
  );
}

"use client";

import { useState, useTransition } from "react";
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
  const [searching, startSearch] = useTransition();

  const search = () =>
    startSearch(async () => {
      setNote(null);
      if (term.trim().length < 2) {
        setHits([]);
        setNote("Type at least 2 letters of the SKU or product name.");
        return;
      }
      const res = await lookupProductBySku(term);
      if (res.ok) setHits(res.products as Hit[]);
      else {
        setHits([]);
        setNote(res.error);
      }
    });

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
  const selected = new Set(lines.map((l) => l.id));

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
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-faint)]"
              aria-hidden
            />
            <input
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  search();
                }
              }}
              placeholder="Search SKU or product name, e.g. TS 5118 or switch"
              aria-label="Search products"
              autoFocus
              className={`${INPUT} pl-9`}
            />
          </div>
          <button
            type="button"
            onClick={search}
            disabled={searching}
            className="text-sm border border-neutral-border rounded px-4 py-2 hover:border-charcoal-light disabled:opacity-50"
          >
            {searching ? "Searching…" : "Search"}
          </button>
        </div>
        {note && <p className="text-[12.5px] text-tronic-red">{note}</p>}

        {hits.length > 0 && (
          <ul className="border border-neutral-border rounded divide-y divide-neutral-border max-h-64 overflow-y-auto">
            {hits.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="font-mono text-xs text-charcoal-light w-28 shrink-0">{p.sku}</span>
                <span className="flex-1">{p.name}</span>
                <span className="tabular-nums text-charcoal-light">
                  {p.retail_price ? money(p.retail_price) : "no price"}
                </span>
                <button
                  type="button"
                  onClick={() => add(p)}
                  className={`text-xs rounded px-2.5 py-1 font-semibold ${
                    selected.has(p.id)
                      ? "border border-green-200 text-green-700 bg-green-50"
                      : "bg-tronic-red text-white hover:bg-tronic-red-dark"
                  }`}
                >
                  {selected.has(p.id) ? "Added +1" : "Add"}
                </button>
              </li>
            ))}
          </ul>
        )}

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

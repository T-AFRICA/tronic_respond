import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { TRONIC_LOGO_PNG_BASE64 } from "@/modules/quotations/logo";
import { titleCase } from "@/lib/catalog/format";

/**
 * Branded TRONIC quotation PDF (pdf-lib — pure JS, serverless-safe).
 * A4 portrait: white header with the original red TRONIC logo, details
 * panel, striped items table with automatic page breaks, totals with a red
 * grand-total bar, terms, and a footer on every page.
 */

const RED = rgb(0.84, 0, 0.11); // #D6001C
const INK = rgb(0.114, 0.114, 0.122); // #1D1D1F
const MUTED = rgb(0.43, 0.43, 0.45); // #6E6E73
const STRIPE = rgb(0.961, 0.961, 0.969); // #F5F5F7
const LINE = rgb(0.824, 0.824, 0.843); // #D2D2D7
const WHITE = rgb(1, 1, 1);

const A4: [number, number] = [595.28, 841.89];
const M = 40; // page margin
const RIGHT = A4[0] - M;
const BOTTOM_LIMIT = 92; // keep clear of the footer

type QuotationItemRow = {
  sku: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  discount_pct: number;
  tax_pct: number;
  line_total: number;
  availability_note: string;
  sort_order: number;
};

type QuotationRow = {
  reference: string;
  version: number;
  currency: string;
  subtotal: number;
  discount_total: number;
  tax_total: number;
  delivery_charge: number;
  grand_total: number;
  valid_until: string | null;
  terms_conditions: string;
  created_at: string;
  quotation_items: QuotationItemRow[];
};

type CustomerRow = {
  full_name: string;
  company_name: string;
  whatsapp_phone: string;
  email: string | null;
} | null;

const num = (n: number) =>
  Number(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const dateText = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Dar_es_Salaam",
  });

export async function renderQuotationPdf(input: {
  quotation: QuotationRow;
  customer: CustomerRow;
}): Promise<Uint8Array> {
  const { quotation: q, customer } = input;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(
    Uint8Array.from(Buffer.from(TRONIC_LOGO_PNG_BASE64, "base64")),
  );

  doc.setTitle(`TRONIC Quotation ${q.reference}`);
  doc.setAuthor("TRONIC");
  doc.setSubject(`Quotation ${q.reference} v${q.version}`);

  let page: PDFPage = doc.addPage(A4);
  let y = 0;

  const draw = (
    str: string,
    x: number,
    size = 9,
    f: PDFFont = font,
    color = INK,
  ) => page.drawText(str, { x, y, size, font: f, color });

  const drawRight = (
    str: string,
    xRight: number,
    size = 9,
    f: PDFFont = font,
    color = INK,
  ) => draw(str, xRight - f.widthOfTextAtSize(str, size), size, f, color);

  const wrap = (str: string, maxWidth: number, size: number, f: PDFFont) => {
    const lines: string[] = [];
    let line = "";
    for (const word of str.split(/\s+/).filter(Boolean)) {
      const probe = line ? `${line} ${word}` : word;
      if (f.widthOfTextAtSize(probe, size) > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = probe;
      }
    }
    if (line) lines.push(line);
    return lines;
  };

  // ---------------------------------------------------------- header ----
  /** Full header on page 1; a slim logo + reference strip on later pages. */
  const drawHeader = (first: boolean) => {
    page.drawRectangle({ x: 0, y: A4[1] - 6, width: A4[0], height: 6, color: RED });

    const logoH = first ? 34 : 20;
    const logoW = (logo.width / logo.height) * logoH;
    const top = A4[1] - (first ? 34 : 26);
    page.drawImage(logo, { x: M, y: top - logoH, width: logoW, height: logoH });

    if (first) {
      y = top - 20;
      drawRight("QUOTATION", RIGHT, 22, bold, INK);
      y -= 16;
      drawRight(`${q.reference}  ·  Version ${q.version}`, RIGHT, 9.5, font, MUTED);
      y = top - logoH - 16;
    } else {
      y = top - 14;
      drawRight(`Quotation ${q.reference} (continued)`, RIGHT, 9, font, MUTED);
      y = top - logoH - 12;
    }
    page.drawLine({
      start: { x: M, y },
      end: { x: RIGHT, y },
      thickness: 0.75,
      color: LINE,
    });
    y -= first ? 22 : 18;
  };

  const newPage = () => {
    page = doc.addPage(A4);
    drawHeader(false);
  };

  drawHeader(true);

  // ------------------------------------------------- details panels ----
  const panelTop = y;
  const leftW = 275;

  draw("PREPARED FOR", M, 7.5, bold, RED);
  y -= 16;
  draw(customer?.full_name || "Customer", M, 12, bold);
  y -= 14;
  for (const line of [customer?.company_name, customer?.whatsapp_phone, customer?.email]) {
    if (!line) continue;
    draw(line, M, 9, font, MUTED);
    y -= 12;
  }
  const leftBottom = y;

  // Right panel: key facts in a light box.
  const facts: [string, string][] = [
    ["Quotation no.", q.reference],
    ["Date issued", dateText(q.created_at)],
    ["Valid until", q.valid_until ? dateText(q.valid_until) : "As stated"],
    ["Currency", q.currency],
  ];
  const boxX = M + leftW + 20;
  const boxH = facts.length * 15 + 14;
  page.drawRectangle({
    x: boxX,
    y: panelTop - boxH + 10,
    width: RIGHT - boxX,
    height: boxH,
    color: STRIPE,
  });
  y = panelTop - 6;
  for (const [label, value] of facts) {
    draw(label, boxX + 12, 8.5, font, MUTED);
    drawRight(value, RIGHT - 12, 8.5, bold, INK);
    y -= 15;
  }

  y = Math.min(leftBottom, panelTop - boxH + 10) - 22;

  // ---------------------------------------------------- items table ----
  const col = {
    no: M + 8,
    sku: M + 26,
    name: M + 96,
    qtyR: 372,
    unitR: 446,
    discR: 488,
    amtR: RIGHT - 8,
  };
  const nameWidth = col.qtyR - 30 - col.name;

  const drawTableHeader = () => {
    page.drawRectangle({ x: M, y: y - 7, width: RIGHT - M, height: 22, color: RED });
    draw("#", col.no, 7.5, bold, WHITE);
    draw("SKU", col.sku, 7.5, bold, WHITE);
    draw("DESCRIPTION", col.name, 7.5, bold, WHITE);
    drawRight("QTY", col.qtyR, 7.5, bold, WHITE);
    drawRight("UNIT PRICE", col.unitR, 7.5, bold, WHITE);
    drawRight("DISC", col.discR, 7.5, bold, WHITE);
    drawRight(`AMOUNT (${q.currency})`, col.amtR, 7.5, bold, WHITE);
    y -= 22;
  };

  drawTableHeader();

  const items = [...q.quotation_items].sort((a, b) => a.sort_order - b.sort_order);

  items.forEach((item, index) => {
    const nameLines = wrap(titleCase(item.product_name), nameWidth, 9, font);
    const noteLines = item.availability_note
      ? wrap(item.availability_note, nameWidth, 7.5, font)
      : [];
    const rowH = Math.max(1, nameLines.length) * 11 + noteLines.length * 9.5 + 12;

    if (y - rowH < BOTTOM_LIMIT + 10) {
      newPage();
      drawTableHeader();
    }

    if (index % 2 === 1) {
      page.drawRectangle({ x: M, y: y - rowH + 9, width: RIGHT - M, height: rowH, color: STRIPE });
    }

    draw(String(index + 1), col.no, 8.5, font, MUTED);
    draw(item.sku.slice(0, 16), col.sku, 8.5, font, MUTED);
    nameLines.forEach((line, i) =>
      page.drawText(line, { x: col.name, y: y - i * 11, size: 9, font, color: INK }),
    );
    noteLines.forEach((line, i) =>
      page.drawText(line, {
        x: col.name,
        y: y - Math.max(1, nameLines.length) * 11 - i * 9.5,
        size: 7.5,
        font,
        color: MUTED,
      }),
    );
    drawRight(String(item.quantity), col.qtyR, 9);
    drawRight(num(item.unit_price), col.unitR, 9);
    drawRight(item.discount_pct > 0 ? `${item.discount_pct}%` : "—", col.discR, 9, font, MUTED);
    drawRight(num(item.line_total), col.amtR, 9, bold);

    y -= rowH;
  });

  page.drawLine({ start: { x: M, y: y + 9 }, end: { x: RIGHT, y: y + 9 }, thickness: 0.75, color: LINE });

  // ---------------------------------------------------------- totals ----
  if (y < BOTTOM_LIMIT + 120) newPage();
  y -= 12;
  const tLabel = 360;
  const tValR = RIGHT - 8;
  const totalRow = (label: string, value: string) => {
    draw(label, tLabel, 9, font, MUTED);
    drawRight(value, tValR, 9, font, INK);
    y -= 15;
  };

  const units = items.reduce((acc, i) => acc + Number(i.quantity), 0);
  draw(`${items.length} item${items.length === 1 ? "" : "s"} · ${units} unit${units === 1 ? "" : "s"}`, M, 8.5, font, MUTED);

  // Only the grand total, unless discounts / tax / delivery change it —
  // then show the breakdown that explains the difference.
  const adjusted =
    Number(q.discount_total) > 0 ||
    Number(q.tax_total) > 0 ||
    Number(q.delivery_charge) > 0;
  if (adjusted) {
    totalRow("Subtotal", `${num(q.subtotal)} ${q.currency}`);
    if (Number(q.discount_total) > 0) totalRow("Discount", `-${num(q.discount_total)} ${q.currency}`);
    if (Number(q.tax_total) > 0) totalRow("Tax", `${num(q.tax_total)} ${q.currency}`);
    if (Number(q.delivery_charge) > 0) totalRow("Delivery", `${num(q.delivery_charge)} ${q.currency}`);
    y -= 14;
  } else {
    y -= 2;
  }
  page.drawRectangle({ x: tLabel - 12, y: y - 9, width: RIGHT - tLabel + 12, height: 28, color: RED });
  draw("GRAND TOTAL", tLabel, 10, bold, WHITE);
  drawRight(`${num(q.grand_total)} ${q.currency}`, tValR, 12, bold, WHITE);
  y -= 44;

  // ----------------------------------------------- next step + terms ----
  const ensure = (h: number) => {
    if (y - h < BOTTOM_LIMIT) newPage();
  };

  ensure(40);
  draw("HOW TO ACCEPT", M, 7.5, bold, RED);
  y -= 13;
  for (const line of wrap(
    `Reply on WhatsApp quoting ${q.reference} to accept this quotation, ask a question or request changes. Our team will confirm availability and delivery.`,
    RIGHT - M,
    9,
    font,
  )) {
    ensure(12);
    draw(line, M, 9, font, INK);
    y -= 12;
  }

  if (q.terms_conditions?.trim()) {
    y -= 12;
    ensure(30);
    draw("TERMS & CONDITIONS", M, 7.5, bold, RED);
    y -= 13;
    for (const paragraph of q.terms_conditions.split("\n")) {
      for (const line of wrap(paragraph, RIGHT - M, 8.5, font)) {
        ensure(11);
        draw(line, M, 8.5, font, MUTED);
        y -= 11;
      }
    }
  }

  // ------------------------------------------- footer on every page ----
  const pages = doc.getPages();
  pages.forEach((p, idx) => {
    p.drawLine({ start: { x: M, y: 62 }, end: { x: RIGHT, y: 62 }, thickness: 0.75, color: LINE });
    p.drawText(
      "This quotation is not an invoice or a confirmation of sale. Prices are confirmed on acceptance within the validity period.",
      { x: M, y: 49, size: 7, font, color: MUTED },
    );
    p.drawText("Thank you for choosing TRONIC.", { x: M, y: 37, size: 7.5, font: bold, color: INK });
    const right = `www.tronic.ltd  ·  ${q.reference}  ·  Page ${idx + 1} of ${pages.length}`;
    p.drawText(right, {
      x: RIGHT - font.widthOfTextAtSize(right, 7),
      y: 37,
      size: 7,
      font,
      color: MUTED,
    });
    p.drawRectangle({ x: 0, y: 0, width: A4[0], height: 4, color: RED });
  });

  return doc.save();
}

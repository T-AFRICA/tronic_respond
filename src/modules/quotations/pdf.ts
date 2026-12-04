import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { TRONIC_LOGO_PNG_BASE64 } from "@/modules/quotations/logo";
import { titleCase } from "@/lib/catalog/format";
import {
  COMPANY,
  VAT_RATE,
  amountInWords,
  exclVat,
} from "@/modules/quotations/company";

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
const BOTTOM_LIMIT = 76; // keep clear of the footer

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
  /** Name of the staff member who prepared it (shown in "Prepared by"). */
  preparedBy?: string | null;
}): Promise<Uint8Array> {
  const { quotation: q, customer, preparedBy } = input;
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
      draw(COMPANY.legalName, M, 9, bold, INK);
      y -= 10.5;
      for (const line of [
        COMPANY.address,
        `PHONE: ${COMPANY.phones.join("  |  ")}`,
        `WEBSITE: ${COMPANY.website}   |   TIN: ${COMPANY.tin}   |   VRN: ${COMPANY.vrn}`,
      ]) {
        draw(line, M, 7, font, MUTED);
        y -= 9.5;
      }
      y -= 2;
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

  // No date set: valid for the standard number of days from issue.
  const validUntil =
    q.valid_until ??
    new Date(
      new Date(q.created_at).getTime() + COMPANY.defaultValidityDays * 86_400_000,
    ).toISOString();

  // Right panel: key facts in a light box.
  const facts: [string, string][] = [
    ["Quotation no.", q.reference],
    ["Date issued", dateText(q.created_at)],
    ["Valid until", dateText(validUntil)],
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
    drawRight("PRICE EXCL", col.unitR, 7.5, bold, WHITE);
    drawRight("DISC", col.discR, 7.5, bold, WHITE);
    drawRight("AMOUNT EXCL", col.amtR, 7.5, bold, WHITE);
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
    draw(item.sku.slice(0, 16), col.sku, item.sku.length > 11 ? 7.5 : 8.5, font, MUTED);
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
    // Prices are stored VAT-inclusive; the table shows them before VAT,
    // and VAT is added back as one line in the totals.
    drawRight(num(exclVat(item.unit_price)), col.unitR, 9);
    drawRight(item.discount_pct > 0 ? `${item.discount_pct}%` : "—", col.discR, 9, font, MUTED);
    drawRight(num(exclVat(item.line_total)), col.amtR, 9, bold);

    y -= rowH;
  });

  page.drawLine({ start: { x: M, y: y + 9 }, end: { x: RIGHT, y: y + 9 }, thickness: 0.75, color: LINE });

  // ---------------------------------------------------------- totals ----
  if (y < BOTTOM_LIMIT + 140) newPage();
  y -= 12;
  for (const line of wrap(
    `AMOUNT IN WORDS: (${q.currency}) ${amountInWords(q.grand_total)} ONLY`,
    RIGHT - M,
    8.5,
    bold,
  )) {
    draw(line, M, 8.5, bold, INK);
    y -= 11;
  }
  y -= 10;
  const tLabel = 360;
  const tValR = RIGHT - 8;
  const totalRow = (label: string, value: string) => {
    draw(label, tLabel, 9, font, MUTED);
    drawRight(value, tValR, 9, font, INK);
    y -= 15;
  };

  const units = items.reduce((acc, i) => acc + Number(i.quantity), 0);
  draw(`${items.length} item${items.length === 1 ? "" : "s"} · ${units} unit${units === 1 ? "" : "s"}`, M, 8.5, font, MUTED);

  // Grand total already includes VAT. Split it the way the shop's printed
  // quotation does: subtotal before VAT (+ delivery), then VAT, then total.
  const grand = Number(q.grand_total);
  // Subtotal = the sum of the amounts printed above, so the columns add up;
  // VAT takes the rounding remainder, so the three lines add up to the total.
  const deliveryExcl = exclVat(Number(q.delivery_charge) || 0);
  const subtotalExcl =
    Math.round(items.reduce((acc, i) => acc + exclVat(i.line_total), 0) * 100) / 100;
  const vat = Math.round((grand - subtotalExcl - deliveryExcl) * 100) / 100;
  totalRow("Sub total (excl. VAT)", `${num(subtotalExcl)} ${q.currency}`);
  if (deliveryExcl > 0) totalRow("Delivery (excl. VAT)", `${num(deliveryExcl)} ${q.currency}`);
  totalRow(`VAT ${VAT_RATE}%`, `${num(vat)} ${q.currency}`);
  y -= 14;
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

  // ------------------------------- payment details + prepared by ----
  y -= 14;
  const bankBlockH = 16 + 12 + COMPANY.banks.length * 12;
  ensure(bankBlockH + 6);
  const blockTop = y;
  draw("PAYMENT DETAILS", M, 7.5, bold, RED);
  y -= 14;
  draw(`ACCOUNT NAME: ${COMPANY.accountName}`, M, 9, bold, INK);
  y -= 12;
  for (const [bank, account] of COMPANY.banks) {
    draw(`${bank}:`, M, 9, font, MUTED);
    draw(account, M + 110, 9, bold, INK);
    y -= 12;
  }
  const afterBanks = y;

  // "Prepared by" box on the right, level with the bank details.
  const pbW = 170;
  const pbX = RIGHT - pbW;
  const pbH = 70;
  const pbTop = blockTop + 8;
  page.drawRectangle({
    x: pbX,
    y: pbTop - pbH,
    width: pbW,
    height: pbH,
    borderColor: LINE,
    borderWidth: 0.75,
  });
  page.drawLine({
    start: { x: pbX, y: pbTop - pbH + 20 },
    end: { x: RIGHT, y: pbTop - pbH + 20 },
    thickness: 0.75,
    color: LINE,
  });
  const centre = (str: string, yy: number, size: number, f: PDFFont, color = INK) =>
    page.drawText(str, {
      x: pbX + (pbW - f.widthOfTextAtSize(str, size)) / 2,
      y: yy,
      size,
      font: f,
      color,
    });
  centre((preparedBy || "TRONIC Sales").toUpperCase().slice(0, 32), pbTop - 20, 9.5, bold);
  centre(dateText(q.created_at), pbTop - 34, 8.5, font, MUTED);
  centre("PREPARED BY", pbTop - pbH + 7, 8, bold);
  y = Math.min(afterBanks, pbTop - pbH) - 16;

  // ------------------------------------------------ terms & conditions ----
  const validity = q.valid_until
    ? `Quotation is valid until ${dateText(q.valid_until)}.`
    : `Quotation is valid for a period of ${COMPANY.defaultValidityDays} days from the date indicated on the quotation.`;
  const terms = [
    "Invoice & goods will be processed after payment has been reflected on our bank account.",
    validity,
    ...(q.terms_conditions ?? "")
      .split(/\r?\n/)
      .map((t) => t.replace(/^\s*\d+[.)]\s*/, "").trim())
      .filter(Boolean),
  ];
  ensure(40);
  draw("TERMS & CONDITIONS", M, 7.5, bold, RED);
  y -= 13;
  terms.forEach((term, i) => {
    const prefix = `${i + 1}. `;
    const indent = font.widthOfTextAtSize("00. ", 8.5);
    wrap(term, RIGHT - M - indent, 8.5, font).forEach((line, j) => {
      ensure(11);
      if (j === 0) draw(prefix, M, 8.5, font, MUTED);
      draw(line, M + indent, 8.5, font, INK);
      y -= 11;
    });
    y -= 2;
  });

  // ------------------------------------------- footer on every page ----
  const pages = doc.getPages();
  pages.forEach((p, idx) => {
    p.drawLine({ start: { x: M, y: 62 }, end: { x: RIGHT, y: 62 }, thickness: 0.75, color: LINE });
    p.drawText(
      `${COMPANY.noReturns}.  This quotation is not an invoice or a confirmation of sale.`,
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

/**
 * Company details printed on every quotation PDF (same as the shop's
 * printed sales quotation). Change them here, in one place.
 */
export const COMPANY = {
  legalName: "CASH SALE STORES LIMITED",
  address:
    "PO BOX 64, PLOT NO 967/809, BLOCK 75, MOROGORO ROAD, MALI STREET, DAR ES SALAAM, TANZANIA",
  phones: [
    "+255 222 133 549",
    "+255 222 111 875",
    "+255 222 113 768",
    "+255 222 129 092",
    "+255 222 124 271",
  ],
  website: "www.tronic.co.tz",
  tin: "100-102-323",
  vrn: "10-000125-J",
  accountName: "CASH SALE STORES LTD",
  banks: [
    ["DTB BANK", "0103922001"],
    ["EXIM BANK", "0301445129"],
    ["CRDB BANK", "0150267812100"],
    ["NBC BANK", "019103012839"],
    ["SELCOM MERCHANT", "60013968"],
  ] as [string, string][],
  /** Used in the validity term when a quotation has no "valid until" date. */
  defaultValidityDays: 3,
  noReturns: "GOODS ONCE SOLD ARE NON-REFUNDABLE AND NON-RETURNABLE",
};

const ONES = [
  "", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE",
  "TEN", "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN",
  "SEVENTEEN", "EIGHTEEN", "NINETEEN",
];
const TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];

function belowThousand(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} HUNDRED`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ""));
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(" ");
}

/** 3601100 → "THREE MILLION SIX HUNDRED ONE THOUSAND ONE HUNDRED" (whole units). */
export function amountInWords(value: number): string {
  let n = Math.round(Math.abs(Number(value) || 0));
  if (n === 0) return "ZERO";
  const scales = ["", "THOUSAND", "MILLION", "BILLION", "TRILLION"];
  const parts: string[] = [];
  for (let i = 0; n > 0 && i < scales.length; i++) {
    const chunk = n % 1000;
    if (chunk) parts.unshift(belowThousand(chunk) + (scales[i] ? ` ${scales[i]}` : ""));
    n = Math.floor(n / 1000);
  }
  return parts.join(" ");
}

/** VAT rate in Tanzania. Catalog and quotation prices already include it. */
export const VAT_RATE = 18;

/** The VAT part of a VAT-inclusive amount: 6,500 → 991.53. */
export const vatOf = (gross: number) =>
  Math.round((Number(gross) - Number(gross) / (1 + VAT_RATE / 100)) * 100) / 100;

/** The amount before VAT: 6,500 → 5,508.47. */
export const exclVat = (gross: number) =>
  Math.round((Number(gross) / (1 + VAT_RATE / 100)) * 100) / 100;

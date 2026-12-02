import type { Metadata } from "next";
import { Montserrat } from "next/font/google";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TRONIC Product Catalog",
  description:
    "Browse TRONIC products and request a quotation — no registration required.",
};

/**
 * Public, mobile-first customer catalog. No authentication.
 * The header/nav lives in each page so the language + token params carry
 * through links.
 */
export default function CatalogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`store min-h-screen ${montserrat.variable}`}>
      {children}
    </div>
  );
}

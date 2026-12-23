import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import LandingHit from "@/components/LandingHit";

const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  metadataBase: new URL("https://www.os.diwakaryadav.com.np"),
  title: "DiwakarOS | Diwakar Ray Yadav's Interactive Portfolio",
  description:
    "Diwakar Ray Yadav tests AI products at Springbase AI and built Nepal AI Gateway. Explore his work in DiwakarOS, a portfolio that runs as a desktop.",
  alternates: {
    canonical: "https://www.os.diwakaryadav.com.np/",
  },
  openGraph: {
    type: "website",
    url: "https://www.os.diwakaryadav.com.np/",
    siteName: "Diwakar Ray Yadav",
    title: "DiwakarOS | Diwakar Ray Yadav's Interactive Portfolio",
    description: "Diwakar's portfolio as a desktop: his role as a Product Experience QA, product tester, and alpha tester at Springbase AI, plus his projects, blog, and 3D worlds.",
    images: ["/images/hero-800.webp"],
  },
  twitter: {
    card: "summary_large_image",
    title: "DiwakarOS | Diwakar Ray Yadav's Interactive Portfolio",
    description: "Diwakar's portfolio as a desktop: his role as a Product Experience QA, product tester, and alpha tester at Springbase AI, plus his projects, blog, and 3D worlds.",
    images: ["/images/hero-800.webp"],
  },
};

export const viewport: Viewport = {
  themeColor: "#08090c",
  width: "device-width",
  initialScale: 1,
};

const personJsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Diwakar Ray Yadav",
  url: "https://www.diwakaryadav.com.np/",
  sameAs: [
    "https://github.com/Diwak4r",
    "https://www.linkedin.com/in/diwak4r/",
    "https://x.com/Norwakar",
    "https://www.instagram.com/diwak4r/",
  ],
  jobTitle: "Product Experience QA, Product Tester, and Alpha Tester",
  worksFor: { "@type": "Organization", name: "Springbase AI" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
        />
        <LandingHit />
        {children}
        {/* Cloudflare Web Analytics. This host is served by GitHub, outside Cloudflare, so the
            beacon is added by hand. The tag is the one for diwakaryadav.com.np (it covers every
            host under that domain). It sets no cookies and needs no consent. */}
        <script
          defer
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon={JSON.stringify({ token: "f5dee21ba0ce43628f68314d86135b85" })}
        />
      </body>
    </html>
  );
}

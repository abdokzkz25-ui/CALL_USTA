import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

// Social share image: drop public/images/og.jpg (1200x630) and it is used.
const ogImage = existsSync(join(process.cwd(), "public", "images", "og.jpg")) ? ["/images/og.jpg"] : undefined;

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  openGraph: { title: "Usta Çağır", description: "Tır ve kamyon yol yardımı, filo onay paneli.", images: ogImage },
  title: "Usta Çağır · Tır ve kamyon yol yardımı, filo paneli",
  description: "Filo yöneticileri için tır ve kamyon yol yardımı, tamir ve çekici tekliflerini onaylama paneli.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

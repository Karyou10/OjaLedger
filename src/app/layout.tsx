import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OjaLedger",
  description: "WhatsApp AI bookkeeper for market traders in Ilorin, Nigeria",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        {children}
      </body>
    </html>
  );
}

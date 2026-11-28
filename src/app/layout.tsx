import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export const metadata: Metadata = {
  title: "TakeTake — O seu negócio, a sua loja digital",
  description:
    "Uma proposta de loja digital e gestão de encomendas para restaurantes, take-aways e pastelarias em Moçambique.",
  applicationName: "TakeTake",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-MZ">
      <body className={inter.variable}>{children}</body>
    </html>
  );
}
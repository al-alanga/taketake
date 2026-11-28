import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TakeTake — O seu negócio, a sua loja digital",
  description:
    "Uma plataforma simples para restaurantes receberem encomendas online, gerirem a cozinha e fazerem os clientes voltar.",
  applicationName: "TakeTake",
};

export const viewport: Viewport = {
  themeColor: "#f8f7f4",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-MZ">
      <body>{children}</body>
    </html>
  );
}
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Sistema de Tutorías AWGST", template: "%s | AWGST" },
  description: "Sistema de Tutorías del Instituto Tecnológico Superior Zacatecas Norte",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body>{children}</body>
    </html>
  );
}

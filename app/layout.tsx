import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "HogarPro — Plataforma de Streaming y Gestión",
  description: "Plataforma minimalista de administración, finanzas mensuales y extracción de códigos en tiempo real.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#060607",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`dark ${plusJakarta.variable} ${jetbrainsMono.variable}`}
      style={{ backgroundColor: "#060607", colorScheme: "dark" }}
    >
      <head>
        <meta name="theme-color" content="#060607" />
        <meta name="color-scheme" content="dark" />
      </head>
      <body 
        className="bg-[#060607] text-zinc-100 min-h-screen font-sans antialiased selection:bg-emerald-400/25 selection:text-emerald-200 overflow-x-hidden"
        style={{ backgroundColor: "#060607", color: "#FAFAFA" }}
      >
        {children}
      </body>
    </html>
  );
}

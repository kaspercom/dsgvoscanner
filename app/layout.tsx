import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DSGVO Scanner",
  description: "Prüfen Sie Ihre Website auf DSGVO-Konformität",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

const appName = process.env.NEXT_PUBLIC_APP_NAME ?? "Voice-to-Ops";

export const metadata: Metadata = {
  title: appName,
  description:
    "Dictate a site note, get a validated structured report. Prototype — mock-first, zero network calls.",
};

/**
 * Root layout. Deliberately ships no webfonts (UX-SPEC §4.2): the prototype's
 * hard gate is zero network calls (NFR-2), so `--font-display`/`--font-body`/
 * `--font-mono` in tokens.css resolve to their system-stack fallbacks here.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

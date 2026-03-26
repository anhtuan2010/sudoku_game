import type { Metadata } from "next";
import { Bricolage_Grotesque, Space_Grotesk } from "next/font/google";

import "./globals.css";

const displayFont = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
});

const bodyFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-body",
});

const themeBootScript = `
  try {
    const theme = window.localStorage.getItem("competitive-sudoku:theme");
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    }
  } catch (error) {}
`;

export const metadata: Metadata = {
  title: "Sudoku Duel",
  description: "Realtime two-player competitive Sudoku with room codes, matchmaking, notes mode, and authoritative validation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${displayFont.variable} ${bodyFont.variable} font-body`}>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        {children}
      </body>
    </html>
  );
}

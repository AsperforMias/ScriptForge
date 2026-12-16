import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/geist";
import "@fontsource-variable/jetbrains-mono";
import { ThemeProvider } from "@appica/ui-react/providers/theme-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScriptForge",
  description: "Draft structured screenplays from multi-chapter Chinese novels.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-screen bg-background-subtle text-foreground antialiased">
        <ThemeProvider defaultTheme="light" enableSystem={false}>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}

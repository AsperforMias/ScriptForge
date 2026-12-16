import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/geist";
import "@fontsource-variable/jetbrains-mono";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScriptForge",
  description: "Draft structured screenplays from multi-chapter Chinese novels.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-screen bg-background-subtle text-foreground antialiased selection:bg-primary-soft selection:text-foreground-intense">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

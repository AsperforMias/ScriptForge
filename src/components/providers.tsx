"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "@appica/ui-react/providers/theme-provider";
import { ToastProvider, Toaster } from "@appica/ui-react/toast";
import { TooltipProvider } from "@appica/ui-react/tooltip";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider defaultTheme="system" enableSystem>
      <TooltipProvider delay={300}>
        <ToastProvider timeout={3600}>
          {children}
          <Toaster className="bottom-20" position="bottom-right" progress timeout={3600} />
        </ToastProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}

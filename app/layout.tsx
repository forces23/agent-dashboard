import "./globals.css";
import "highlight.js/styles/github-dark.css";
import SessionsProvider from "@/components/SessionsProvider";
import AppShell from "@/components/AppShell";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Agent OS // Control Plane",
  description: "One system for every model, agent, memory, and tool.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SessionsProvider>
          <AppShell>{children}</AppShell>
        </SessionsProvider>
      </body>
    </html>
  );
}

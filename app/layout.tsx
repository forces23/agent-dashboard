import "./globals.css";
import "highlight.js/styles/github-dark.css";
import Sidebar from "@/components/Sidebar";
import SessionsProvider from "@/components/SessionsProvider";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mission Control — Agent OS",
  description: "Every model, agent, and tool on one screen.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SessionsProvider>
          <div className="shell">
            <Sidebar />
            <main>{children}</main>
          </div>
        </SessionsProvider>
      </body>
    </html>
  );
}

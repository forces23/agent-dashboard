"use client";

import { usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (pathname === "/login") {
    return <main className="rf-login-main">{children}</main>;
  }

  return (
    <div className="shell">
      <Sidebar />
      <main>{children}</main>
    </div>
  );
}

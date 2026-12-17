"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  LayoutDashboard,
  ReceiptText,
  ScanLine,
  FileText,
  BarChart3,
  ShieldBan,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { User } from "@/lib/types";

const TABS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/events", label: "Events", icon: CalendarDays },
  { href: "/admin/orders", label: "Orders & tickets", icon: ReceiptText },
  { href: "/admin/checkins", label: "Check-ins", icon: ScanLine },
  { href: "/admin/accounts", label: "Accounts", icon: Users },
  { href: "/admin/access", label: "Access", icon: ShieldBan },
  { href: "/admin/audit", label: "Audit", icon: FileText },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
];

export default function AdminShell({ user, children }: { user: User; children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="admin-shell">
      <div className="admin-bar">
        <div className="container admin-bar-inner">
          <Link href="/admin" className="admin-brand">
            <ShieldCheck size={17} /> Admin desk
          </Link>
          <nav className="admin-tabs" aria-label="Admin sections">
            {TABS.map((tab) => {
              const active = tab.href === "/admin" ? pathname === "/admin" : pathname.startsWith(tab.href);
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`admin-tab ${active ? "active" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={15} /> {tab.label}
                </Link>
              );
            })}
          </nav>
          <span className="admin-who" title={user.email}>
            <i aria-hidden="true" /> {user.name}
          </span>
        </div>
      </div>
      <div className="admin-content">{children}</div>
    </div>
  );
}

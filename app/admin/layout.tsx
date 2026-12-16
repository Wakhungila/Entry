import type { Metadata } from "next";
import type { ReactNode } from "react";
import { forbidden, unauthorized } from "next/navigation";
import AdminShell from "@/components/admin/admin-shell";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "Admin desk", template: "%s · Admin · Entry" },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) unauthorized();
  if (user.role !== "admin") forbidden();
  return <AdminShell user={user}>{children}</AdminShell>;
}

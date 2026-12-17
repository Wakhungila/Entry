import type { Metadata } from "next";
import AdminAudit from "@/components/admin/admin-audit";

export const metadata: Metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

export default function AdminAuditPage() {
  return <AdminAudit />;
}

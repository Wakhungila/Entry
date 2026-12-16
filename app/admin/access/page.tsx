import type { Metadata } from "next";
import AdminAccess from "@/components/admin/admin-access";

export const metadata: Metadata = { title: "Access" };

export default function AdminAccessPage() {
  return <AdminAccess />;
}

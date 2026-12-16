import type { Metadata } from "next";
import AdminCheckins from "@/components/admin/admin-checkins";

export const metadata: Metadata = { title: "Check-ins" };

export default function AdminCheckinsPage() {
  return <AdminCheckins />;
}

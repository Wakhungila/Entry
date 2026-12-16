import type { Metadata } from "next";
import AdminAccountsPage from "@/components/admin/admin-accounts";

export const metadata: Metadata = { title: "Accounts" };

export default function AdminAccountsRoute() {
  return <AdminAccountsPage />;
}

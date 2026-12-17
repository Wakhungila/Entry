import type { Metadata } from "next";
import AdminAnalytics from "@/components/admin/admin-analytics";

export const metadata: Metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

export default function AdminAnalyticsPage() {
  return <AdminAnalytics />;
}

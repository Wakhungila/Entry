import type { Metadata } from "next";
import ReferralsPanel from "@/components/referrals-panel";

export const metadata: Metadata = { title: "Referrals" };

export default function ReferralsPage() {
  return (
    <div className="container" style={{ padding: "24px 0" }}>
      <ReferralsPanel />
    </div>
  );
}
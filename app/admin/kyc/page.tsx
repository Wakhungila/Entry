import type { Metadata } from "next";
import KycAdmin from "@/components/admin-kyc";

export const metadata: Metadata = { title: "KYC" };

export default function KycAdminPage() {
  return (
    <div className="container" style={{ padding: "24px 0" }}>
      <KycAdmin />
    </div>
  );
}
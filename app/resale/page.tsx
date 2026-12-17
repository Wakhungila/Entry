import type { Metadata } from "next";
import ResaleMarketplace from "@/components/resale-marketplace";

export const metadata: Metadata = { title: "Resale" };

export default function ResalePage() {
  return (
    <div className="container" style={{ padding: "24px 0" }}>
      <ResaleMarketplace />
    </div>
  );
}
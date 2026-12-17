import type { Metadata } from "next";
import BulkBookingForm from "@/components/bulk-booking-form";

export const metadata: Metadata = { title: "Bulk booking" };

export default function BulkBookingPage() {
  return (
    <div className="container" style={{ padding: "24px 0" }}>
      <h1>Bulk booking</h1>
      <BulkBookingForm />
    </div>
  );
}
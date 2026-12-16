import type { Metadata } from "next";
import DeviceScanner from "@/components/device-scanner";

export const metadata: Metadata = {
  title: "Door scanner",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ token: string }> };

export default async function ScanPage({ params }: PageProps) {
  const { token } = await params;
  return <DeviceScanner token={token} />;
}

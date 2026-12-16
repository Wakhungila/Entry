import type { Metadata } from "next";
import Wallet from "@/components/wallet";

export const metadata: Metadata = { title: "Your tickets" };

export default function TicketsPage() {
  return <Wallet />;
}

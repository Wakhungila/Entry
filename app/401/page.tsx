import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import StatusView from "@/components/status-view";
import { SignInAction } from "@/components/status-actions";

export const metadata: Metadata = { title: "401 · Sign in required" };

export default function UnauthorizedPage() {
  return (
    <StatusView
      code="401"
      eyebrow="401 · Sign in required"
      title={
        <>
          This part needs <em>a name.</em>
        </>
      }
      copy="Sign in to see your tickets, manage events, or open the admin area. One account covers all three."
      actions={
        <>
          <SignInAction />
          <Link href="/" className="btn btn-secondary btn-lg">
            <ArrowLeft size={17} /> Back to discover
          </Link>
        </>
      }
      note={
        <>
          Demo account: <code>maya@entry.demo</code> · password <code>entry123</code>
        </>
      }
      artLabel="Reserved until you say who you are."
    />
  );
}

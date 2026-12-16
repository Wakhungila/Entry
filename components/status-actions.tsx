"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, RefreshCw, WifiOff } from "lucide-react";
import { useAuth } from "@/components/auth-context";

export function SignInAction() {
  const { user, openAuth } = useAuth();
  if (user) {
    return (
      <Link href="/" className="btn btn-primary btn-lg">
        <ArrowLeft size={17} /> Back to discover
      </Link>
    );
  }
  return (
    <>
      <button type="button" className="btn btn-primary btn-lg" onClick={() => openAuth("signin")}>
        Sign in <ArrowRight size={17} />
      </button>
      <Link href="/" className="btn btn-secondary btn-lg">
        <ArrowLeft size={17} /> Back to discover
      </Link>
    </>
  );
}

export function RetryAction({ label = "Try again" }: { label?: string }) {
  return (
    <button type="button" className="btn btn-primary btn-lg" onClick={() => window.location.reload()}>
      <RefreshCw size={17} /> {label}
    </button>
  );
}

export function OfflineActions() {
  useEffect(() => {
    const onOnline = () => window.location.reload();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  return (
    <>
      <button type="button" className="btn btn-primary btn-lg" onClick={() => window.location.reload()}>
        <WifiOff size={17} /> Try the connection again
      </button>
      <Link href="/" className="btn btn-secondary btn-lg">
        <ArrowLeft size={17} /> Back to discover
      </Link>
    </>
  );
}

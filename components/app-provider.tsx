"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import AuthPanel from "@/components/auth-panel";
import Modal from "@/components/modal";
import {
  AuthContext,
  type AuthContextValue,
  type AuthMode,
  type ToastTone,
} from "@/components/auth-context";
import { errorMessage } from "@/lib/http";
import type { User } from "@/lib/types";

type Toast = { id: string; message: string; tone: ToastTone };

export default function AppProvider({ initialUser, children }: { initialUser: User | null; children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(initialUser);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, tone: ToastTone = "default") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { user: User | null };
      setUser(data.user);
    } catch {
      // Keep the current user state.
    }
  }, []);

  const requestOtp = useCallback(async (identifier: string, purpose: "signin" | "signup" = "signin") => {
    const response = await fetch("/api/auth/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, purpose }),
    });
    if (!response.ok) throw new Error(await errorMessage(response, "Could not send the code."));
    const data = (await response.json()) as { channel: string };
    return { channel: data.channel };
  }, []);

  const verifyOtp = useCallback(async (identifier: string, code: string, name?: string, purpose: "signin" | "signup" = "signin") => {
    const response = await fetch("/api/auth/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, code, name, purpose }),
    });
    if (!response.ok) throw new Error(await errorMessage(response, "Could not verify the code."));
    const data = (await response.json()) as { user: User };
    setUser(data.user);
    return data.user;
  }, []);

  const signInDemo = useCallback(async () => {
    const response = await fetch("/api/auth/demo", { method: "POST" });
    if (!response.ok) throw new Error(await errorMessage(response, "Could not open the demo account."));
    const data = (await response.json()) as { user: User };
    setUser(data.user);
    return data.user;
  }, []);

  const signInAdminDemo = useCallback(async () => {
    const response = await fetch("/api/auth/admin-demo", { method: "POST" });
    if (!response.ok) throw new Error(await errorMessage(response, "Could not open the admin demo account."));
    const data = (await response.json()) as { user: User };
    setUser(data.user);
    return data.user;
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    toast("You are signed out.");
    router.push("/");
    router.refresh();
  }, [router, toast]);

  const openAuth = useCallback((mode: AuthMode = "signin") => {
    setAuthMode(mode);
    setAuthOpen(true);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        const input = document.querySelector<HTMLInputElement>("[data-hero-search]");
        if (input) {
          event.preventDefault();
          input.focus();
          input.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, requestOtp, verifyOtp, signInDemo, signInAdminDemo, signOut, openAuth, toast }),
    [user, requestOtp, verifyOtp, signInDemo, signInAdminDemo, signOut, openAuth, toast],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}

      <Modal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        title={authMode === "signin" ? "Sign in" : "Create account"}
        size="sm"
      >
        <AuthPanel
          mode={authMode}
          onModeChange={setAuthMode}
          onSuccess={(nextUser, method) => {
            setAuthOpen(false);
            if (method === "admin") {
              toast("You are in the admin desk.", "success");
              router.push("/admin");
              return;
            }
            toast(
              method === "demo" ? "You are in the demo account." : `Welcome, ${nextUser.name.split(" ")[0]}.`,
              "success",
            );
          }}
        />
      </Modal>

      <div className="toast-viewport" aria-live="polite" aria-atomic="false">
        {toasts.map((item) => (
          <div key={item.id} className={`toast toast-${item.tone}`} role="status">
            {item.tone === "success" ? (
              <CheckCircle2 size={17} className="toast-icon" />
            ) : item.tone === "error" ? (
              <AlertCircle size={17} className="toast-icon" />
            ) : (
              <Info size={17} className="toast-icon" />
            )}
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

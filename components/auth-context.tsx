"use client";

import { createContext, useContext } from "react";
import type { User } from "@/lib/types";

export type AuthMode = "signin" | "signup";
export type ToastTone = "default" | "success" | "error";

export type AuthContextValue = {
  user: User | null;
  requestOtp: (identifier: string, purpose?: "signin" | "signup") => Promise<{ channel: string }>;
  verifyOtp: (identifier: string, code: string, name?: string, purpose?: "signin" | "signup") => Promise<User>;
  signInDemo: () => Promise<User>;
  signInAdminDemo: () => Promise<User>;
  signOut: () => Promise<void>;
  openAuth: (mode?: AuthMode) => void;
  toast: (message: string, tone?: ToastTone) => void;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AppProvider.");
  return context;
}

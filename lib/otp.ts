import { randomInt } from "node:crypto";
import { hashPassword, verifyPassword } from "@/lib/security";

export function generateOtpCode(): string {
  // 6-digit numeric code.
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashOtp(code: string): string {
  return hashPassword(code);
}

export function verifyOtp(code: string, storedHash: string): boolean {
  return verifyPassword(code, storedHash);
}

export function isValidIdentifier(value: string): { kind: "email" | "phone"; value: string } | null {
  const v = value.trim();
  if (!v) return null;
  if (v.includes("@")) {
    // basic email check
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { kind: "email", value: v.toLowerCase() };
    return null;
  }
  // phone: digits, optional leading +, 7-15 digits
  const digits = v.replace(/[^0-9]/g, "");
  if (digits.length >= 7 && digits.length <= 15) return { kind: "phone", value: v };
  return null;
}
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { validateEmail } from "@/lib/validate";
import type { OrganizerProfile, UserRole } from "@/lib/types";

type ProfileRow = {
  name: string;
  email: string;
  role: string;
  org_name: string;
  contact_email: string;
  contact_phone: string;
  website: string;
  bio: string;
};

function mapProfile(row: ProfileRow): OrganizerProfile {
  return {
    accountName: row.name,
    accountEmail: row.email,
    role: row.role as UserRole,
    orgName: row.org_name,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    website: row.website,
    bio: row.bio,
  };
}

export function getOrganizerProfile(userId: string): OrganizerProfile | null {
  const row = getDb().prepare(
    "SELECT name, email, role, org_name, contact_email, contact_phone, website, bio FROM users WHERE id = ?",
  ).get(userId) as unknown as ProfileRow | undefined;
  return row ? mapProfile(row) : null;
}

export function updateOrganizerProfile(userId: string, raw: Record<string, unknown>): OrganizerProfile {
  const db = getDb();
  const existing = getOrganizerProfile(userId);
  if (!existing) throw new AppError("Account not found.", 404);

  const orgName = typeof raw.orgName === "string" ? raw.orgName.trim().replace(/\s+/g, " ") : existing.orgName;
  if (orgName.length < 2 || orgName.length > 80) {
    throw new AppError("Organization name must be between 2 and 80 characters.", 400);
  }

  const contactEmail = typeof raw.contactEmail === "string" ? raw.contactEmail.trim().toLowerCase() : existing.contactEmail;
  if (contactEmail && !validateEmail(contactEmail)) {
    throw new AppError("Enter a valid public contact email.", 400);
  }

  const contactPhone = typeof raw.contactPhone === "string" ? raw.contactPhone.trim() : existing.contactPhone;
  if (contactPhone && (contactPhone.length > 30 || !/^[0-9+()\-.\s]+$/.test(contactPhone))) {
    throw new AppError("Enter a valid phone number.", 400);
  }

  let website = typeof raw.website === "string" ? raw.website.trim() : existing.website;
  if (website) {
    if (!/^https?:\/\//i.test(website)) website = `https://${website}`;
    if (website.length > 140 || /\s/.test(website)) {
      throw new AppError("Enter a valid website address.", 400);
    }
  }

  const bio = typeof raw.bio === "string" ? raw.bio.trim() : existing.bio;
  if (bio.length > 500) throw new AppError("Your public bio must be shorter than 500 characters.", 400);

  db.prepare(
    "UPDATE users SET org_name = ?, contact_email = ?, contact_phone = ?, website = ?, bio = ? WHERE id = ?",
  ).run(orgName, contactEmail, contactPhone, website, bio, userId);

  const updated = getOrganizerProfile(userId);
  if (!updated) throw new AppError("Account not found.", 404);
  return updated;
}

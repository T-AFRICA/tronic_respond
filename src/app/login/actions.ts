"use server";

import { redirect } from "next/navigation";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import { internalStaffEmail, normalizeUsername } from "@/lib/auth/username";

/** "sameer" → the auth email of the staff member with that username. */
async function emailForUsername(username: string): Promise<string> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const match = (data?.users ?? []).find(
    (u) => String(u.user_metadata?.username ?? "").toLowerCase() === username,
  );
  return match?.email ?? internalStaffEmail(username);
}

export async function login(formData: FormData) {
  const identifier = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");

  if (!identifier || !password) {
    redirect("/login?error=invalid");
  }

  // Staff may type their username instead of an email.
  const email = identifier.includes("@")
    ? identifier
    : await emailForUsername(normalizeUsername(identifier));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    redirect("/login?error=invalid");
  }

  // Only allow internal redirect targets
  const target = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  redirect(target);
}

export async function logout() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

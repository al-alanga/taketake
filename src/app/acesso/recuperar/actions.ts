"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requestPasswordResetAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    redirect("/acesso/recuperar?erro=email");
  }

  const supabase = await createClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://taketake-one.vercel.app";
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${appUrl}/auth/callback?next=/acesso/actualizar-palavra-passe`,
  });

  // Return the same confirmation regardless of account existence to reduce email enumeration.
  if (error) redirect("/acesso/recuperar?enviado=1");
  redirect("/acesso/recuperar?enviado=1");
}

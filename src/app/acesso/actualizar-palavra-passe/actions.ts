"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function updatePasswordAction(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "");
  if (password.length < 10 || password !== confirmation) {
    redirect("/acesso/actualizar-palavra-passe?erro=palavra-passe");
  }

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) redirect("/acesso?erro=confirmacao");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/acesso/actualizar-palavra-passe?erro=actualizar");
  redirect("/acesso/actualizar-palavra-passe?sucesso=1");
}

"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function safeNext(value: FormDataEntryValue | null) {
  const path = typeof value === "string" ? value : "/painel";
  return path.startsWith("/") && !path.startsWith("//") ? path : "/painel";
}

export async function signInAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));
  if (!email || !password) redirect("/acesso?erro=campos");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) redirect("/acesso?erro=credenciais");

  if (next.startsWith("/admin")) {
    const { data: admin } = await supabase.from("platform_admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
    if (!admin) {
      await supabase.auth.signOut();
      redirect("/admin/acesso?erro=sem-permissao");
    }
    redirect("/admin");
  }

  const { data: membership } = await supabase.from("memberships").select("tenant_id").eq("user_id", data.user.id).limit(1).maybeSingle();
  if (!membership) {
    await supabase.auth.signOut();
    redirect("/acesso?erro=sem-permissao");
  }
  redirect(next);
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/acesso");
}

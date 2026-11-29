import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\") || value.startsWith("/%5c") || value.startsWith("/%5C")) {
    return "/painel";
  }

  // Parse against a fixed same-origin base and verify the parsed origin.
  // URL parsing normalizes backslashes, so checking only startsWith("/") is unsafe.
  try {
    const appOrigin = process.env.NEXT_PUBLIC_APP_URL
      ? new URL(process.env.NEXT_PUBLIC_APP_URL).origin
      : "https://tekateka-bubble-shop.vercel.app";
    const target = new URL(value, appOrigin);
    if (target.origin !== appOrigin || !target.pathname.startsWith("/") || target.pathname.startsWith("//")) {
      return "/painel";
    }
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/painel";
  }
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  // Do not derive redirect origin from the incoming Host header.
  const appOrigin = process.env.NEXT_PUBLIC_APP_URL
    ? new URL(process.env.NEXT_PUBLIC_APP_URL).origin
    : "https://tekateka-bubble-shop.vercel.app";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(new URL(next, appOrigin));
      response.headers.set("Referrer-Policy", "no-referrer");
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
  }

  const response = NextResponse.redirect(new URL("/acesso?erro=confirmacao", appOrigin));
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

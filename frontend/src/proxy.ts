import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { addressFrom } from "@/lib/client-address";
import { publicEnv } from "@/lib/env";
import { createCounter } from "@/lib/flood";

// Requests in one minute: pages and forms from one address, then everybody's
// together, which still holds when the addresses are made up. A restaurant's
// Wi-Fi puts many people behind one address, so these are generous.
const allow = createCounter(60_000);
const limit = (name: string, usual: number) => Number(process.env[name]) || usual;
const PAGES = limit("REQUEST_LIMIT_PAGES", 600);
const FORMS = limit("REQUEST_LIMIT_FORMS", 90);
const EVERYONE = limit("REQUEST_LIMIT_TOTAL", 3000);

function tooMany(request: NextRequest): boolean {
  const address = addressFrom(request.headers);
  const form = request.method === "POST";
  // The address first: a refused one does not use up everybody's share.
  return !(allow(`${form ? "form" : "page"}:${address}`, form ? FORMS : PAGES) && allow("everyone", EVERYONE));
}

/**
 * Turns away floods of requests before they reach a page or the database. For
 * admin it also keeps the staff session fresh and sends signed-out visitors to
 * sign in; that is not the permission check, pages and actions do their own.
 */
export async function proxy(request: NextRequest) {
  if (tooMany(request)) {
    return new NextResponse("Too many requests. Please wait a minute and try again.", {
      status: 429,
      headers: { "Retry-After": "60", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const { pathname } = request.nextUrl;
  if (pathname !== "/admin" && !pathname.startsWith("/admin/")) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers ?? {})) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Renews an old session, and checks its signature here rather than asking Supabase.
  const signedIn = (await supabase.auth.getClaims()).data?.claims;

  if (!signedIn && request.nextUrl.pathname !== "/admin/login") {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  return response;
}

export const config = {
  // Everything but the built files and pictures, which cost little to send.
  matcher: ["/((?!_next/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|css|js|txt|xml|woff2)$).*)"],
};

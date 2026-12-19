import "server-only";

import { headers } from "next/headers";

import { addressFrom } from "@/lib/client-address";

export async function clientIp(): Promise<string> {
  return addressFrom(await headers());
}

/** The address people use to reach this site, for links sent out of it. */
export async function requestOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  const local = /^(localhost|127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(host);
  return `${list.get("x-forwarded-proto") ?? (local ? "http" : "https")}://${host}`;
}

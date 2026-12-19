/**
 * Who is asking. The first entry of x-forwarded-for is right on Vercel, which
 * writes it itself. Behind Cloudflare a caller can put anything there, so set
 * CLIENT_IP_HEADER=cf-connecting-ip to read the address Cloudflare saw.
 */
export function addressFrom(headers: Pick<Headers, "get">): string {
  const named = process.env.CLIENT_IP_HEADER;
  const value = named ? headers.get(named) : headers.get("x-forwarded-for")?.split(",")[0];
  return value?.trim() || headers.get("x-real-ip") || "unknown";
}

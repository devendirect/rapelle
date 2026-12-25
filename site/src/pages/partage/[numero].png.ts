// Image de partage d'un rappel (lib/partage.ts) : /partage/2026-12-0029.png
import type { APIRoute } from "astro";
import { urlVersNumero } from "../../lib/format.ts";
import { imagePartage } from "../../lib/partage.ts";

export const GET: APIRoute = async ({ params }) => {
  const segment = params.numero ?? "";
  if (!/^[\w-]{4,40}$/.test(segment)) return new Response(null, { status: 404 });
  const image = await imagePartage(urlVersNumero(segment));
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
  });
};

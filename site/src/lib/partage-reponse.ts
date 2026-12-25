// Réponse HTTP d'une image de partage : PNG gardé un jour par les navigateurs et les réseaux, ou 404.
export function reponsePng(image: Buffer | null): Response {
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
}

import { cardImage } from "../../../../../lib/og/cardImage";
import { CORE_CARDS, cardBySlug } from "../../../../../lib/atlas/shareData";

// A shared card's picture: /p/<slug>/image/wide (1200×630, for links) and /p/<slug>/image/square (1080×1080, for posts).
// Built ahead for each sector's national card and each US state's; any other card's on first request, then cached.
export const dynamicParams = true;
export function generateStaticParams() { return CORE_CARDS.flatMap((r) => [{ slug: r.slug, format: "wide" }, { slug: r.slug, format: "square" }]); }

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; format: string }> }) {
  const { slug, format } = await params;
  const s = cardBySlug(slug);
  if (!s || (format !== "wide" && format !== "square")) return new Response("Not found", { status: 404 });
  return cardImage(s, format);
}

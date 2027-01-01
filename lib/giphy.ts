export type Gif = { id: string; title: string; previewUrl: string; url: string; pageUrl: string };

const maximumQueryLength = 50;

/** An empty search lists trending GIFs. Only GIFs rated G are ever requested. */
export function giphyUrl(apiKey: string, query: string): string {
  const search = query.trim().slice(0, maximumQueryLength);
  const url = new URL(`https://api.giphy.com/v1/gifs/${search ? "search" : "trending"}`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("rating", "g");
  url.searchParams.set("limit", "24");
  if (search) url.searchParams.set("q", search);
  return url.href;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function giphyLink(value: unknown): string {
  if (typeof value !== "string" || !URL.canParse(value)) return "";
  const { protocol, hostname } = new URL(value);
  return protocol === "https:" && (hostname === "giphy.com" || hostname.endsWith(".giphy.com")) ? value : "";
}

export function parseGifs(body: unknown): Gif[] {
  const data = record(body).data;
  if (!Array.isArray(data)) return [];
  return data.flatMap((item): Gif[] => {
    const gif = record(item);
    const images = record(gif.images);
    const previewUrl = giphyLink(record(images.fixed_width).url);
    const url = giphyLink(record(images.downsized_medium).url) || previewUrl;
    if (typeof gif.id !== "string" || !previewUrl) return [];
    return [{
      id: gif.id,
      title: typeof gif.title === "string" && gif.title.trim() ? gif.title.trim() : "GIF",
      previewUrl,
      url,
      pageUrl: giphyLink(gif.url),
    }];
  });
}

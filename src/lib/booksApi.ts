import type { BookSearchResult } from '../types';

function normalizeHttps(url?: string): string | undefined {
  if (!url) return undefined;
  return url
    .replace(/^http:\/\//i, 'https://')
    .replace('&edge=curl', '')
    .replace('zoom=5', 'zoom=2');
}

interface GoogleBooksResponse {
  items?: Array<{
    id: string;
    volumeInfo?: {
      title?: string;
      authors?: string[];
      pageCount?: number;
      publishedDate?: string;
      imageLinks?: {
        thumbnail?: string;
        smallThumbnail?: string;
      };
    };
  }>;
}

interface OpenLibraryResponse {
  docs?: Array<{
    key?: string;
    title?: string;
    author_name?: string[];
    cover_i?: number;
    number_of_pages_median?: number;
    first_publish_year?: number;
  }>;
}

async function searchGoogleBooks(query: string, signal?: AbortSignal): Promise<BookSearchResult[]> {
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=8&printType=books`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as GoogleBooksResponse;
  if (!Array.isArray(data.items)) return [];

  return data.items
    .filter((item) => item.volumeInfo?.title)
    .map((item) => {
      const info = item.volumeInfo!;
      const rawCover = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
      return {
        key: `gb-${item.id}`,
        title: info.title!.trim(),
        author: info.authors?.join(', ') || 'Autor nieznany',
        coverUrl: normalizeHttps(rawCover),
        totalPages: typeof info.pageCount === 'number' && info.pageCount > 0 ? info.pageCount : undefined,
        publishedYear: info.publishedDate?.slice(0, 4),
        source: 'google' as const,
      };
    });
}

async function searchOpenLibrary(query: string, signal?: AbortSignal): Promise<BookSearchResult[]> {
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=8&fields=key,title,author_name,cover_i,number_of_pages_median,first_publish_year`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as OpenLibraryResponse;
  if (!Array.isArray(data.docs)) return [];

  return data.docs
    .filter((doc) => doc.title)
    .map((doc) => ({
      key: `ol-${doc.key ?? doc.title}`,
      title: doc.title!.trim(),
      author: doc.author_name?.slice(0, 2).join(', ') || 'Autor nieznany',
      coverUrl: doc.cover_i
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
        : undefined,
      totalPages:
        typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
          ? doc.number_of_pages_median
          : undefined,
      publishedYear: doc.first_publish_year ? String(doc.first_publish_year) : undefined,
      source: 'openlibrary' as const,
    }));
}

/**
 * Searches Google Books first and supplements with Open Library so Agata reliably gets
 * book cover portraits and metadata (including Polish titles).
 */
export async function searchBooks(query: string, signal?: AbortSignal): Promise<BookSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const [googleRes, openLibRes] = await Promise.allSettled([
    searchGoogleBooks(trimmed, signal),
    searchOpenLibrary(trimmed, signal),
  ]);

  const googleItems = googleRes.status === 'fulfilled' ? googleRes.value : [];
  const openLibItems = openLibRes.status === 'fulfilled' ? openLibRes.value : [];

  const combined: BookSearchResult[] = [];
  const seen = new Set<string>();

  // Prefer results that actually have a cover portrait
  const ordered = [...googleItems, ...openLibItems].sort((a, b) => {
    const aHasCover = a.coverUrl ? 1 : 0;
    const bHasCover = b.coverUrl ? 1 : 0;
    return bHasCover - aHasCover;
  });

  for (const item of ordered) {
    const sig = `${item.title.toLowerCase()}::${item.author.toLowerCase()}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    combined.push(item);
    if (combined.length >= 10) break;
  }

  return combined;
}

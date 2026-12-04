export interface SearchableCaseEntry<T = unknown> {
  id: string;
  caseNumberLabel: string;
  title: string;
  vehicleNumber: string;
  formattedPlate: string;
  carName: string;
  sellerName: string;
  buyerName: string;
  statusLabel: string;
  payload: T;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/**
 * Strips whitespace for plate-friendly normalization (e.g. "MH 12 AB 4589" -> "mh12ab4589").
 */
export function normalizeCompactQuery(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, "").trim();
}

/**
 * Computes a relevance score for a case entry against a search query.
 * Returns 0 when the entry does not match.
 */
export function scoreCaseMatch<T>(entry: SearchableCaseEntry<T>, rawQuery: string): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 1;

  const compactQuery = normalizeCompactQuery(query);
  const titleFull = `${entry.caseNumberLabel} ${entry.title}`.toLowerCase();
  const car = entry.carName.toLowerCase();
  const seller = entry.sellerName.toLowerCase();
  const buyer = entry.buyerName.toLowerCase();
  const plateFormatted = entry.formattedPlate.toLowerCase();
  const plateCompact = normalizeCompactQuery(entry.vehicleNumber || entry.formattedPlate);
  const status = entry.statusLabel.toLowerCase();

  let score = 0;

  if (plateCompact.startsWith(compactQuery) || plateFormatted.startsWith(query)) {
    score += 120;
  } else if (plateCompact.includes(compactQuery) || plateFormatted.includes(query)) {
    score += 90;
  }

  if (titleFull.startsWith(query) || entry.title.toLowerCase().startsWith(query)) {
    score += 100;
  } else if (titleFull.includes(query)) {
    score += 75;
  }

  if (car.startsWith(query)) {
    score += 95;
  } else if (car.includes(query)) {
    score += 70;
  }

  if (seller.startsWith(query) || buyer.startsWith(query)) {
    score += 85;
  } else if (seller.includes(query) || buyer.includes(query)) {
    score += 65;
  }

  if (status.includes(query)) {
    score += 40;
  }

  // Multi-word AND matching across combined searchable text (e.g. "rohan i20")
  if (score === 0 && query.includes(" ")) {
    const tokens = query.split(/\s+/).filter(Boolean);
    const haystack = `${titleFull} ${car} ${seller} ${buyer} ${plateFormatted} ${plateCompact} ${status}`;
    if (tokens.length > 1 && tokens.every((tok) => haystack.includes(tok))) {
      score += 55;
    }
  }

  return score;
}

/**
 * Filters deal cases in real time as the user types.
 * Preserves original order when query is empty, otherwise sorts by match relevance.
 */
export function filterDealCases<T>(
  entries: readonly SearchableCaseEntry<T>[],
  rawQuery: string
): SearchableCaseEntry<T>[] {
  const query = rawQuery.trim();
  if (!query) return [...entries];

  const scored: Array<{ entry: SearchableCaseEntry<T>; score: number; index: number }> = [];
  for (let i = 0; i < entries.length; i += 1) {
    const score = scoreCaseMatch(entries[i], query);
    if (score > 0) {
      scored.push({ entry: entries[i], score, index: i });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((item) => item.entry);
}

/**
 * Returns up to `limit` (default 5) instant autocomplete suggestions.
 */
export function getAutoSuggestMatches<T>(
  entries: readonly SearchableCaseEntry<T>[],
  rawQuery: string,
  limit = 5
): SearchableCaseEntry<T>[] {
  if (!rawQuery.trim()) return [];
  return filterDealCases(entries, rawQuery).slice(0, Math.max(1, limit));
}

/**
 * Splits `text` into safe highlight segments for matched substrings (no HTML injection).
 * Also matches space-stripped queries against spaced Indian registration plates (e.g. "mh12" -> "MH 12").
 */
export function splitHighlightSegments(text: string, rawQuery: string): HighlightSegment[] {
  if (!text) return [];
  const query = rawQuery.trim();
  if (!query) return [{ text, match: false }];

  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const directIdx = lowerText.indexOf(lowerQuery);

  if (directIdx !== -1) {
    const segments: HighlightSegment[] = [];
    if (directIdx > 0) {
      segments.push({ text: text.slice(0, directIdx), match: false });
    }
    segments.push({
      text: text.slice(directIdx, directIdx + query.length),
      match: true,
    });
    if (directIdx + query.length < text.length) {
      segments.push({ text: text.slice(directIdx + query.length), match: false });
    }
    return segments;
  }

  // Space-insensitive fallback (e.g. searching "mh12" against "MH 12 AB 4589")
  const compactQuery = normalizeCompactQuery(query);
  if (!compactQuery) return [{ text, match: false }];

  const nonSpaceChars: string[] = [];
  const originalIndices: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    if (!/\s/.test(text[i])) {
      nonSpaceChars.push(text[i].toLowerCase());
      originalIndices.push(i);
    }
  }

  const compactText = nonSpaceChars.join("");
  const compactIdx = compactText.indexOf(compactQuery);
  if (compactIdx === -1) {
    return [{ text, match: false }];
  }

  const startOriginal = originalIndices[compactIdx];
  const endOriginal = originalIndices[compactIdx + compactQuery.length - 1] + 1;

  const segments: HighlightSegment[] = [];
  if (startOriginal > 0) {
    segments.push({ text: text.slice(0, startOriginal), match: false });
  }
  segments.push({ text: text.slice(startOriginal, endOriginal), match: true });
  if (endOriginal < text.length) {
    segments.push({ text: text.slice(endOriginal), match: false });
  }
  return segments;
}

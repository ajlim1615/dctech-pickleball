export type DescriptionBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

export interface ParsedSessionDescription {
  blocks: DescriptionBlock[];
  sponsor: string | null;
}

const BULLET_PREFIX_REGEX = /^(?:[-•*]|\d+\.)\s+/;
const SPONSOR_SENTENCE_REGEX = /(?:^|[\s\n])Sponsored\s+by\s+([^\n]+?)\s*$/i;

/**
 * Splits a clean session description into readable paragraphs, bullet lists,
 * and an optional trailing "Sponsored by ..." attribution.
 */
export function parseSessionDescription(raw?: string | null): ParsedSessionDescription {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { blocks: [], sponsor: null };

  let sponsor: string | null = null;
  const lines = trimmed.split(/\r?\n/);
  const cleanedLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      cleanedLines.push("");
      continue;
    }

    // Check if the line itself (possibly with a bullet prefix) is a standalone sponsor line
    const withoutBullet = line.replace(BULLET_PREFIX_REGEX, "").trim();
    const standaloneSponsor = /^Sponsored\s+by\s+(.+)$/i.exec(withoutBullet);
    if (standaloneSponsor && !sponsor) {
      sponsor = standaloneSponsor[1].trim();
      continue;
    }

    // Check for a trailing "Sponsored by ..." sentence at the end of a paragraph
    const trailingSponsor = SPONSOR_SENTENCE_REGEX.exec(line);
    if (trailingSponsor && !sponsor) {
      sponsor = trailingSponsor[1].trim();
      const rest = line.slice(0, trailingSponsor.index).trim();
      if (rest) cleanedLines.push(rest);
      continue;
    }

    cleanedLines.push(line);
  }

  const blocks: DescriptionBlock[] = [];
  let currentList: string[] = [];

  function flushList() {
    if (currentList.length > 0) {
      blocks.push({ type: "list", items: currentList });
      currentList = [];
    }
  }

  for (const line of cleanedLines) {
    if (!line) {
      flushList();
      continue;
    }
    if (BULLET_PREFIX_REGEX.test(line)) {
      currentList.push(line.replace(BULLET_PREFIX_REGEX, "").trim());
    } else {
      flushList();
      blocks.push({ type: "paragraph", text: line });
    }
  }
  flushList();

  return { blocks, sponsor };
}

/**
 * Configurable abusive-language and harassment filter for Course Community Chat.
 * Uses token-level normalization + strict word boundaries so legitimate technical
 * and educational terms (e.g. "class", "kill process", "shell", "abort") pass cleanly.
 */

export const PROHIBITED_TERMS: readonly string[] = [
  'fuck',
  'fucking',
  'fucker',
  'shit',
  'bullshit',
  'bitch',
  'asshole',
  'bastard',
  'dickhead',
  'motherfucker',
  'cunt',
  'slut',
  'whore',
  'retard',
  'retarded',
  'faggot',
  'nigger',
  'chutiya',
  'madarchod',
  'behenchod',
  'bhosdike',
  'harami',
  'kamina',
];

const LEET_MAP: Record<string, string> = {
  '@': 'a',
  '4': 'a',
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '3': 'e',
  '$': 's',
  '5': 's',
  '7': 't',
};

function stripZeroWidth(text: string): string {
  return text.replace(/[\u200B-\u200D\uFEFF]/g, '');
}

function normalizeToken(token: string): string {
  const lower = token.toLowerCase();
  let mapped = '';
  for (const ch of lower) {
    mapped += LEET_MAP[ch] ?? ch;
  }
  // Collapse excessive repeated characters (>2) like "shiiiit" -> "shiit" or "fuuuck" -> "fuuck"
  // Keep clean double letters while also offering single-collapsed variant
  return mapped.replace(/[^a-z]/g, '');
}

function collapseRepeats(word: string): string {
  return word.replace(/(.)\1+/g, '$1');
}

const TERM_SET = new Set(PROHIBITED_TERMS.map((t) => t.toLowerCase()));
const COLLAPSED_TERM_MAP = new Map<string, string>(
  PROHIBITED_TERMS.map((t) => [collapseRepeats(t.toLowerCase()), t])
);

export interface ModerationCheckResult {
  flagged: boolean;
  matchedTerms: string[];
}

export function detectProhibitedLanguage(
  ...inputs: Array<string | null | undefined>
): ModerationCheckResult {
  const combined = inputs
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map(stripZeroWidth)
    .join(' ');

  if (!combined) {
    return { flagged: false, matchedTerms: [] };
  }

  // Extract word-like tokens separated by whitespace or punctuation
  const rawTokens = combined.split(/[\s,.;:!?()[\]{}"'`~\\/|_+\-=*<>]+/);
  const matched = new Set<string>();

  for (const raw of rawTokens) {
    if (!raw) continue;
    const normalized = normalizeToken(raw);
    if (!normalized) continue;

    if (TERM_SET.has(normalized)) {
      matched.add(normalized);
      continue;
    }

    const collapsed = collapseRepeats(normalized);
    const canonical = COLLAPSED_TERM_MAP.get(collapsed);
    if (canonical && normalized.length >= canonical.length) {
      matched.add(canonical);
    }
  }

  return {
    flagged: matched.size > 0,
    matchedTerms: Array.from(matched),
  };
}

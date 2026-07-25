/**
 * Transcript-grounding heuristics (design/AI-QUALITY.md §4.3, ported verbatim).
 *
 * G-1 (hard, O-7): the quoted evidence must actually appear in the transcript.
 * G-2 (soft, O-8): the finding's own prose must overlap the transcript vocabulary.
 */

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const STOPWORDS = new Set([
  "the", "and", "that", "this", "with", "from", "have", "has", "had", "was", "were", "are", "been", "being",
  "there", "their", "them", "then", "they", "what", "when", "which", "while", "would", "could", "should",
  "into", "over", "under", "about", "after", "before", "also", "just", "like", "some", "more", "most",
  "very", "much", "need", "needs", "needed", "found", "looked", "still", "only", "other", "than", "them",
]);

const contentWords = (s: string) =>
  norm(s)
    .split(" ")
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));

/** G-1 (hard): the quoted evidence must actually appear in the transcript. */
export const isEvidenceGrounded = (evidence: string, transcript: string) =>
  norm(transcript).includes(norm(evidence));

/** G-2 (soft): the finding's own prose must overlap the transcript vocabulary. */
export const isDescriptionGrounded = (description: string, transcript: string) => {
  const t = new Set(contentWords(transcript));
  const words = contentWords(description);
  if (words.length === 0) return false;
  const hits = words.filter((w) => t.has(w)).length;
  return hits >= 1 && hits / words.length >= 0.3;
};

export { norm, contentWords };

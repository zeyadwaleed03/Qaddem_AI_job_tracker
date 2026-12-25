import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { matchResultSchema, type MatchResult } from "@qaddem/contracts";

export const matchModel = "fake-deterministic-coach-v1";
export const matchPromptVersion = "match-v1";

export interface MatchCoachInput {
  cvText: string;
  postingText: string;
}

export abstract class CoachClient {
  abstract analyze(input: MatchCoachInput): Promise<MatchResult>;
}

export function matchInputHash(
  cvText: string,
  postingText: string,
  model = matchModel,
  promptVersion = matchPromptVersion,
) {
  return createHash("sha256")
    .update(cvText).update("\0")
    .update(postingText).update("\0")
    .update(model).update("\0")
    .update(promptVersion)
    .digest("hex");
}

const tokenPattern = /[\p{L}\p{N}][\p{L}\p{N}+#._-]*/gu;
const maxTokens = 20_000;
const stopWords = new Set([
  "the", "and", "for", "with", "from", "that", "this", "you", "your", "are", "was", "were",
  "have", "has", "had", "will", "would", "can", "could", "not", "but", "our", "their", "they",
  "them", "who", "what", "when", "where", "why", "how", "all", "any", "into", "about", "over",
  "under", "more", "most", "also", "than", "then", "there", "here", "been", "being", "its",
  "a", "an", "to", "of", "in", "on", "at", "as", "by", "or", "is", "be", "we", "us", "i",
  "me", "my", "he", "she", "his", "her", "it", "if", "do", "does", "did", "so", "up", "out",
  "no", "yes", "per", "via", "role", "job", "work", "working", "experience", "years", "year",
  "skills", "skill", "requirements", "responsibilities", "candidate", "team", "company", "using",
  "use", "used", "new", "including", "include", "etc",
  "في", "من", "على", "إلى", "الى", "عن", "مع", "هذا", "هذه", "ذلك", "التي", "الذي", "الذين",
  "كما", "أو", "او", "ثم", "قد", "كان", "كانت", "يكون", "تكون", "هو", "هي", "هم", "نحن", "أنا",
  "انا", "لا", "ما", "لم", "لن", "إن", "ان", "أن", "كل", "بعد", "قبل", "بين", "حتى", "حيث",
  "عند", "لدى", "خلال", "دون", "غير", "سنة", "سنوات", "خبرة", "العمل", "وظيفة", "مهارات",
  "مطلوب", "المطلوب", "المسؤوليات", "الشركة", "الفريق",
]);

function normalize(text: string) {
  return text.normalize("NFKC").replace(/[\u064B-\u065F\u0670]/g, "").toLowerCase();
}

function tokenCounts(text: string) {
  const counts = new Map<string, number>();
  for (const raw of (normalize(text).match(tokenPattern) ?? []).slice(0, maxTokens)) {
    const token = raw.replace(/[._-]+$/g, "");
    if (token.length < 3 || token.length > 48 || stopWords.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

function sentences(text: string) {
  const result: string[] = [];
  const add = (value: string) => {
    const sentence = value.replace(/\s+/g, " ").trim();
    if (!sentence) return;
    const quote = sentence.length > 360 ? sentence.slice(0, 360).trimEnd() : sentence;
    if (!result.includes(quote)) result.push(quote);
  };
  for (const part of text.split(/[\n\r.!?؟。]+/)) {
    if (result.length >= 40) break;
    if (part.replace(/\s+/g, " ").trim().length >= 12) add(part);
  }
  if (!result.length) {
    for (const part of text.split(/[\n\r.!?؟。]+/)) {
      if (result.length >= 40) break;
      add(part);
    }
  }
  return result;
}

@Injectable()
export class FakeCoachClient extends CoachClient {
  async analyze(input: MatchCoachInput): Promise<MatchResult> {
    const cvCounts = tokenCounts(input.cvText);
    const postingCounts = tokenCounts(input.postingText);
    const ranked = [...postingCounts.entries()]
      .sort(([leftTerm, leftCount], [rightTerm, rightCount]) =>
        rightCount - leftCount || (leftTerm < rightTerm ? -1 : leftTerm > rightTerm ? 1 : 0))
      .slice(0, 12);
    const focus = ranked.slice(0, 8).map(([term]) => term);
    const matched = ranked.filter(([term]) => cvCounts.has(term)).map(([term]) => term);
    const missing = ranked.filter(([term]) => !cvCounts.has(term)).map(([term]) => term);
    const score = ranked.length ? Math.round(100 * matched.length / ranked.length) : 0;
    // Keep result values language-neutral so the EN/AR UI controls the wording.
    const strengths = matched.slice(0, 6);
    const missingSkills = missing.slice(0, 6);

    const cvSentences = sentences(input.cvText);
    const postingSentences = sentences(input.postingText);
    const evidence: MatchResult["evidence"] = [];
    const seen = new Set<string>();
    const addEvidence = (source: "CV" | "POSTING", quote: string | undefined) => {
      if (!quote || evidence.length >= 6) return;
      const key = source + "\0" + quote;
      if (seen.has(key)) return;
      seen.add(key);
      evidence.push({ source, quote });
    };
    for (const term of matched) {
      const line = cvSentences.find(sentence => normalize(sentence).includes(term));
      if (line) addEvidence("CV", line);
      if (evidence.filter(item => item.source === "CV").length >= 2) break;
    }
    for (const term of [...missing, ...focus]) {
      const line = postingSentences.find(sentence => normalize(sentence).includes(term));
      if (line) addEvidence("POSTING", line);
      if (evidence.filter(item => item.source === "POSTING").length >= 2) break;
    }
    if (!evidence.some(item => item.source === "CV")) addEvidence("CV", cvSentences[0]);
    if (!evidence.some(item => item.source === "POSTING")) addEvidence("POSTING", postingSentences[0]);

    return matchResultSchema.parse({
      score,
      strengths,
      missingSkills,
      keywords: focus,
      evidence,
    });
  }
}

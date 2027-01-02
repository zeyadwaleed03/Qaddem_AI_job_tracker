import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { matchResultSchema, type MatchFailure, type MatchLanguage, type MatchMode, type MatchResult } from "@qaddem/contracts";

export const matchModel = "fake-deterministic-coach-v1";
export const matchPromptVersion = "match-v1";
export const keywordModel = "keyword-overlap-v1";
export const offlineModel = "qwen3-1.7b-q4-k-m-daeb8e2";

export interface MatchCoachInput {
  cvText: string;
  postingText: string;
  language?: MatchLanguage;
}

export class MatchProcessingError extends Error {
  constructor(readonly failure: MatchFailure) {
    super(failure);
  }
}

export function matchEngine(mode: MatchMode) {
  switch (mode) {
    case "OFFLINE": return { model: offlineModel, promptVersion: "offline-match-v1" };
    case "KEYWORDS": return { model: keywordModel, promptVersion: "keyword-match-v1" };
    case "SIMULATION": return { model: matchModel, promptVersion: matchPromptVersion };
  }
}

export function isMatchRetryable(failure: MatchFailure | null) {
  return failure !== "INVALID_RESULT" && failure !== "INPUT_UNAVAILABLE";
}

export function matchInputHash(
  cvText: string,
  postingText: string,
  model = matchModel,
  promptVersion = matchPromptVersion,
  mode: MatchMode = "SIMULATION",
  language: MatchLanguage | null = null,
) {
  const hash = createHash("sha256")
    .update(cvText).update("\0")
    .update(postingText).update("\0")
    .update(model).update("\0")
    .update(promptVersion);
  // Preserve the identity of previously saved simulations.
  if (mode !== "SIMULATION") hash.update("\0").update(mode).update("\0").update(language ?? "");
  return hash.digest("hex");
}

const tokenPattern = /[\p{L}\p{N}][\p{L}\p{N}\p{M}+#._-]*/gu;
const maxTokens = 20_000;
const postingBoilerplate = new Set([
  "need", "looking", "seeking", "preferred", "essential", "apply", "run", "operate", "verify",
  "نبحث", "إدارة", "تشغيل", "متابعة", "يشترط",
]);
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

export function normalizeMatchText(text: string) {
  return text.normalize("NFKC").replace(/[\u064B-\u065F\u0670]/g, "").toLowerCase();
}

export function describeMatchTerm(term: string, found: boolean, language?: MatchLanguage) {
  if (language === "ar") return found ? `تتضمن السيرة الذاتية «${term}».` : `لم يظهر «${term}» في نص السيرة الذاتية.`;
  if (language === "en") return found ? `The CV contains “${term}”.` : `No exact match for “${term}” in the CV.`;
  return term;
}

export function postingSkillCandidates(text: string): string[] {
  const candidates = new Map<string, { term: string; named: boolean }>();
  for (const match of text.matchAll(tokenPattern)) {
    const term = match[0].replace(/[._-]+$/g, "");
    const key = normalizeMatchText(term);
    if (term.length < 2 || term.length > 48 || !/\p{L}/u.test(term) || stopWords.has(key) || postingBoilerplate.has(key)) continue;
    const preceding = text.slice(Math.max(0, match.index - 4), match.index);
    const named = /[A-Z]/.test(term.slice(1)) || /[+#.\d]/.test(term) ||
      (/^[A-Z]/.test(term) && preceding.trim() !== "" && !/[.!?\r\n]\s*$/u.test(preceding));
    if (!candidates.has(key) || (named && !candidates.get(key)?.named)) candidates.set(key, { term, named });
  }
  return [...candidates.values()].sort((a, b) => Number(b.named) - Number(a.named)).slice(0, 40).map(entry => entry.term);
}

function tokenCounts(text: string) {
  const counts = new Map<string, number>();
  for (const raw of (normalizeMatchText(text).match(tokenPattern) ?? []).slice(0, maxTokens)) {
    const token = raw.replace(/[._-]+$/g, "");
    if (token.length < 3 || token.length > 48 || stopWords.has(token)) continue;
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return counts;
}

function evidenceQuote(text: string, term?: string): string | undefined {
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (!term) return line.trim().slice(0, 360).trimEnd();
    for (const token of line.matchAll(tokenPattern)) {
      if (normalizeMatchText(token[0]).replace(/[._-]+$/g, "") !== term) continue;
      const start = Math.max(0, token.index - 100);
      return line.slice(start, start + 360).trim();
    }
  }
  return undefined;
}

@Injectable()
export class KeywordCoachClient {
  async analyze(input: MatchCoachInput): Promise<MatchResult> {
    const cvCounts = tokenCounts(input.cvText);
    const postingCounts = tokenCounts(input.postingText);
    const ranked = [...postingCounts.entries()]
      .filter(([term]) => !input.language || !postingBoilerplate.has(term))
      .sort(([leftTerm, leftCount], [rightTerm, rightCount]) =>
        rightCount - leftCount || (leftTerm < rightTerm ? -1 : leftTerm > rightTerm ? 1 : 0))
      .slice(0, 12);
    const focus = ranked.slice(0, 8).map(([term]) => term);
    const matched = ranked.filter(([term]) => cvCounts.has(term)).map(([term]) => term);
    const missing = ranked.filter(([term]) => !cvCounts.has(term)).map(([term]) => term);
    const score = ranked.length ? Math.round(100 * matched.length / ranked.length) : 0;
    const strengths = matched.slice(0, 6).map(term => describeMatchTerm(term, true, input.language));
    const missingSkills = missing.slice(0, 6).map(term => describeMatchTerm(term, false, input.language));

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
      const line = evidenceQuote(input.cvText, term);
      if (line) addEvidence("CV", line);
      if (evidence.filter(item => item.source === "CV").length >= 2) break;
    }
    for (const term of [...missing, ...focus]) {
      const line = evidenceQuote(input.postingText, term);
      if (line) addEvidence("POSTING", line);
      if (evidence.filter(item => item.source === "POSTING").length >= 2) break;
    }
    if (!evidence.some(item => item.source === "CV")) addEvidence("CV", evidenceQuote(input.cvText));
    if (!evidence.some(item => item.source === "POSTING")) addEvidence("POSTING", evidenceQuote(input.postingText));

    return matchResultSchema.parse({
      score,
      strengths,
      missingSkills,
      keywords: focus,
      evidence,
    });
  }
}

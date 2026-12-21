export const features = ["applications", "documents", "ai-coach", "discovery", "notifications"] as const;
export type Feature = typeof features[number];

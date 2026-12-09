// Topics a reader can follow. "Breaking" is the default. Keep in step with the
// category names in src/lib/categoryMeta.ts.
export const PUSH_TOPICS = ['Breaking', 'Manhyia', 'Politics', 'Business', 'Sports', 'Entertainment', 'Technology', 'Lifestyle', 'International'] as const;
export type PushTopic = typeof PUSH_TOPICS[number];

// Hard limit per subscriber, enforced on the server (not just the UI).
export const MAX_ALERTS_PER_DAY = 2;

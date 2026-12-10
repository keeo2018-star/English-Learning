import type { VocabularyDetails } from './vocabulary-details';
import type { ReviewState } from "./review";
export type LearningItem = {
  id: string;
  collection_id?: string | null;
  item_type?: "word" | "expression" | null;
  word: string;
  meaning: string;
  example: string;
  personal_note?: string | null;
  learning_details?: VocabularyDetails | null;
  example_source?:"ai"|"dictionary"|"personal"|null;
  due_at: string;
  interval_days: number;
  created_at?: string;
  review_state?: ReviewState | null;
};
export const DEMO_STORAGE_KEY = "wordbook-demo-v1";

export function itemType(item: Pick<LearningItem, "word" | "item_type">): "word" | "expression" {
  return item.item_type ?? (/\s/u.test(item.word.trim()) || /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(item.word) && /[。！？!?]/u.test(item.word) ? "expression" : "word");
}

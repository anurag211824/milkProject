export type MilkChoice = "milk" | "none" | "later";

export interface MilkDraft {
  choice: MilkChoice;
  quantity: number;
  reason: string;
}

export const NO_MILK_REASONS = ["Dry period", "Cow unwell", "Calf fed", "Not milked"] as const;

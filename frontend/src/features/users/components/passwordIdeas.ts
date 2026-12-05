const WORDS = ["Gauri", "Tulsi", "Ganga", "Kamal", "Moti", "Amla", "Neem", "Lassi", "Chandan", "Kesar"] as const;

/** An easy-to-say starter password such as "Tulsi4821" (meets the 8-char, letter + number rule). */
export function suggestPassword(): string {
  const values = crypto.getRandomValues(new Uint32Array(2));
  const word = WORDS[(values[0] ?? 0) % WORDS.length] ?? "Gauri";
  const digits = String((values[1] ?? 0) % 10_000).padStart(4, "0");
  return `${word}${digits}`;
}

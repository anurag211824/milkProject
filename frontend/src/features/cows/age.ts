/** "4 yrs 2 mos" from a birth date. */
export function ageFrom(dateOfBirth: string, today: string): string {
  const [by = 0, bm = 0] = dateOfBirth.split("-").map(Number);
  const [ty = 0, tm = 0] = today.split("-").map(Number);
  const months = (ty - by) * 12 + (tm - bm);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return years > 0 ? `${years} yr${years === 1 ? "" : "s"}${rest ? ` ${rest} mo` : ""}` : `${rest} mo`;
}

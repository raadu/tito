/** "Abdul Basit" -> "AB", "Cher" -> "C". Used for avatars. */
export function initials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Lowercase, single spaces: "  ID   EMP-009 " -> "id emp-009". */
function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Search rule shared by the board and the stats table. Matches part of the name or the ID,
 * written with or without the "ID" prefix: "abdul", "EMP-009", "ID EMP-009" all work.
 */
export function matchesPerson(query: string, fullName: string, employeeCode: string): boolean {
  const q = normalize(query);
  return !q || normalize(`${fullName} id ${employeeCode}`).includes(q);
}

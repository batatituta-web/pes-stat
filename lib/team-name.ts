export function normalizeTeamDisplayName(name: string): string {
  return /^racing\s+club$/i.test(name.trim()) ? 'Racing' : name
}

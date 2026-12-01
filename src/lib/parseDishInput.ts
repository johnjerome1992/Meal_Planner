export function parseDishInput(input: string): string[] {
  const seen = new Set<string>()
  const names: string[] = []

  for (const part of input.split('+')) {
    const name = part.trim().replace(/\s+/g, ' ')
    const normalizedName = name.toLowerCase()
    if (!name || seen.has(normalizedName)) {
      continue
    }

    seen.add(normalizedName)
    names.push(name)
    if (names.length === 10) {
      break
    }
  }

  return names
}

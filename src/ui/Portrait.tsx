// Small round card-art portraits for Players who have one (files in src/assets/portraits).
// Bundled with the app, so they work offline and nothing is loaded from anywhere else.

const files = import.meta.glob('../assets/portraits/*.{png,jpg,jpeg,webp}', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>

const slug = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const byName: Record<string, string> = {}
for (const [path, url] of Object.entries(files)) {
  byName[slug(path.split('/').pop()!.replace(/\.[^.]+$/, ''))] = url
}

export const portraitFor = (name: string): string | undefined => byName[slug(name)]

export function Portrait({ name, size = 40, color }: { name: string; size?: number; color?: string }) {
  const url = portraitFor(name)
  if (!url) return null
  return (
    <img
      className="portrait" src={url} alt="" width={size} height={size} loading="lazy" decoding="async"
      style={color ? { borderColor: color } : undefined}
    />
  )
}

export function parseHash(hash: string) {
  const m = hash.match(/^#\/audit\/(.+)$/)
  return m ? { view: 'audit' as const, id: m[1] } : { view: 'chat' as const, id: hash.slice(1) }
}

/** What folding needs to know of a poster. */
interface Foldable {
  key: string
  /** The poster this one is a version of. */
  of?: string
}

/**
 * Posters with the versions of each one together: the poster itself first when it is there, then its versions in
 * their order. A fold stands where its first poster stood.
 */
export function foldVersions<T extends Foldable>(posters: readonly T[]): [T, ...T[]][] {
  const folds = new Map<string, [T, ...T[]]>()
  for (const poster of posters) {
    const fold = folds.get(poster.of ?? poster.key)
    if (!fold) folds.set(poster.of ?? poster.key, [poster])
    else if (poster.of) fold.push(poster)
    else fold.unshift(poster)
  }
  const place = new Map(posters.map(({ key }, at) => [key, at]))
  return [...folds.values()].sort(([a], [b]) => place.get(a.key)! - place.get(b.key)!)
}

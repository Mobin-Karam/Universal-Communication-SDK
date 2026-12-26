export type Feature = { id: string; requires: readonly string[] };
export function createFeatureRegistry(
  features: readonly Feature[],
  installed: readonly string[],
  flags: Readonly<Record<string, boolean>>,
) {
  const byId = new Map(features.map((feature) => [feature.id, feature]));
  if (byId.size !== features.length) throw new Error("duplicate_feature");
  const visiting = new Set<string>(),
    visited = new Set<string>();
  function validate(id: string) {
    const feature = byId.get(id);
    if (!feature) throw new Error(`unknown_feature:${id}`);
    if (visiting.has(id)) throw new Error(`feature_cycle:${id}`);
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of feature.requires) validate(dependency);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of byId.keys()) validate(id);
  const selected = new Set(installed);
  for (const id of selected) {
    const feature = byId.get(id);
    if (!feature) throw new Error(`unknown_feature:${id}`);
    for (const dependency of feature.requires)
      if (!selected.has(dependency))
        throw new Error(`missing_dependency:${id}:${dependency}`);
  }
  function enabled(id: string): boolean {
    const feature = byId.get(id);
    if (!feature || !selected.has(id) || !flags[id]) return false;
    return feature.requires.every(enabled);
  }
  return { enabled, installed: (id: string) => selected.has(id) };
}

// Allowlist-håndhævelse: en fil/mappe er kun tilladt hvis den ER en tilladt
// mappe eller ligger (vilkårligt dybt) under én. Afhængigheder injiceres, så
// logikken kan testes uden netværk.

/**
 * @param {string} id
 * @param {Set<string>} allowedSet  id'er på de tilladte rod-mapper
 * @param {(id:string)=>Promise<string[]>} fetchParents  direkte parents for et id ([] hvis ingen)
 * @param {Map<string,string[]>} [cache]
 * @returns {Promise<boolean>}
 */
export async function isUnder(id, allowedSet, fetchParents, cache = new Map()) {
  const seen = new Set();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop();
    if (allowedSet.has(cur)) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    let parents = cache.get(cur);
    if (parents === undefined) {
      parents = await fetchParents(cur);
      cache.set(cur, parents);
    }
    for (const p of parents) if (!seen.has(p)) stack.push(p);
  }
  return false;
}

/**
 * Bygger en læsbar sti ved at gå opad gennem parents (første parent-gren).
 * @param {string} id
 * @param {string} name
 * @param {(id:string)=>Promise<{name:string,parents?:string[]}|null>} fetchMeta
 * @returns {Promise<string>}
 */
export async function buildPath(id, name, fetchMeta) {
  const parts = [name];
  const seen = new Set([id]);
  const first = await fetchMeta(id);
  let parents = first?.parents ?? [];
  let guard = 0;
  while (parents.length && guard++ < 50) {
    const pid = parents[0];
    if (seen.has(pid)) break;
    seen.add(pid);
    const pm = await fetchMeta(pid);
    if (!pm) break;
    parts.unshift(pm.name);
    parents = pm.parents ?? [];
  }
  return '/' + parts.join('/');
}

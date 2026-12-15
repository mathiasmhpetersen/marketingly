// Filnavn-versionering. Overskriver ALDRIG: ved konflikt tilføjes _v2, _v3 ...

export function splitName(name) {
  const i = name.lastIndexOf('.');
  // i <= 0 dækker både "ingen extension" og dotfiles som ".env"
  if (i <= 0) return { base: name, ext: '' };
  return { base: name.slice(0, i), ext: name.slice(i) };
}

/**
 * @param {string} name  ønsket filnavn
 * @param {(candidate:string)=>boolean} exists  returnerer true hvis navnet allerede findes i mappen
 * @returns {string} et navn der IKKE findes i forvejen
 */
export function versionedName(name, exists) {
  if (!exists(name)) return name;
  const { base, ext } = splitName(name);
  for (let v = 2; v < 1000; v++) {
    const candidate = `${base}_v${v}${ext}`;
    if (!exists(candidate)) return candidate;
  }
  throw new Error('For mange versioner af samme filnavn');
}

export function clonePlain(value) {
  if (value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((entry) => clonePlain(entry));
  const out = {};
  for (const [key, entry] of Object.entries(value)) out[key] = clonePlain(entry);
  return out;
}

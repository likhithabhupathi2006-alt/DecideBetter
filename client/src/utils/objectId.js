// Generates a MongoDB-compatible 24-character hex id, so new options and criteria
// can be rated before they are saved (ratings point at criterion ids).
export function newId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

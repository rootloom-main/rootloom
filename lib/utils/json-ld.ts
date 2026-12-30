// A JSON-LD script is still parsed as raw HTML before the JSON parser runs.
export function serializeJsonLd(value: object): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

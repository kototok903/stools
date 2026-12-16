/** Finds every object in the JSON inside a page's scripts. Skips scripts that don't mention `text`, because pages are big. */
export function* findObjects(html: string, text: string): Generator<object> {
  for (const [, json] of html.matchAll(/<script\b[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) {
    if (!json?.includes(text)) continue;
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      continue;
    }
    yield* objectsIn(data);
  }
}

function* objectsIn(value: unknown): Generator<object> {
  if (typeof value !== "object" || value === null) return;
  if (!Array.isArray(value)) yield value;
  for (const child of Object.values(value)) yield* objectsIn(child);
}

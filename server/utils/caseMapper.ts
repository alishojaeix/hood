/**
 * Converts a snake_case string to camelCase.
 * e.g. "price_cents" → "priceCents", "created_at" → "createdAt"
 */
export function toCamelCase(str: string): string {
  return str.replace(/[_-\s](.)/g, (_match, char) => char.toUpperCase());
}

/**
 * Recursively converts all snake_case keys in an object (or array of objects)
 * to camelCase. Preserves values as-is.
 *
 * This is used to map PostgreSQL query results (which use snake_case column
 * names) to TypeScript interfaces (which use camelCase field names) without
 * modifying database column names.
 */
export function toCamelCaseObject<T = any>(value: unknown): T {
  if (Array.isArray(value)) {
    return value.map((item) => toCamelCaseObject(item)) as T;
  }

  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      result[toCamelCase(key)] = toCamelCaseObject(val);
    }
    return result as T;
  }

  return value as T;
}

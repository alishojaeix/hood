/**
 * Converts a snake_case string to camelCase.
 * e.g. "price_cents" → "priceCents", "created_at" → "createdAt"
 */
export function toCamelCase(str: string): string {
  return str.replace(/[_-\s](.)/g, (_match, char) => char.toUpperCase());
}

/**
 * Converts a camelCase (or PascalCase) string to snake_case.
 * Already snake_case strings are preserved.
 * e.g. "priceCents" → "price_cents", "createdAt" → "created_at"
 */
export function toSnakeCase(str: string): string {
  return str
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[-\s]+/g, '_')
    .toLowerCase();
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

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      result[toCamelCase(key)] = toCamelCaseObject(val);
    }
    return result as T;
  }

  // Preserve non-plain objects (Date, Buffer, etc.) as-is. Recursing into
  // them previously converted database Date values into empty objects.
  return value as T;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

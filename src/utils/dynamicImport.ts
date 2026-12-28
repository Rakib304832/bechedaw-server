/**
 * Runtime dynamic import that is not downleveled to `require()` by TS CommonJS output.
 * Needed for ESM-only packages (e.g. better-auth) when our build target is CommonJS.
 */
export const dynamicImport = async <T = unknown>(specifier: string): Promise<T> => {
  const importer = new Function("m", "return import(m)") as (m: string) => Promise<T>;
  return importer(specifier);
};

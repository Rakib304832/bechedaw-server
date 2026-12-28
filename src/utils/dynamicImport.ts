import { createRequire } from "module";
import { pathToFileURL } from "url";

const nodeRequire = createRequire(__filename);

/**
 * Runtime dynamic import that is not downleveled to `require()` by TS CommonJS output.
 * Needed for ESM-only packages (e.g. better-auth, jose) when our build target is CommonJS.
 */
export const dynamicImport = async <T = unknown>(specifier: string): Promise<T> => {
  const resolved = nodeRequire.resolve(specifier);
  const importer = new Function("m", "return import(m)") as (m: string) => Promise<T>;
  return importer(pathToFileURL(resolved).href);
};

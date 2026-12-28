/**
 * Build-time dependency trace hint for Vercel's Node file tracer (@vercel/nft).
 * Never call this function: ESM-only packages must be loaded via dynamicImport().
 * Keeping static specifiers here ensures the ESM files are included in the
 * serverless bundle even though runtime loads them with import().
 */
export const traceEsmDependencies = () => {
  if (process.env.BECHEDAW_ESM_TRACE_NEVER_SET === "true") {
    return Promise.all([
      import("better-auth"),
      import("better-auth/node"),
      import("better-auth/adapters/mongodb"),
      import("better-auth/plugins"),
      import("better-auth/crypto"),
      import("jose"),
    ]);
  }
  return null;
};

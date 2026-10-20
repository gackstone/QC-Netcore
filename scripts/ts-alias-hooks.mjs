// Resolve "@/..." TypeScript path aliases for native Node type-stripping imports.
// Registered via module.register() from test scripts: node --import is NOT needed;
// scripts call register("./ts-alias-hooks.mjs", import.meta.url) before importing app code.
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const base = path.join(SRC_DIR, specifier.slice(2));
    const candidates = [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      `${base}.js`,
      path.join(base, "index.ts"),
      path.join(base, "index.tsx"),
    ];
    for (const candidate of candidates) {
      if (existsSync(candidate) && statSync(candidate).isFile()) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    throw new Error(`Cannot resolve alias import: ${specifier}`);
  }
  return nextResolve(specifier, context);
}

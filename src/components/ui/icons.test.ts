import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as icons from "./icons";

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(file);
    return /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) ? [file] : [];
  });

const files = sources(path.resolve(__dirname, "../.."));

describe("app icons", () => {
  it("come only from the in-house set, with no sparkles", () => {
    const bad = files.filter((file) => /lucide-react|sparkle|\u2728/i.test(readFileSync(file, "utf8")));
    expect(bad).toEqual([]);
  });

  it("provide every name the app imports", () => {
    const missing = new Set<string>();
    for (const file of files) {
      const imports = readFileSync(file, "utf8").matchAll(/import\s*\{([^}]*)\}\s*from\s*"@\/components\/ui\/icons"/g);
      for (const [, names] of imports) {
        for (const name of names.split(",").map((n) => n.trim()).filter((n) => n && !n.startsWith("type "))) {
          if (!(name in icons)) missing.add(name);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });
});

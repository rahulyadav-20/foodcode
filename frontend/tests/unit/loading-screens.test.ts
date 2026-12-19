import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

import { expect, test } from "vitest";

const panel = join(__dirname, "../../src/app/admin/(panel)");

test("every staff screen has a loading placeholder of its own", () => {
  // Without one, moving to the screen waits for its data, and Next.js reports it
  // as an error while developing. A build does not notice.
  const missing = readdirSync(panel, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("page.tsx"))
    .map(dirname)
    .filter((folder) => !existsSync(join(panel, folder, "loading.tsx")));
  expect(missing).toEqual([]);
});

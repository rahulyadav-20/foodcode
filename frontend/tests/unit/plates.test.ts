import { describe, expect, it } from "vitest";

import { MAX_PLATES, setPlaces, TABLE_HALF } from "@/components/site/plates";

describe("plates on the table", () => {
  it("never overlap or hang over the edge, however many there are", () => {
    for (let count = 1; count <= MAX_PLATES; count++) {
      const { places, radius } = setPlaces(count);
      const used = places.slice(0, count);
      expect(used).toHaveLength(count);
      used.forEach(([x, z], i) => {
        expect(Math.max(Math.abs(x), Math.abs(z)) + radius).toBeLessThan(TABLE_HALF);
        for (const [x2, z2] of used.slice(i + 1)) expect(Math.hypot(x - x2, z - z2)).toBeGreaterThan(radius * 2);
      });
    }
  });
});

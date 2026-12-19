import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { forgetSite, remembered } from "../../src/lib/site/remember";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SITE_CACHE_SECONDS", "15");
  forgetSite();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);

test("it reads once, shows the old answer at once when stale, then the new one", async () => {
  let price = 100;
  const read = vi.fn(async () => ({ price }));
  expect(await remembered("menu", read)).toEqual({ price: 100 });
  price = 120;
  expect(await remembered("menu", read)).toEqual({ price: 100 });
  expect(read).toHaveBeenCalledTimes(1);
  await seconds(16);
  expect(await remembered("menu", read)).toEqual({ price: 100 });
  await seconds(0);
  expect(await remembered("menu", read)).toEqual({ price: 120 });
  expect(read).toHaveBeenCalledTimes(2);
});

test("a change made in admin shows on the very next visit", async () => {
  let open = true;
  await remembered("ordering", async () => open);
  open = false;
  forgetSite();
  expect(await remembered("ordering", async () => open)).toBe(false);
});

test("what was read while something changed is not kept", async () => {
  let dish = "old";
  const slow = remembered("menu", async () => {
    const seen = dish;
    await new Promise((done) => setTimeout(done, 1000));
    return seen;
  });
  dish = "new";
  forgetSite();
  await seconds(1);
  expect(await slow).toBe("old");
  expect(await remembered("menu", async () => dish)).toBe("new");
});

test("a failure is not kept, and a failed refresh keeps what there was", async () => {
  const broken = async (): Promise<string> => {
    throw new Error("no connection");
  };
  await expect(remembered("info", broken)).rejects.toThrow("no connection");
  expect(await remembered("info", async () => "here")).toBe("here");
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  await seconds(16);
  expect(await remembered("info", broken)).toBe("here");
  await seconds(0);
  expect(await remembered("info", broken)).toBe("here");
  quiet.mockRestore();
});

test("nothing is kept when the time is set to 0, and no page can change the next one's copy", async () => {
  const first = await remembered("list", async () => [1, 2]);
  first.push(3);
  expect(await remembered("list", async () => [9])).toEqual([1, 2]);
  vi.stubEnv("SITE_CACHE_SECONDS", "0");
  expect(await remembered("list", async () => [9])).toEqual([9]);
});

test("on Vercel nothing is kept unless a time is set", async () => {
  vi.stubEnv("SITE_CACHE_SECONDS", undefined);
  vi.stubEnv("VERCEL", "1");
  await remembered("menu", async () => "old");
  expect(await remembered("menu", async () => "new")).toBe("new");
});

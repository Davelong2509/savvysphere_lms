import { describe, expect, it } from "vitest";
import { GET } from "../../src/app/api/health/route";

describe("process liveness", () => {
  it("returns an uncached status without exposing environment or infrastructure details", async () => {
    const response = GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });
});

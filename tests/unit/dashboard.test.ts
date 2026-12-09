import { describe, expect, it } from "vitest";
import { csvCell, money, pageNumber, queryValue, safeSupportUrl, timeFormatter } from "@/features/dashboard/format";

describe("dashboard presentation boundaries", () => {
  it("keeps report pagination within its allowed range", () => {
    expect(pageNumber("0")).toBe(1);
    expect(pageNumber("3")).toBe(3);
    expect(pageNumber("100001")).toBe(100000);
    expect(pageNumber("1e2")).toBe(1);
    expect(queryValue({ page: ["3", "4"] }, "page")).toBe("");
  });

  it("formats currency minor units without losing aggregate precision", () => {
    expect(money("900719925474099123", "GBP")).toBe("£9,007,199,254,740,991.23");
    expect(money(550, "JPY")).toContain("550");
    expect(money(101, "KWD")).toContain("0.101");
  });

  it("quotes CSV safely and neutralises spreadsheet formulas", () => {
    expect(csvCell('A,"B"')).toBe('"A,""B"""');
    expect(csvCell(" =1+1")).toBe('"\' =1+1"');
    expect(csvCell("\t+42")).toBe('"\'\t+42"');
    expect(csvCell("12500")).toBe('"12500"');
  });

  it("allows HTTPS support links and safely handles invalid timezones", () => {
    expect(safeSupportUrl("https://example.org/help")).toBe("https://example.org/help");
    expect(safeSupportUrl("https://user@example.org/help")).toBeUndefined();
    expect(safeSupportUrl("javascript:alert(1)")).toBeUndefined();
    expect(timeFormatter("invalid").resolvedOptions().timeZone).toBe("UTC");
  });
});

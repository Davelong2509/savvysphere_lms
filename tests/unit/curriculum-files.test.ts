import { describe, expect, it } from "vitest";
import { byteRange, fileExtension } from "@/features/curriculum/files";
import { displayPrice, priceInMinorUnits } from "@/features/curriculum/pricing";

describe("curriculum file inputs", () => {
  it("accepts only supported file types and finite sizes", () => {
    expect(fileExtension("cover","image/webp",3000)).toBe("webp");
    expect(fileExtension("cover","image/svg+xml",3000)).toBeNull();
    expect(fileExtension("cover","image/png",4 * 1024 ** 2)).toBeNull();
    expect(fileExtension("media","video/mp4",Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("only forwards single byte ranges", () => {
    expect(byteRange("bytes=0-100")).toBe("bytes=0-100");
    expect(byteRange("bytes=-500")).toBe("bytes=-500");
    expect(byteRange("bytes=0-100,200-500")).toBeNull();
    expect(byteRange("items=0-2")).toBeNull();
  });
});

describe("currency-aware price editing", () => {
  it("persists exact minor units without floating point rounding", () => {
    expect(priceInMinorUnits("25.00","GBP")).toBe(2500);
    expect(priceInMinorUnits("100","JPY")).toBe(100);
    expect(priceInMinorUnits("2.315","KWD")).toBe(2315);
    expect(priceInMinorUnits("25.001","GBP")).toBeNull();
    expect(priceInMinorUnits("1.00","JPY")).toBeNull();
    expect(priceInMinorUnits("9999999999999999","GBP")).toBeNull();
    expect(displayPrice(2500,"GBP")).toBe("£25.00");
  });
});

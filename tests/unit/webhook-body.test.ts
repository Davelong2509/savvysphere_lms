import { describe, expect, it } from "vitest";
import { readBoundedText } from "@/features/security/body";

describe("bounded webhook request reader", () => {
  it("preserves the original UTF-8 text and checks the bytes rather than JavaScript characters", async () => {
    const payload = '{"title":"É"}';
    const request = () => new Request("http://localhost/",{method:"POST",body:payload});
    expect(await readBoundedText(request(),Buffer.byteLength(payload))).toBe(payload);
    expect(await readBoundedText(request(),payload.length)).toBeNull();
  });
  it("rejects declared and actual oversized bodies independently", async () => {
    const declared = new Request("http://localhost/",{method:"POST",headers:{"Content-Length":"100"}});
    const measured = new Request("http://localhost/",{method:"POST",headers:{"Content-Length":"1"},body:"too long"});
    expect(await readBoundedText(declared,4)).toBeNull();
    expect(await readBoundedText(measured,4)).toBeNull();
  });
});

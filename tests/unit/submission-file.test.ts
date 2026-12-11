import { describe, expect, it } from "vitest";
import { submissionFormat, submissionLimit } from "@/features/curriculum/submission-file";

describe("learner attachment validation", () => {
  it("rejects a disguised file, invalid UTF-8 and an oversized attachment", () => {
    expect(submissionFormat("report.pdf", Buffer.from("fake PDF"), false)).toBeNull();
    expect(submissionFormat("lesson.sql", Buffer.from([0xff]), false)).toBeNull();
    expect(submissionFormat("long.csv", Buffer.alloc(submissionLimit + 1, 65), false)).toBeNull();
  });

  it("identifies supported submissions by extension and content", () => {
    expect(submissionFormat("work.PDF", Buffer.from("%PDF-example"), false)?.mime).toBe("application/pdf");
    expect(submissionFormat("work.sql", Buffer.from("SELECT 1;"), false)?.extension).toBe("sql");
    const officeMarker = Buffer.from("PK\x03\x04xl/workbook.xml");
    expect(submissionFormat("work.xlsx", officeMarker, false)?.extension).toBe("xlsx");
    expect(submissionFormat("work.docx", officeMarker, false)).toBeNull();
  });

  it("requires explicit permission to submit ZIP and rejects path separators", () => {
    const archiveMarker = Buffer.from("PK\x03\x04example");
    expect(submissionFormat("work.zip", archiveMarker, false)).toBeNull();
    expect(submissionFormat("work.zip", archiveMarker, true)?.extension).toBe("zip");
    expect(submissionFormat("../work.zip", archiveMarker, true)).toBeNull();
  });
});

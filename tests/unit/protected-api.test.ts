import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/auth/config", () => ({ previewMode: () => false }));
vi.mock("@/features/auth/identity", () => ({ identity: vi.fn() }));
vi.mock("@/features/learning/access", () => ({ visibleLesson: vi.fn(), visibleResource: vi.fn() }));

import { identity } from "@/features/auth/identity";
import { visibleLesson, visibleResource } from "@/features/learning/access";
import { GET as getLesson } from "../../src/app/api/lessons/[id]/route";
import { GET as getResource } from "../../src/app/api/resources/[id]/route";

const lessonId = "00000000-0000-4600-8000-000000000041";
const request = new Request(`https://academy.test/api/lessons/${lessonId}`);
const params = { params: Promise.resolve({ id: lessonId }) };
const getIdentity = vi.mocked(identity);
const lessonLookup = vi.mocked(visibleLesson);
const resourceLookup = vi.mocked(visibleResource);
const currentUser = (suspended = false, strongRequired = false) => ({
  client: { storage: { from: vi.fn() } },
  id: lessonId,
  context: { user_id: lessonId, role_codes: ["student"], suspended, strong_required: strongRequired, aal2: false },
}) as unknown as NonNullable<Awaited<ReturnType<typeof identity>>>;

beforeEach(() => vi.resetAllMocks());

describe("protected endpoint checks", () => {
  it("denies anonymous, suspended and MFA-incomplete sessions before resource lookups", async () => {
    getIdentity.mockResolvedValueOnce(null).mockResolvedValueOnce(currentUser(true)).mockResolvedValueOnce(currentUser(false, true));
    expect((await getLesson(request, params)).status).toBe(401);
    expect((await getResource(request, params)).status).toBe(403);
    expect((await getLesson(request, params)).status).toBe(403);
    expect(lessonLookup).not.toHaveBeenCalled();
    expect(resourceLookup).not.toHaveBeenCalled();
  });

  it("returns 404 for a changed lesson URL when the scoped query returns no row", async () => {
    const student = currentUser();
    getIdentity.mockResolvedValue(student);
    lessonLookup.mockResolvedValue(null);
    const response = await getLesson(request, params);
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(lessonLookup).toHaveBeenCalledWith(student.client, lessonId);
  });

  it("does not touch Storage after an out-of-scope resource query", async () => {
    const student = currentUser();
    getIdentity.mockResolvedValue(student);
    resourceLookup.mockResolvedValue(null);
    expect((await getResource(request, params)).status).toBe(404);
    expect(student.client.storage.from).not.toHaveBeenCalled();
  });

  it("streams an authorised file with safe headers after an authenticated Storage read", async () => {
    const student = currentUser();
    getIdentity.mockResolvedValue(student);
    resourceLookup.mockResolvedValue({ id: lessonId, title: "Worksheet", object_key: "cohort/worksheet.pdf" });
    const download = vi.fn().mockResolvedValue({ data: new Blob(["private worksheet"]), error: null });
    vi.mocked(student.client.storage.from).mockReturnValue({ download } as never);
    const response = await getResource(request, params);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="academy-resource.pdf"');
    expect(student.client.storage.from).toHaveBeenCalledWith("lms-learning-resources");
    expect(download).toHaveBeenCalledWith("cohort/worksheet.pdf");
    expect(await response.text()).toBe("private worksheet");
  });
});

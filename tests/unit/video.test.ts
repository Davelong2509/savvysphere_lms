import { describe, expect, it, vi, beforeEach } from "vitest";
import { hash, processingState, signedPlayback } from "@/features/video/policy";

const mocks = vi.hoisted(() => ({ identity: vi.fn(), lesson: vi.fn(), videos: vi.fn(), rpc: vi.fn() }));
vi.mock("@/features/auth/identity", () => ({ requireIdentity: mocks.identity }));
vi.mock("@/features/learning/access", () => ({ visibleLesson: mocks.lesson }));
vi.mock("@/features/auth/client", () => ({ serviceClient: vi.fn() }));
vi.mock("@/features/video/bunny", () => ({
  bunnySettings: () => ({ library: "42", key: "fixture-key", provider: "bunny-stream:42" }),
  lessonVideos: mocks.videos,
}));
import { videoPlayback } from "@/features/video/actions";

const lesson = "11111111-1111-4111-8111-111111111111";
const enrolment = "22222222-2222-4222-8222-222222222222";
const video = "33333333-3333-4333-8333-333333333333";

describe("Bunny playback", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.identity.mockResolvedValue({ client: { rpc: mocks.rpc } });
    mocks.lesson.mockResolvedValue({ id: lesson });
    mocks.rpc.mockResolvedValue({ data: [{ lesson_id: lesson, available: true }] });
    mocks.videos.mockResolvedValue([{ video_assets: { provider_asset_id: video, status: "ready" } }]);
  });

  it("signs an embed with a five minute expiry and binds the signature to it", () => {
    const url = new URL(signedPlayback("42", video, "fixture-key", 1_000_000)!);
    expect(url.searchParams.get("expires")).toBe("1300");
    expect(url.searchParams.get("token")).toBe(hash(`fixture-key${video}1300`));
    expect(url.searchParams.get("token")).not.toBe(hash(`fixture-key${video}1301`));
    expect(Number(url.searchParams.get("expires"))).toBeLessThanOrEqual(1300);
  });

  it("refuses invalid identifiers", async () => {
    expect(signedPlayback("42", "../invalid", "fixture-key")).toBeNull();
    expect(await videoPlayback("invalid", enrolment)).toBeNull();
    expect(mocks.videos).not.toHaveBeenCalled();
  });

  it("blocks anonymous or suspended sessions rejected by identity", async () => {
    mocks.identity.mockRejectedValue(new Error("session denied"));
    await expect(videoPlayback(lesson, enrolment)).rejects.toThrow("session denied");
    expect(mocks.videos).not.toHaveBeenCalled();
  });

  it("blocks an unavailable lesson and an unauthorised staff preview", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: [{ lesson_id: lesson, available: false }] }).mockResolvedValueOnce({ data: false });
    expect(await videoPlayback(lesson, enrolment)).toBeNull();
    expect(await videoPlayback(lesson)).toBeNull();
    expect(mocks.videos).not.toHaveBeenCalled();
  });

  it("signs playable assets while refusing failed encoding", async () => {
    expect(await videoPlayback(lesson, enrolment)).toMatchObject({ url: expect.stringContaining(video) });
    expect(processingState(5)).toBe("failed");
    expect(processingState(8)).toBe("failed");
    mocks.videos.mockResolvedValue([{ video_assets: { provider_asset_id: video, status: "failed" } }]);
    expect(await videoPlayback(lesson, enrolment)).toBeNull();
  });
});

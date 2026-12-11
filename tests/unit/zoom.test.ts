import { describe, expect, it } from "vitest";
import { attendeeUrl, joinWindow, normalisedAttendee, recordingFiles, verifyZoom, zoomHmac } from "@/features/zoom/policy";

describe("Zoom classroom boundaries", () => {
  it("validates the exact signed payload within a time window",()=>{
    const raw='{"event":"recording.completed"}';
    const timestamp="1796994000";
    const secret="test-secret";
    const signature=`v0=${zoomHmac(secret,`v0:${timestamp}:${raw}`)}`;
    expect(verifyZoom(raw,timestamp,signature,secret,Number(timestamp)*1000)).toBe(true);
    expect(verifyZoom(raw+" ",timestamp,signature,secret,Number(timestamp)*1000)).toBe(false);
    expect(verifyZoom(raw,timestamp,signature,secret,Number(timestamp)*1000+301_000)).toBe(false);
  });
  it("only accepts Zoom attendee URLs",()=>{
    expect(attendeeUrl("https://academy.zoom.us/j/123456789?pwd=test")).toContain("/j/");
    expect(attendeeUrl("https://zoom.us/s/123456789?zak=private")).toBeNull();
    expect(attendeeUrl("https://zoom.us.evil.test/j/123456789")).toBeNull();
    expect(attendeeUrl("https://zoom.us/j/123456789?zak=private")).toBeNull();
    expect(normalisedAttendee("https://zoom.us/j/123456789?zak=private&pwd=attendee")).toBe("https://zoom.us/j/123456789?pwd=attendee");
  });
  it("prefers a completed screen share for each recording segment",()=>{
    const base={file_type:"MP4",status:"completed",recording_start:"2026-12-11T15:00:00Z"};
    expect(recordingFiles([
      {...base,id:"gallery-1",recording_type:"gallery_view"},
      {...base,id:"sharing-1",recording_type:"shared_screen_with_speaker_view"},
      {...base,id:"captions1",file_type:"TRANSCRIPT"},
      {...base,id:"unready-1",status:"processing"},
    ])).toEqual(["sharing-1"]);
    expect(joinWindow(base.recording_start,null,Date.parse(base.recording_start)-21*60_000)).toBe(false);
    expect(joinWindow(base.recording_start,null,Date.parse(base.recording_start)-20*60_000)).toBe(true);
  });
});

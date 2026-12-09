"use client";

import { useSyncExternalStore } from "react";

export const previewTimeZones = [
  ["Europe/London", "London"],
  ["Europe/Dublin", "Dublin"],
  ["Africa/Lagos", "Lagos"],
  ["America/New_York", "New York"],
] as const;

const defaultPreferences = { name: "Amara Okafor", zone: "Europe/London" };
const eventName = "savvysphere-preview-preferences";
let preferences = defaultPreferences;

function subscribe(listener: () => void) {
  window.addEventListener(eventName, listener);
  return () => window.removeEventListener(eventName, listener);
}

export function usePreviewPreferences() {
  return useSyncExternalStore(subscribe, () => preferences, () => defaultPreferences);
}

export function updatePreviewPreferences(name: string, zone: string) {
  if (!name.trim() || !previewTimeZones.some(([value]) => value === zone)) return false;
  preferences = { name: name.trim(), zone };
  window.dispatchEvent(new Event(eventName));
  return true;
}

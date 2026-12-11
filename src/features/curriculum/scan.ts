import "server-only";

export async function scanSubmission(content: Buffer, mime: string): Promise<"clean" | "infected" | "pending"> {
  const endpoint = process.env.SUBMISSION_SCAN_URL;
  const token = process.env.SUBMISSION_SCAN_TOKEN;
  if (!endpoint?.startsWith("https://") || !token) return "pending";
  try {
    const result = await fetch(endpoint, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": mime },
      body: new Uint8Array(content), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) return "pending";
    const verdict = (await result.json()).verdict;
    return verdict === "clean" || verdict === "infected" ? verdict : "pending";
  } catch {
    return "pending";
  }
}

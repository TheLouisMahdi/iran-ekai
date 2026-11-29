export async function download(url, limit, milliseconds, mime) {
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(milliseconds),
    headers: { "User-Agent": "iran-ekai-economic-archive/1.0" } });
  if (response.status !== 200 || !mime.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel();
    throw new Error(`unexpected_origin_response_${response.status}`);
  }
  if (!response.body || Number(response.headers.get("content-length")) > limit) {
    await response.body?.cancel();
    throw new Error("origin_size_limit");
  }
  const reader = response.body.getReader();
  const buffer = new Uint8Array(limit);
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.length > limit) {
      await reader.cancel();
      throw new Error("origin_size_limit");
    }
    buffer.set(value, length);
    length += value.length;
  }
  return buffer.subarray(0, length);
}

export function failureCode(error) {
  return error instanceof Error && /^[a-z_]+(?:[0-9]{3})?$/.test(error.message)
    ? error.message : error?.name === "TimeoutError" ? "timed_out" : "source_unavailable_or_invalid";
}

export async function sha256(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
}

import { afterEach, describe, expect, it, vi } from "vitest";
import { retryGuidance, UploadRateLimitError } from "@/lib/rate-limit";
import { uploadSupportPhotoClient } from "@/lib/support-photo-upload";
import { POST } from "@/app/api/messages/photos/route";
import { consumeForUser } from "@/server/rate-limit";

vi.mock("@/server/auth/viewer", () => ({ getViewer: async () => ({ role: "CUSTOMER", userId: "customer" }) }));
vi.mock("@/server/rate-limit", () => ({ consumeForUser: vi.fn() }));
afterEach(() => { vi.unstubAllGlobals(); });

describe("rate-limit retry guidance (#422)", () => {
  it("formats the actual wait on support messages and job reports", () => {
    const result = { error: "try-later", retryAfter: 61 };
    expect(retryGuidance(result, "Fallback")).toBe("Too many messages. Try again in 2 minutes.");
    expect(retryGuidance({ ...result, retryAfter: 15 }, "Fallback", "Too many requests.")).toBe("Too many requests. Try again in a minute.");
  });

  it("keeps unrelated errors and responses without usable timing intact", () => {
    expect(retryGuidance({ error: "closed", retryAfter: 90 }, "Closed")).toBe("Closed");
    for (const retryAfter of [undefined, 0, -30, Infinity, NaN]) {
      expect(retryGuidance({ error: "try-later", retryAfter }, "Try later")).toBe("Try later");
    }
  });

  it("carries a message-photo refusal from the guarded route to the browser before reading any photo", async () => {
    vi.mocked(consumeForUser).mockResolvedValueOnce({ allowed: false, retryAfter: 300 });
    const request = new Request("https://example.test/api/messages/photos", { method: "POST", headers: { origin: "https://example.test" } });
    const read = vi.spyOn(request, "formData");
    const response = await POST(request, {});
    expect(response.status).toBe(429);
    expect(consumeForUser).toHaveBeenCalledWith("upload", "customer");
    expect(read).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response).mockResolvedValueOnce(Response.json({ path: "saved" })));
    const file = new File(["photo"], "photo.jpg");
    const upload = uploadSupportPhotoClient("job", file);
    await expect(upload).rejects.toBeInstanceOf(UploadRateLimitError);
    await expect(upload).rejects.toThrow("Too many tries. Try again in 5 minutes.");
    await expect(uploadSupportPhotoClient("job", file)).resolves.toBe("saved");
  });

  it("keeps a generic upload error for unrecognised 429 responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Busy", { status: 429 })));
    await expect(uploadSupportPhotoClient("job", new File(["photo"], "photo.jpg"))).rejects.toThrow("upload-failed");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../src/lib/api";

afterEach(() => vi.unstubAllGlobals());

describe("cliente da API", () => {
  it("falha de rede vira erro 'network'", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
    await expect(api("/api/config")).rejects.toEqual(new ApiError("network"));
  });
  it("cancelamento sobe como AbortError, sem virar erro de rede", async () => {
    vi.stubGlobal("fetch", (_path: string, init: RequestInit) => Promise.reject(init.signal?.reason));
    const request = new AbortController();
    request.abort();
    await expect(api("/api/config", { signal: request.signal })).rejects.toMatchObject({ name: "AbortError" });
  });
});

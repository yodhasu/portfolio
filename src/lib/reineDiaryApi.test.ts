import { afterEach, describe, expect, it, vi } from "vitest";
import handler, { validateIncomingEntry } from "../../api/reine-diary";

function makeMockRes() {
  const headers: Record<string, string> = {};
  const res: any = {
    statusCode: 200,
    body: null,
    setHeader(k: string, v: string) {
      headers[k] = v;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
    headers,
  };
  return res;
}

describe("POST/GET /api/reine-diary", () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
    vi.restoreAllMocks();
  });

  it("validates diary entry payloads cleanly", () => {
    const bad = validateIncomingEntry({ date: "10-12-2026" });
    expect(bad.ok).toBe(false);

    const good = validateIncomingEntry({
      date: "10-12-2026",
      title: "OLMo-2 7B Live Run",
      blocks: [{ type: "paragraph", text: "Ran 5 epochs on L4." }],
    });
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.entry.id).toBe("10-12-2026-olmo-2-7b-live-run");
    }
  });

  it("rejects unauthorized POST requests with 401", async () => {
    process.env.REINE_DIARY_API_KEY = "super-secret-agent-key";
    process.env.GITHUB_TOKEN = "ghp_dummy";

    const res = makeMockRes();
    await handler(
      {
        method: "POST",
        headers: { authorization: "Bearer wrong-key" },
        body: { date: "10-12-2026", title: "Test", blocks: [{ type: "paragraph", text: "Hi" }] },
      },
      res
    );
    expect(res.statusCode).toBe(401);
    expect(res.headers["X-Robots-Tag"]).toBe("noindex, nofollow");
  });

  it("returns 503 when REINE_DIARY_API_KEY is not configured", async () => {
    delete process.env.REINE_DIARY_API_KEY;
    const res = makeMockRes();
    await handler({ method: "POST", headers: {}, body: {} }, res);
    expect(res.statusCode).toBe(503);
  });

  it("commits a valid authenticated POST entry via GitHub Contents API", async () => {
    process.env.REINE_DIARY_API_KEY = "super-secret-agent-key";
    process.env.GITHUB_TOKEN = "ghp_dummy";

    const existingDoc = { intro: "test", entries: [] };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          sha: "old-sha-123",
          content: Buffer.from(JSON.stringify(existingDoc), "utf8").toString("base64"),
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ commit: { sha: "new-commit-456" } }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const res = makeMockRes();
    await handler(
      {
        method: "POST",
        headers: { authorization: "Bearer super-secret-agent-key" },
        body: {
          date: "10-12-2026",
          title: "Automated Agent Update",
          disclaimer: { label: "AI-ASSISTED, NOT AI-GENERATED", text: "Execution only." },
          blocks: [{ type: "paragraph", text: "All checks passed." }],
        },
      },
      res
    );

    expect(res.statusCode).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(res.body.commitSha).toBe("new-commit-456");
    expect(res.body.totalEntries).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

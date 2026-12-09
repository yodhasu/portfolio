import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type DiaryBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; level?: 3 | 4; text: string }
  | { type: "callout"; icon?: string; tone?: "cyan" | "amber" | "violet" | "gray"; title?: string; text: string }
  | { type: "list"; ordered?: boolean; items: string[] }
  | { type: "equation"; label?: string; latex: string }
  | { type: "code"; language?: string; caption?: string; code: string }
  | { type: "toggle"; summary: string; items?: string[]; code?: string; text?: string };

export type DiaryEntry = {
  id: string;
  date: string;
  title: string;
  hardware?: string;
  workspaceUrl?: string;
  disclaimer?: { label: string; text: string };
  blocks: DiaryBlock[];
  createdAt?: string;
};

export type DiaryDocument = {
  intro: string;
  oshiLink?: { label: string; url: string };
  entries: DiaryEntry[];
};

const VALID_BLOCK_TYPES = new Set([
  "paragraph",
  "heading",
  "callout",
  "list",
  "equation",
  "code",
  "toggle",
]);

const DEFAULT_OWNER = process.env.REINE_DIARY_GITHUB_OWNER || "yodhasu";
const DEFAULT_REPO = process.env.REINE_DIARY_GITHUB_REPO || "portfolio";
const DEFAULT_BRANCH = process.env.REINE_DIARY_GITHUB_BRANCH || "main";
const DIARY_REPO_PATH = "src/data/reine-diary.json";

function timingSafeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractAuthToken(req: any): string {
  const auth = req.headers?.authorization || req.headers?.Authorization || "";
  if (typeof auth === "string" && auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const apiKey = req.headers?.["x-api-key"] || req.headers?.["X-API-Key"] || "";
  return typeof apiKey === "string" ? apiKey.trim() : "";
}

function slugify(date: string, title: string): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${date.replace(/[^0-9a-zA-Z-]+/g, "-")}-${cleanTitle || "entry"}`;
}

export function validateIncomingEntry(body: any): { ok: true; entry: DiaryEntry; replaceExistingId: boolean } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const date = typeof body.date === "string" ? body.date.trim() : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!date) return { ok: false, error: "Field 'date' (string, e.g. '09-12-2026') is required." };
  if (!title) return { ok: false, error: "Field 'title' (string) is required." };
  if (!Array.isArray(body.blocks) || body.blocks.length === 0) {
    return { ok: false, error: "Field 'blocks' must be a non-empty array of diary blocks." };
  }
  for (let i = 0; i < body.blocks.length; i++) {
    const blk = body.blocks[i];
    if (!blk || typeof blk !== "object" || !VALID_BLOCK_TYPES.has(blk.type)) {
      return { ok: false, error: `Invalid block at index ${i}: unknown or missing 'type'.` };
    }
  }

  const entry: DiaryEntry = {
    id: typeof body.id === "string" && body.id.trim() ? body.id.trim() : slugify(date, title),
    date,
    title,
    blocks: body.blocks,
    createdAt: typeof body.createdAt === "string" ? body.createdAt : new Date().toISOString(),
  };
  if (typeof body.hardware === "string" && body.hardware.trim()) {
    entry.hardware = body.hardware.trim();
  }
  if (typeof body.workspaceUrl === "string" && body.workspaceUrl.trim()) {
    entry.workspaceUrl = body.workspaceUrl.trim();
  }
  if (body.disclaimer && typeof body.disclaimer === "object" && typeof body.disclaimer.text === "string") {
    entry.disclaimer = {
      label: typeof body.disclaimer.label === "string" && body.disclaimer.label.trim()
        ? body.disclaimer.label.trim()
        : "AI-ASSISTED, NOT AI-GENERATED",
      text: body.disclaimer.text.trim(),
    };
  }
  return { ok: true, entry, replaceExistingId: Boolean(body.replaceExistingId) };
}

function readLocalBundledDiary(): DiaryDocument {
  const localPath = path.join(process.cwd(), DIARY_REPO_PATH);
  const raw = fs.readFileSync(localPath, "utf8");
  return JSON.parse(raw) as DiaryDocument;
}

async function fetchDiaryFromGitHub(githubToken?: string): Promise<{ doc: DiaryDocument; sha: string }> {
  const url = `https://api.github.com/repos/${DEFAULT_OWNER}/${DEFAULT_REPO}/contents/${DIARY_REPO_PATH}?ref=${encodeURIComponent(DEFAULT_BRANCH)}`;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "reine-portfolio-diary-api",
  };
  if (githubToken) {
    headers.Authorization = `Bearer ${githubToken}`;
  }
  const resp = await fetch(url, { headers });
  if (!resp.ok) {
    throw new Error(`GitHub GET failed (${resp.status}): ${await resp.text()}`);
  }
  const payload = (await resp.json()) as { content: string; sha: string };
  const decoded = Buffer.from(payload.content, "base64").toString("utf8");
  return { doc: JSON.parse(decoded) as DiaryDocument, sha: payload.sha };
}

async function commitDiaryToGitHub(
  doc: DiaryDocument,
  sha: string,
  commitMessage: string,
  githubToken: string
): Promise<string> {
  const url = `https://api.github.com/repos/${DEFAULT_OWNER}/${DEFAULT_REPO}/contents/${DIARY_REPO_PATH}`;
  const contentB64 = Buffer.from(`${JSON.stringify(doc, null, 2)}\n`, "utf8").toString("base64");
  const resp = await fetch(url, {
    method: "PUT",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${githubToken}`,
      "Content-Type": "application/json",
      "User-Agent": "reine-portfolio-diary-api",
    },
    body: JSON.stringify({
      message: commitMessage,
      content: contentB64,
      sha,
      branch: DEFAULT_BRANCH,
    }),
  });
  if (!resp.ok) {
    throw new Error(`GitHub PUT failed (${resp.status}): ${await resp.text()}`);
  }
  const data = (await resp.json()) as { commit?: { sha?: string } };
  return data.commit?.sha || "";
}

export default async function handler(req: any, res: any) {
  res.setHeader("X-Robots-Tag", "noindex, nofollow");

  if (req.method === "GET") {
    try {
      const { doc } = await fetchDiaryFromGitHub(process.env.GITHUB_TOKEN);
      res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=60");
      return res.status(200).json(doc);
    } catch {
      try {
        const localDoc = readLocalBundledDiary();
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).json(localDoc);
      } catch (err: any) {
        return res.status(500).json({ error: "Failed to load diary", detail: err?.message });
      }
    }
  }

  if (req.method === "POST") {
    res.setHeader("Cache-Control", "no-store");
    const expectedKey = process.env.REINE_DIARY_API_KEY;
    if (!expectedKey) {
      return res.status(503).json({
        error: "Endpoint disabled: REINE_DIARY_API_KEY is not configured on the server.",
      });
    }

    const providedKey = extractAuthToken(req);
    if (!providedKey || !timingSafeMatch(providedKey, expectedKey)) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const githubToken = process.env.GITHUB_TOKEN;
    if (!githubToken) {
      return res.status(503).json({
        error: "Storage unavailable: GITHUB_TOKEN is not configured on the server.",
      });
    }

    const parsedBody = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const validated = validateIncomingEntry(parsedBody);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    try {
      const { doc, sha } = await fetchDiaryFromGitHub(githubToken);
      const existingIdx = doc.entries.findIndex((e) => e.id === validated.entry.id);
      if (existingIdx >= 0) {
        if (!validated.replaceExistingId) {
          return res.status(409).json({
            error: `Entry with id '${validated.entry.id}' already exists. Pass replaceExistingId: true to overwrite.`,
          });
        }
        doc.entries[existingIdx] = validated.entry;
      } else {
        doc.entries.push(validated.entry);
      }

      const commitMsg = `chore(reine-diary): post ${validated.entry.date} — ${validated.entry.title}`;
      const commitSha = await commitDiaryToGitHub(doc, sha, commitMsg, githubToken);

      return res.status(201).json({
        ok: true,
        entry: validated.entry,
        commitSha,
        totalEntries: doc.entries.length,
      });
    } catch (err: any) {
      return res.status(502).json({
        error: "Failed to persist diary entry to GitHub.",
        detail: err?.message || String(err),
      });
    }
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method Not Allowed" });
}

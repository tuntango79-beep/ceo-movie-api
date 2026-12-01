import { put, list } from "@vercel/blob";

const KEY = "catalogue.json";
const BACKUP_KEY = "catalogue_backup.json";

async function readCatalogue() {
  try {
    const { blobs } = await list({ prefix: "catalogue.json" });
    const hit = blobs.find((b) => b.pathname === KEY);
    if (!hit) return null;
    const res = await fetch(hit.url, { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.movies)) return null;
    return data;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method === "GET") {
    const data = (await readCatalogue()) || { movies: [], nextId: 1 };
    res.status(200).json(data);
    return;
  }

  if (req.method === "POST") {
    const body = req.body || {};
    const pin = process.env.OWNER_PIN || "";
    if (!pin || String(body.pin || "") !== pin) {
      res.status(403).json({ ok: false, error: "wrong pin" });
      return;
    }
    const movies = body.movies;
    if (!Array.isArray(movies) || movies.length > 500) {
      res.status(400).json({ ok: false, error: "bad movies" });
      return;
    }
    for (const m of movies) {
      if (!m || typeof m.id !== "string" || typeof m.yt !== "string" || typeof m.title !== "string") {
        res.status(400).json({ ok: false, error: "bad movie entry" });
        return;
      }
    }
    const nextId =
      Number.isInteger(body.nextId) && body.nextId > movies.length ? body.nextId : movies.length + 1;
    const prev = await readCatalogue();
    if (prev) {
      await put(BACKUP_KEY, JSON.stringify(prev), {
        access: "public",
        addRandomSuffix: false,
        contentType: "application/json",
      });
    }
    const data = { movies, nextId };
    await put(KEY, JSON.stringify(data), {
      access: "public",
      addRandomSuffix: false,
      contentType: "application/json",
    });
    res.status(200).json({ ok: true, count: movies.length });
    return;
  }

  res.status(405).json({ ok: false, error: "method not allowed" });
}

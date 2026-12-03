import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { filePath, userFromToken } from "@/lib/local/store";
import { LOCAL_MODE, SESSION_COOKIE } from "@/lib/mode";

const MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

async function currentUser() {
  if (!LOCAL_MODE) return null;
  return userFromToken((await cookies()).get(SESSION_COOKIE)?.value);
}
const err = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

/** Serve a private file to its owner. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return err("Not signed in.", 401);
  const url = new URL(req.url);
  try {
    const fp = filePath(user.id, url.searchParams.get("path") ?? "");
    if (!fs.existsSync(fp)) return err("File not found.", 404);
    const download = url.searchParams.get("download");
    const headers: Record<string, string> = {
      "Content-Type": MIME[path.extname(fp).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
    };
    if (download) headers["Content-Disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(download)}`;
    return new NextResponse(fs.readFileSync(fp), { headers });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Error", 403);
  }
}

/** Upload: multipart form with `path` and `file`. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return err("Not signed in.", 401);
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return err("No file provided.", 400);
    if (file.size > 10 * 1024 * 1024) return err("File is larger than 10 MB.", 400);
    const fp = filePath(user.id, String(form.get("path") ?? ""));
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ data: { path: form.get("path") }, error: null });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Upload failed.", 400);
  }
}

/** Delete: JSON body { paths: string[] }. */
export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return err("Not signed in.", 401);
  try {
    const { paths } = (await req.json()) as { paths: string[] };
    for (const p of paths ?? []) {
      const fp = filePath(user.id, p);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    return NextResponse.json({ data: null, error: null });
  } catch (e) {
    return err(e instanceof Error ? e.message : "Delete failed.", 400);
  }
}

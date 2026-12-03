// Server-side only: imported exclusively by route handlers under app/api.
// Configurable AI provider (AI_PROVIDER):
//   groq      → GROQ_API_KEY: hosted open-source models (default openai/gpt-oss-120b) — works on Vercel
//   ollama    → local open-source models via Ollama (no key; local machine only)
//   openai    → OPENAI_API_KEY (default gpt-4.1); OPENAI_BASE_URL for other compatible hosts
//   anthropic → ANTHROPIC_API_KEY (default claude-opus-5-5)
// AI_MODEL overrides the model. If AI_PROVIDER is unset, the first key found is used.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

type Provider = "anthropic" | "openai" | "ollama" | "groq";

const groqKey = () => process.env.GROQ_API_KEY || process.env.Groq_API_Token;

function provider(): Provider | null {
  const p = process.env.AI_PROVIDER?.toLowerCase();
  if (p === "ollama") return "ollama"; // local open-source models, no key needed
  if (p === "groq") return groqKey() ? "groq" : null;
  if (p === "openai") return process.env.OPENAI_API_KEY ? "openai" : null;
  if (p === "anthropic") return process.env.ANTHROPIC_API_KEY ? "anthropic" : null;
  if (groqKey()) return "groq";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.OPENAI_API_KEY) return "openai";
  return null;
}

const DEFAULT_MODEL: Record<Provider, string> = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-4.1",
  ollama: "llama3.1:8b",
  groq: "openai/gpt-oss-120b",
};

export function aiModel() {
  const p = provider();
  return p ? process.env.AI_MODEL || DEFAULT_MODEL[p] : null;
}

export function aiConfigured() {
  return provider() !== null;
}

export function aiProvider() {
  return provider();
}

/** Whether the configured model can read PDF files directly (Groq/Ollama models are text-only). */
export function aiReadsPdf() {
  const p = provider();
  return p === "anthropic" || p === "openai";
}

/** Provider-neutral input parts. */
export type AIPart = { type: "text"; text: string } | { type: "pdf"; name: string; base64: string };

/** Turn a stored resume file into an input part (PDF or plain text). */
export function resumeBlock(bytes: ArrayBuffer, mime: string | null, name: string): AIPart | null {
  if (mime === "application/pdf" || name.toLowerCase().endsWith(".pdf")) {
    return { type: "pdf", name, base64: Buffer.from(bytes).toString("base64") };
  }
  if (mime?.startsWith("text/") || /\.(txt|md)$/i.test(name)) {
    return { type: "text", text: `Resume (${name}):\n${new TextDecoder().decode(bytes)}` };
  }
  return null; // e.g. .docx — fall back to pasted resume text
}

/** One structured-output call. Throws a readable Error on failure. */
export async function generateStructured<S extends z.ZodType>(opts: {
  system: string;
  content: AIPart[];
  schema: S;
  maxTokens?: number;
}): Promise<z.infer<S>> {
  const p = provider();
  if (!p) throw new Error("AI is not configured. Add OPENAI_API_KEY or ANTHROPIC_API_KEY.");
  if (p === "ollama") return ollamaStructured(opts);
  return p === "openai" || p === "groq" ? openaiStructured(opts) : anthropicStructured(opts);
}

/** Plain text call (short drafts like follow-up messages). */
export async function generateText(system: string, content: AIPart[], maxTokens = 2000): Promise<string> {
  const p = provider();
  if (!p) throw new Error("AI is not configured. Add OPENAI_API_KEY or ANTHROPIC_API_KEY.");
  if (p === "ollama") return ollamaChat(system, content, maxTokens);
  return p === "openai" || p === "groq" ? openaiText(system, content, maxTokens) : anthropicText(system, content, maxTokens);
}

// ───────────────────────── Ollama (local open-source models) ─────────────────────────
function ollamaText(parts: AIPart[]) {
  return parts
    .map((p) =>
      p.type === "pdf"
        ? `(A PDF resume "${p.name}" is attached, but this local model cannot read PDFs. Use any pasted resume text below.)`
        : p.text,
    )
    .join("\n\n");
}

/** Streams /api/chat so slow local generation never hits an HTTP timeout. */
async function ollamaChat(system: string, content: AIPart[], maxTokens: number, format?: unknown): Promise<string> {
  const base = (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/$/, "");
  let res: Response;
  try {
    res = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: aiModel(),
        stream: true,
        messages: [
          { role: "system", content: system },
          { role: "user", content: ollamaText(content) },
        ],
        ...(format ? { format } : {}),
        options: { num_ctx: Number(process.env.OLLAMA_NUM_CTX || 16384), num_predict: maxTokens, temperature: 0.4 },
      }),
    });
  } catch {
    throw new Error(`Could not reach Ollama at ${base}. Make sure the Ollama app is running.`);
  }
  if (!res.ok || !res.body) {
    const msg = await res.text().catch(() => "");
    if (res.status === 404) throw new Error(`Ollama model "${aiModel()}" is not installed. Run: ollama pull ${aiModel()}`);
    throw new Error(`Ollama error (${res.status}): ${msg.slice(0, 200)}`);
  }
  let out = "";
  let doneReason = "";
  let buf = "";
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const chunk = JSON.parse(line);
      if (chunk.error) throw new Error(`Ollama error: ${chunk.error}`);
      out += chunk.message?.content ?? "";
      if (chunk.done) doneReason = chunk.done_reason ?? "";
    }
  }
  if (doneReason === "length") throw new Error("The local model ran out of output space. Retry, or use a larger model.");
  return out.trim();
}

async function ollamaStructured<S extends z.ZodType>(opts: { system: string; content: AIPart[]; schema: S; maxTokens?: number }): Promise<z.infer<S>> {
  const schema = strictSchema(z.toJSONSchema(opts.schema));
  const text = await ollamaChat(
    `${opts.system}\n\nRespond ONLY with JSON matching this schema:\n${JSON.stringify(schema)}`,
    opts.content,
    opts.maxTokens ?? 8000,
    schema,
  );
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The local model returned invalid JSON. Please retry (larger models are more reliable).");
  }
  const r = opts.schema.safeParse(parsed);
  if (!r.success) throw new Error("The local model's answer was incomplete. Please retry (larger models are more reliable).");
  return r.data as z.infer<S>;
}

// ───────────────────────── Anthropic ─────────────────────────
let anthropic: Anthropic | null = null;
const anthropicClient = () => (anthropic ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 2 }));

function toAnthropic(parts: AIPart[]): Anthropic.Beta.Messages.BetaContentBlockParam[] {
  return parts.map((p) =>
    p.type === "pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: p.base64 }, title: p.name }
      : { type: "text", text: p.text },
  );
}

async function anthropicStructured<S extends z.ZodType>(opts: { system: string; content: AIPart[]; schema: S; maxTokens?: number }): Promise<z.infer<S>> {
  try {
    const res = await anthropicClient().beta.messages.parse({
      model: aiModel()!,
      max_tokens: opts.maxTokens ?? 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: opts.system,
      output_config: { effort: "medium", format: betaZodOutputFormat(opts.schema) },
      messages: [{ role: "user", content: toAnthropic(opts.content) }],
    });
    if (res.stop_reason === "refusal") throw new Error("The AI declined this request. Try manual mode.");
    if (res.stop_reason === "max_tokens") throw new Error("The AI response was too long and got cut off. Please retry.");
    if (!res.parsed_output) throw new Error("The AI returned an unexpected format. Please retry.");
    return res.parsed_output as z.infer<S>;
  } catch (e) {
    throw new Error(describeAnthropicError(e));
  }
}

async function anthropicText(system: string, content: AIPart[], maxTokens: number): Promise<string> {
  try {
    const res = await anthropicClient().beta.messages.create({
      model: aiModel()!,
      max_tokens: maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: toAnthropic(content) }],
    });
    if (res.stop_reason === "refusal") throw new Error("The AI declined this request.");
    return res.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
  } catch (e) {
    throw new Error(describeAnthropicError(e));
  }
}

function describeAnthropicError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "Anthropic API key is invalid. Check ANTHROPIC_API_KEY.";
  if (e instanceof Anthropic.PermissionDeniedError) return "Anthropic API key does not have access to this model. Check AI_MODEL.";
  if (e instanceof Anthropic.NotFoundError) return `AI model "${aiModel()}" was not found. Check AI_MODEL.`;
  if (e instanceof Anthropic.RateLimitError) return "AI rate limit reached. Wait a minute and retry.";
  if (e instanceof Anthropic.BadRequestError) return `AI request was rejected: ${e.message}`;
  if (e instanceof Anthropic.APIError) return `AI service error (${e.status ?? "network"}). Please retry.`;
  if (e instanceof Error) return e.message;
  return "Unknown AI error.";
}

// ───────────────────────── OpenAI (REST, no extra dependency) ─────────────────────────
function toOpenAI(parts: AIPart[]) {
  return parts.map((p) =>
    p.type === "pdf"
      ? { type: "file", file: { filename: p.name, file_data: `data:application/pdf;base64,${p.base64}` } }
      : { type: "text", text: p.text },
  );
}

/** OpenAI strict JSON schema: every object closed and every property required. */
function strictSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strictSchema);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) if (k !== "$schema") out[k] = strictSchema(v);
  if (out.type === "object" && out.properties && typeof out.properties === "object") {
    out.additionalProperties = false;
    out.required = Object.keys(out.properties);
  }
  return out;
}

/** OpenAI-compatible endpoint settings (OpenAI itself, or Groq's hosted open-source models). */
function oaiConfig() {
  if (provider() === "groq") {
    return { label: "Groq", base: "https://api.groq.com/openai/v1", key: groqKey(), keyVar: "GROQ_API_KEY", pdf: false };
  }
  return {
    label: "OpenAI",
    base: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
    key: process.env.OPENAI_API_KEY,
    keyVar: "OPENAI_API_KEY",
    pdf: true,
  };
}

function userContent(parts: AIPart[]) {
  // Groq models are text-only: send PDFs as a note and rely on pasted resume text.
  return oaiConfig().pdf ? toOpenAI(parts) : ollamaText(parts);
}

async function openaiChat(body: Record<string, unknown>) {
  const cfg = oaiConfig();
  let res: Response;
  try {
    res = await fetch(`${cfg.base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({ model: aiModel(), ...body }),
    });
  } catch {
    throw new Error(`Could not reach the ${cfg.label} API. Check your internet connection.`);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg: string = json?.error?.message ?? "";
    if (res.status === 401) throw new Error(`${cfg.label} API key is invalid. Check ${cfg.keyVar}.`);
    if (res.status === 404 || (/model/i.test(msg) && res.status === 400)) throw new Error(`${cfg.label} model "${aiModel()}" is not available: ${msg} Check AI_MODEL.`);
    if (res.status === 413) throw new Error(`The request is too large for ${cfg.label}'s limits. Shorten the job description and retry.`);
    if (res.status === 429) throw new Error(/quota|billing/i.test(msg) ? `${cfg.label} quota exceeded.` : `${cfg.label} rate limit reached. Wait a minute and retry.`);
    const err = new Error(`${cfg.label} error (${res.status}): ${msg || "please retry."}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  const choice = json?.choices?.[0];
  if (choice?.message?.refusal) throw new Error("The AI declined this request. Try manual mode.");
  if (choice?.finish_reason === "length") throw new Error("The AI response was too long and got cut off. Please retry.");
  return String(choice?.message?.content ?? "");
}

async function openaiStructured<S extends z.ZodType>(opts: { system: string; content: AIPart[]; schema: S; maxTokens?: number }): Promise<z.infer<S>> {
  const schema = strictSchema(z.toJSONSchema(opts.schema));
  const messages = [
    { role: "system", content: opts.system },
    { role: "user", content: userContent(opts.content) },
  ];
  let text: string;
  try {
    text = await openaiChat({
      max_completion_tokens: opts.maxTokens ?? 16000,
      messages,
      response_format: { type: "json_schema", json_schema: { name: "result", strict: true, schema } },
    });
  } catch (e) {
    // Some hosted open-source models lack strict JSON-schema mode: fall back to JSON mode + schema in the prompt.
    if ((e as { status?: number }).status !== 400) throw e;
    text = await openaiChat({
      max_completion_tokens: opts.maxTokens ?? 16000,
      messages: [
        { role: "system", content: `${opts.system}\n\nRespond ONLY with a JSON object matching this JSON schema:\n${JSON.stringify(schema)}` },
        messages[1],
      ],
      response_format: { type: "json_object" },
    });
  }
  try {
    return opts.schema.parse(JSON.parse(text)) as z.infer<S>;
  } catch {
    throw new Error("The AI returned an unexpected format. Please retry.");
  }
}

async function openaiText(system: string, content: AIPart[], maxTokens: number): Promise<string> {
  const text = await openaiChat({
    max_completion_tokens: maxTokens,
    messages: [
      { role: "system", content: system },
      { role: "user", content: userContent(content) },
    ],
  });
  return text.trim();
}

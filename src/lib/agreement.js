import { z } from "zod";

const name = z.string().trim().min(1).max(100);
export const agreementSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(160),
  mode: z.enum(["routine", "vagree"]),
  parties: z.array(name).length(2),
  consentAt: z.iso.datetime().nullable(),
  transcript: z.string().max(60000),
  items: z.array(z.object({
    id: z.uuid(), text: z.string().trim().min(1).max(4000), done: z.boolean(),
  })).max(100),
  status: z.enum(["draft", "reviewed"]),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  hasAudio: z.boolean(),
  audioPath: z.string().nullable(),
}).refine(value => !value.hasAudio || Boolean(value.consentAt), {
  message: "Recording consent is required before saving audio.",
}).refine(value => value.status !== "reviewed" || value.items.length > 0, {
  message: "Add at least one checklist point before marking this draft reviewed.",
});

export function createAgreement({ title, mode, parties, transcript, terms, consentAt, hasAudio }) {
  const now = new Date().toISOString();
  return agreementSchema.parse({
    id: crypto.randomUUID(), title, mode, parties, transcript, consentAt, hasAudio,
    audioPath: null, status: "draft", createdAt: now, updatedAt: now,
    items: terms.split(/\r?\n/).map(text => text.trim()).filter(Boolean).map(text => ({
      id: crypto.randomUUID(), text, done: false,
    })),
  });
}

export function reviseAgreement(agreement, changes) {
  const contentChanged = ["title", "parties", "transcript"].some(key =>
    key in changes && JSON.stringify(changes[key]) !== JSON.stringify(agreement[key])) ||
    (changes.items && JSON.stringify(changes.items.map(({ id, text }) => ({ id, text }))) !==
      JSON.stringify(agreement.items.map(({ id, text }) => ({ id, text }))));
  return agreementSchema.parse({
    ...agreement, ...changes, updatedAt: new Date().toISOString(),
    status: contentChanged ? "draft" : (changes.status ?? agreement.status),
  });
}

export function readableError(error) {
  if (error instanceof z.ZodError) return error.issues.map(issue => issue.message).join(" ");
  return error instanceof Error ? error.message : "The operation failed. Please try again.";
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

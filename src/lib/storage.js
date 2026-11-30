import { openDB } from "idb";
import { agreementSchema } from "./agreement.js";

export function createGuestRepository(databaseName = "vachan-guest-v1") {
  let database;
  const db = () => {
    if (!database) database = openDB(databaseName, 1, {
      upgrade(database) { database.createObjectStore("agreements", { keyPath: "id" }); },
      blocked() { console.error("Vachan guest storage upgrade is blocked by another tab."); },
    }).catch(error => { database = undefined; throw error; });
    return database;
  };
  return {
    async list() {
      const rows = await (await db()).getAll("agreements");
      return rows.map(({ agreement }) => agreementSchema.parse(agreement))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async save(document, audioBlob) {
      const agreement = agreementSchema.parse(document);
      const transaction = (await db()).transaction("agreements", "readwrite");
      const previous = await transaction.store.get(agreement.id);
      const audio = audioBlob ?? previous?.audio ?? null;
      if (agreement.hasAudio && !audio) {
        transaction.abort();
        await transaction.done.catch(() => {}); // Aborting is intentional; report the specific error below.
        throw new Error("The recording is missing. Re-record before saving.");
      }
      await transaction.store.put({ id: agreement.id, agreement, audio });
      await transaction.done;
      return agreement;
    },
    async audio(id) {
      const row = await (await db()).get("agreements", id);
      if (!row?.audio) throw new Error("No saved recording was found for this agreement.");
      return row.audio;
    },
    async remove(id) { await (await db()).delete("agreements", id); },
    async clear() { await (await db()).clear("agreements"); },
    async close() { if (database) { (await database).close(); database = undefined; } },
  };
}

function check(result) {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export function createAccountRepository(client, userId) {
  if (!client || !userId) throw new Error("An authenticated account is required for cloud storage.");
  const bucket = client.storage.from("agreement-audio");
  return {
    async list() {
      const rows = check(await client.from("agreements").select("document")
        .eq("user_id", userId).order("updated_at", { ascending: false }));
      return rows.map(row => agreementSchema.parse(row.document));
    },
    async save(document, audioBlob) {
      let agreement = agreementSchema.parse(document);
      let newPath;
      if (audioBlob) {
        newPath = `${userId}/${agreement.id}/${crypto.randomUUID()}`;
        check(await bucket.upload(newPath, audioBlob, {
          contentType: audioBlob.type.split(";")[0] || "application/octet-stream", upsert: false,
        }));
        agreement = { ...agreement, audioPath: newPath, hasAudio: true };
      }
      if (agreement.hasAudio && !agreement.audioPath) throw new Error("This recording has not been uploaded. Save it again.");
      const result = await client.from("agreements").upsert({
        id: agreement.id, user_id: userId, document: agreement, updated_at: agreement.updatedAt,
      }).select("document").single();
      if (result.error) {
        if (newPath) {
          const cleanup = await bucket.remove([newPath]);
          if (cleanup.error) throw new Error(`${result.error.message}. The unattached recording could not be removed: ${cleanup.error.message}`);
        }
        throw new Error(result.error.message);
      }
      return agreementSchema.parse(result.data.document);
    },
    async audio(id) {
      const row = check(await client.from("agreements").select("document")
        .eq("id", id).eq("user_id", userId).single());
      const agreement = agreementSchema.parse(row.document);
      if (!agreement.audioPath) throw new Error("This agreement has no saved recording.");
      return check(await bucket.download(agreement.audioPath));
    },
    async remove(id) {
      const row = check(await client.from("agreements").select("document")
        .eq("id", id).eq("user_id", userId).single());
      const agreement = agreementSchema.parse(row.document);
      if (agreement.audioPath) check(await bucket.remove([agreement.audioPath]));
      check(await client.from("agreements").delete().eq("id", id).eq("user_id", userId));
    },
  };
}

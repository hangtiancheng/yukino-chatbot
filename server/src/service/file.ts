import { isUtf8 } from "node:buffer";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { Code } from "../code";
import { getDb } from "../db/mysql";

export const FILE_LIMIT = 256 * 1024;
export const COLLECTION_LIMIT = 1024 * 1024;
export const FILE_COUNT = 32;

export function documentDirectory(owner: string) {
	if (!owner) throw new Error("Missing document owner");
	return join("uploads", createHash("sha256").update(owner).digest("hex"));
}

export async function listDocuments(directory: string) {
	const files = await readdir(directory, { withFileTypes: true }).catch(
		(error) => {
			if (error.code === "ENOENT") return [];
			throw error;
		},
	);
	return files
		.filter((file) => file.isFile() && /\.(md|txt|json)$/u.test(file.name))
		.map((file) => file.name)
		.sort();
}

export async function uploadFile4rag(
	username: string,
	file: { originalname: string; buffer: Buffer },
): Promise<{ code: Code; filename?: string }> {
	const ext = extname(file.originalname).toLowerCase();
	const data = file.buffer;
	if (data.length > FILE_LIMIT) return { code: Code.DocumentLimit };
	if (
		![".md", ".txt", ".json"].includes(ext) ||
		!isUtf8(data) ||
		data.includes(0) ||
		!data.toString().trim()
	)
		return { code: Code.ParamsInvalid };
	if (ext === ".json") {
		try {
			JSON.parse(data.toString());
		} catch {
			return { code: Code.ParamsInvalid };
		}
	}
	const directory = documentDirectory(username);
	const filename = createHash("sha256").update(data).digest("hex") + ext;
	return getDb().transaction(async (trx) => {
		// Serialize quota checks across servers sharing the upload volume.
		if (!(await trx("users").where({ username }).forUpdate().first("id")))
			return { code: Code.TokenInvalid };
		await mkdir(directory, { recursive: true, mode: 0o700 });
		const files = await listDocuments(directory);
		if (files.includes(filename)) return { code: Code.OK, filename };
		if (files.length >= FILE_COUNT) return { code: Code.DocumentLimit };
		let size = data.length;
		for (const name of files) size += (await stat(join(directory, name))).size;
		if (size > COLLECTION_LIMIT) return { code: Code.DocumentLimit };
		const pending = join(directory, randomUUID());
		try {
			await writeFile(pending, data, { flag: "wx", mode: 0o600 });
			await rename(pending, join(directory, filename));
		} finally {
			await rm(pending, { force: true });
		}
		return { code: Code.OK, filename };
	});
}

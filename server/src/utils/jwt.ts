import jwt from "jsonwebtoken";
import { z } from "zod";
import { getConfig } from "../config";

export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.max(254)
	.pipe(z.email());
const claims = z.object({
	id: z.number().int().positive(),
	username: emailSchema,
	exp: z.number().int().positive(),
});

export function jwtToken(id: number, username: string): string {
	const { key, issuer, subject, hours } = getConfig().jwt;
	return jwt.sign({ id, username }, key, {
		algorithm: "HS256",
		expiresIn: hours * 3600,
		issuer,
		subject,
	});
}

export function parseToken(token: string) {
	const { key, issuer, subject } = getConfig().jwt;
	try {
		return claims.parse(
			jwt.verify(token, key, { algorithms: ["HS256"], issuer, subject }),
		);
	} catch {
		return null;
	}
}

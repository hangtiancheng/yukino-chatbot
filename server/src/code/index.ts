export enum Code {
	OK = 1000,
	ParamsInvalid = 2001,
	UserExist = 2002,
	PasswordError = 2004,
	TokenInvalid = 2006,
	RecordNotFound = 2009,
	TooManyRequests = 2011,
	DocumentLimit = 2012,
	ServerError = 4001,
	ModelError = 5003,
}

const phrases: Record<Code, string> = {
	[Code.OK]: "OK",
	[Code.ParamsInvalid]: "Invalid request",
	[Code.UserExist]: "Email already registered",
	[Code.PasswordError]: "Incorrect email or password",
	[Code.TokenInvalid]: "Sign in again",
	[Code.RecordNotFound]: "Session not found",
	[Code.TooManyRequests]: "Too many requests. Try again later.",
	[Code.DocumentLimit]: "Document or knowledge base limit exceeded",
	[Code.ServerError]: "Server error",
	[Code.ModelError]: "Could not generate an answer",
};

export function codeMessage(code: Code): string {
	return phrases[code];
}

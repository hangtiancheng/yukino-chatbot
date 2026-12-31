import { isAbsolute } from "node:path";
import resolve from "@rollup/plugin-node-resolve";
import typescript from "@rollup/plugin-typescript";
import type { RollupOptions } from "rollup";

export default {
	input: "src/main.ts",
	output: { file: "dist/main.js", format: "esm", sourcemap: true },
	external: (id) => !id.startsWith(".") && !isAbsolute(id),
	plugins: [
		resolve({ extensions: [".ts", ".js"] }),
		typescript({
			tsconfig: "./tsconfig.json",
			include: ["src/**/*.ts"],
			sourceMap: true,
			noEmitOnError: true,
		}),
	],
} satisfies RollupOptions;

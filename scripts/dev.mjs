import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const previewArguments = process.argv.slice(2).flatMap((argument) => {
  if (argument === "--strictPort") return [];
  if (argument === "--host") return ["--hostname"];
  if (argument.startsWith("--host=")) return [argument.replace("--host=", "--hostname=")];
  return [argument];
});
const next = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", ...previewArguments], { stdio: "inherit" });

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => next.kill(signal));
next.on("exit", (code) => { process.exitCode = code ?? 1; });
next.on("error", (error) => { console.error(error.message); process.exitCode = 1; });

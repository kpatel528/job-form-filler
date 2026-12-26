// Makes dist/job-form-filler-<version>.zip with only the files the extension runs. Usage: node tools/package.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
const { version } = JSON.parse(readFileSync(root + "manifest.json", "utf8")), out = `dist/job-form-filler-${version}.zip`;
mkdirSync(root + "dist", { recursive: true });
rmSync(root + out, { force: true });
execFileSync("zip", ["-qrX", out, "manifest.json", "background.js", "fill.js", "profile.html", "profile.css", "profile.js", "queue.html", "queue.js", "guide.html", "guide.css", "guide.js", "guide", "icons", "lib", "vendor", "-x", "*.DS_Store"], { cwd: root });
console.log(out);

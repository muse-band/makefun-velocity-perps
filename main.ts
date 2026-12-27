// Velocity Perps sandbox entrypoint: copies the bind receipt to /output.
// Scoring reads the signed predicted.gg window; nothing else here is scored.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("/output", { recursive: true });
copyFileSync("/bot/PREDICTED.json", "/output/PREDICTED.json");
console.log("PREDICTED.json copied");

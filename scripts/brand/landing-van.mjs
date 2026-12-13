// The full-size source is already 500px wide. Encode once so the public hero
// needs neither an on-demand conversion nor a second request for a larger size.
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const image = name => fileURLToPath(new URL("../../public/images/" + name, import.meta.url));
await sharp(image("van.png")).webp({ quality: 80, effort: 6 }).toFile(image("van.webp"));

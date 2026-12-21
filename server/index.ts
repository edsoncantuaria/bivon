import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { app } from "./app.js";
import { productionWarnings } from "./env.js";

app.use("/*", serveStatic({ root: "./dist" }));
app.get("*", serveStatic({ path: "./dist/index.html" }));

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port }, (info) => {
  process.stdout.write(`bivon listening on ${info.port}\n`);
});
if (process.env["NODE_ENV"] === "production") {
  for (const warning of productionWarnings()) process.stderr.write(`bivon: aviso de configuração — ${warning}\n`);
}

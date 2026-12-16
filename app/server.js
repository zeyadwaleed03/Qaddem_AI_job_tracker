const express = require("express");
const path = require("path");

const app = express();
const appName = process.env.APP_NAME || "app";
let ready = false;

function log(level, message, fields = {}) {
  console.log(JSON.stringify({
    level,
    message,
    app: appName,
    timestamp: new Date().toISOString(),
    ...fields,
  }));
}

app.disable("x-powered-by");
app.use("/images", express.static(path.join(__dirname, "images")));

app.get("/healthz", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/readyz", (req, res) => {
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "starting",
  });
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.use((req, res) => {
  res.status(404).json({ error: "not_found" });
});

let server;

function start() {
  const port = Number(process.env.PORT || 8080);
  server = app.listen(port, "0.0.0.0", () => {
    ready = true;
    log("info", "application_started", { port, readiness: "ready" });
  });

  server.on("request", (req) => {
    log("info", "http_request", {
      method: req.method,
      path: req.url.split("?")[0],
    });
  });

  const shutdown = (signal) => {
    ready = false;
    log("info", "application_shutdown_started", { signal });
    server.close((error) => {
      if (error) {
        log("error", "application_shutdown_failed", { error: error.message });
        process.exitCode = 1;
        return;
      }
      log("info", "application_shutdown_complete");
    });
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
  return server;
}

if (require.main === module) {
  start();
}

module.exports = { app, start };

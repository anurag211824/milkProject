// Production entry (npm start): forces NODE_ENV=production before the config loads,
// so Express also serves the built frontend from one process.
process.env.NODE_ENV = "production";
await import("./server.js");

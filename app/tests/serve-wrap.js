// Enveloppe dist/index.html comme le fait la plateforme de publication.
const fs = require("fs"), path = require("path");
const body = fs.readFileSync(path.join(__dirname, "..", "dist", "index.html"), "utf8");
fs.writeFileSync(path.join(__dirname, "..", "dist", "test.html"), `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>${body}</body></html>`);

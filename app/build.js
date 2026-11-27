// Assemble dist/index.html (page publiée) à partir de src/.
const fs = require("fs"), path = require("path");
const src = p => fs.readFileSync(path.join(__dirname, "src", p), "utf8");
const js = fs.readdirSync(path.join(__dirname, "src")).filter(f => /^\d\d-.*\.js$/.test(f)).sort().map(src).join("\n");
const html = src("app.html").replace("/*LEAFLET_CSS*/", () => src("leaflet.min.css")).replace("//APP_JS", () => js.replace(/<\/script/gi, "<\\/script"));
fs.mkdirSync(path.join(__dirname, "dist"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "dist", "index.html"), html);
fs.copyFileSync(path.join(__dirname, "public", "benin-geo.json"), path.join(__dirname, "dist", "benin-geo.json"));
console.log("dist/index.html", (html.length / 1024).toFixed(1), "Ko");

/* Construit la version artifact (une seule page) : node artifact/build.js → artifact/dist/policy-manager.html */
const fs = require("fs"), path = require("path");
const R = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const MODULES = ["src/config.js", "src/db.js", "src/roles.js", "src/services.js", "src/seed.js", "src/routes.js", "src/documents/index.js", "src/documents/modele.js", "src/documents/pdf.js", "src/documents/html.js", "src/core/format.js", "src/core/branches.js", "src/core/calcul.js", "src/core/coassurance.js", "src/core/workflow.js"];
const CORE = ["format", "branches", "calcul", "coassurance", "workflow"].map(n => R(`src/core/${n}.js`)).join("\n");
const mods = "var __MODULES = {\n" + MODULES.map(m => `${JSON.stringify(m)}: function (module, exports, require, __dirname, __filename) {\n${R(m)}\n}`).join(",\n") + "\n};";
const corps = R("public/index.html").match(/<body>([\s\S]*?)<script/)[1];
const scr = s => s.replace(/<\/script/gi, "<\\/script");
const css = R("public/styles.css") + `
#tpm-stockage{position:fixed;left:max(12px,env(safe-area-inset-left,0px));bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:45;font-size:.75rem;padding:4px 10px;border-radius:999px;background:var(--surface2);color:var(--muted);border:1px solid var(--line);max-width:70vw}
#tpm-stockage.ok{color:var(--ok);background:var(--okbg)}#tpm-stockage.attente{color:var(--warn);background:var(--warnbg)}#tpm-stockage.erreur{color:var(--bad);background:var(--badbg)}
.login{padding-bottom:56px}main{padding-bottom:70px}
code{font-family:ui-monospace,Consolas,monospace;font-size:.85em;background:var(--surface2);padding:1px 4px;border-radius:4px}`;
const page = `<title>Tadagbé Policy Manager</title>
<meta name="theme-color" content="#0f5c4d">
<style>${css}</style>
${corps}
<script src="https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/sql-asm.js"></script>
<script src="https://cdn.jsdelivr.net/npm/pdfkit@0.15.0/js/pdfkit.standalone.js"></script>
<script>${scr(CORE)}</script>
<script>${scr(mods)}
${scr(R("artifact/local.js"))}</script>
<script>${scr(R("public/app.js"))}</script>
`;
fs.mkdirSync(path.join(__dirname, "dist"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "dist", "policy-manager.html"), page);
console.log("artifact/dist/policy-manager.html", (page.length / 1024).toFixed(0), "Ko");

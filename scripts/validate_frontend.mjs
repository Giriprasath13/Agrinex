import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.resolve(here, "../index.html");
const html = fs.readFileSync(htmlPath, "utf8");

const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
let checked = 0;
for (const [full, attrs, source] of blocks) {
  if (/\bsrc\s*=/.test(attrs)) continue;
  const type = (attrs.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1] || "").toLowerCase();
  if (type && !["text/javascript", "application/javascript", "module"].includes(type)) continue;
  if (!source.trim()) continue;
  try {
    new vm.Script(source, { filename: `index.html:inline-script-${checked + 1}` });
    checked++;
  } catch (error) {
    console.error(`Inline script ${checked + 1} failed syntax validation:`);
    console.error(error.message);
    process.exitCode = 1;
  }
}

if (checked === 0) {
  console.error("No inline JavaScript blocks were checked.");
  process.exit(1);
}

// Guard the important user-visible demo and real-account flows from accidental removal.
const required = [
  ["customer sign-in form", 'id="customerLoginForm"'],
  ["farmer sign-in form", 'id="farmerLoginForm"'],
  ["demo credentials", "const DEMO_SHARED_PHONE = '9999999999'"],
  ["focus-to-autofill behavior", "passwordInput?.addEventListener('focus', fillDemoCredentials)"],
  ["sample demo address", "window.useDemoAddress=function()"],
  ["demo order creation", "window.ffLastOrderIsDemo=true"],
  ["real API order path", "body:JSON.stringify({items,address_id:address.id,payment_method:paymentMethod})"],
  ["backend health check", "await api('/health')"],
  ["real auth login preserved", "backendHandlers.authLogin(event,role)"],
  ["real registration preserved", "backendHandlers.authRegister(event,role)"],
  ["farmer sees own demo inventory", "products=allProducts.filter(p=>p.demoOnly===true&&p.farmerId==='farmer-'+currentUser.contact)"],
  ["farmer demo order lifecycle", "window.advanceDemoFarmerOrder=function(orderId)"],
  ["demo orders scoped to farmer", "order.demoMode===true&&"],
  ["farmer demo order table", "window.renderFarmerOrdersTable=function()"],
];

const failures = required.filter(([, needle]) => !html.includes(needle));
if (failures.length) {
  for (const [label] of failures) console.error(`Missing required implementation: ${label}`);
  process.exit(1);
}

if (/async function bootBackend\(\)[\s\S]{0,180}\n\s*return;/.test(html)) {
  console.error("bootBackend contains a premature return before backend synchronization.");
  process.exit(1);
}

console.log(`PASS: ${checked} inline JavaScript blocks parsed successfully.`);
console.log(`PASS: ${required.length} AgriNex functional-flow guards are present.`);

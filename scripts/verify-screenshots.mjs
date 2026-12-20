import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let playwrightPkg;
try {
  playwrightPkg = require("playwright");
} catch {
  playwrightPkg = require("C:\\Users\\LEOX\\.gemini\\antigravity\\scratch\\ziki\\node_modules\\.pnpm\\node_modules\\playwright");
}
const { chromium } = playwrightPkg;

const BASE_URL = (process.argv[2] || process.env.BASE_URL || "http://localhost:3002").replace(/\/$/, "");
const OUT_DIR = path.resolve(
  process.argv[3] ||
    "C:\\Users\\LEOX\\.gemini\\antigravity\\brain\\46dce1db-4e1f-482b-8182-94078ebdf6eb\\scratch\\padibooks-screenshots",
);

fs.mkdirSync(OUT_DIR, { recursive: true });

const CHROME_PATHS = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];

function findExecutablePath() {
  for (const p of CHROME_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const results = {
  baseUrl: BASE_URL,
  outDir: OUT_DIR,
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  overflowChecks: [],
  flows: {},
  screenshots: [],
};

async function checkOverflow(page, label) {
  const info = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  const ok = info.scrollWidth <= info.clientWidth + 1;
  results.overflowChecks.push({ label, ...info, ok });
  return ok;
}

async function shot(page, name, fullPage = true) {
  const file = path.join(OUT_DIR, `${name}.png`);
  await page.screenshot({ path: file, fullPage });
  results.screenshots.push(file);
}

const executablePath = findExecutablePath();
const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

try {
  // 1. Desktop (1440x900)
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const dPage = await desktop.newPage();
  dPage.on("console", (msg) => {
    if (msg.type() === "error") results.consoleErrors.push(`[desktop] ${msg.text()}`);
  });
  dPage.on("pageerror", (err) => results.pageErrors.push(`[desktop] ${err.message}`));
  dPage.on("response", (res) => {
    if (res.status() >= 400 && !res.url().includes("simulate-webhook")) {
      results.failedRequests.push(`[desktop] ${res.status()} ${res.url()}`);
    }
  });

  await dPage.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await checkOverflow(dPage, "landing-1440");
  await shot(dPage, "01-landing-desktop");

  // Hero tabs & language switcher check
  await dPage.getByRole("tab", { name: "WhatsApp paste" }).click();
  const scenarioChanged = await dPage.getByText("Aisha Fabrics").first().isVisible();
  await dPage.getByRole("tab", { name: /Yoruba/i }).click();
  const langChanged = await dPage.getByText("WhatsApp message preview (Yoruba)").isVisible();
  results.flows.landingInteractive = { scenarioChanged, langChanged };

  await dPage.goto(`${BASE_URL}/how-it-works`, { waitUntil: "networkidle" });
  await checkOverflow(dPage, "how-it-works-1440");
  await shot(dPage, "02-how-it-works-desktop");
  await desktop.close();

  // 2. Mobile (390x844) — full trader + judge flow
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mPage = await mobile.newPage();
  mPage.on("console", (msg) => {
    if (msg.type() === "error") results.consoleErrors.push(`[mobile] ${msg.text()}`);
  });
  mPage.on("pageerror", (err) => results.pageErrors.push(`[mobile] ${err.message}`));
  mPage.on("response", (res) => {
    if (res.status() >= 400 && !res.url().includes("simulate-webhook")) {
      results.failedRequests.push(`[mobile] ${res.status()} ${res.url()}`);
    }
  });

  // Landing mobile
  await mPage.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await checkOverflow(mPage, "landing-390");
  await shot(mPage, "03-landing-mobile");

  // Personal empty book mobile
  await mPage.goto(`${BASE_URL}/book`, { waitUntil: "networkidle" });
  await checkOverflow(mPage, "book-empty-390");
  const startsEmpty = await mPage.getByText("Your book is empty and ready").isVisible();
  const noPracticeButtons = (await mPage.getByText("Try a practice sale:").count()) === 0;
  await shot(mPage, "04-book-empty-mobile");

  // Enter a real sale in personal book
  await mPage
    .locator("#intake-text")
    .fill("Mama Ngozi carry 3 bags of rice for 240k, she drop 100k cash, balance 140k Friday");
  await mPage.getByRole("button", { name: "Read this order" }).click();
  await mPage.getByText("Check before saving").waitFor({ timeout: 15000 });
  await shot(mPage, "05-book-review-card-mobile");

  await mPage.getByRole("button", { name: "Save to book" }).click();
  await mPage.getByRole("dialog").waitFor({ timeout: 15000 });
  await shot(mPage, "06-book-drawer-mobile");

  // Check receipt page
  const receiptHref = await mPage.getByRole("link", { name: "Open receipt page" }).getAttribute("href");
  if (receiptHref) {
    await mPage.goto(`${BASE_URL}${receiptHref}`, { waitUntil: "networkidle" });
    await checkOverflow(mPage, "receipt-390");
    await shot(mPage, "07-receipt-mobile");
  }

  results.flows.personalBook = {
    startsEmpty,
    noPracticeButtons,
    savedAndOpenedReceipt: Boolean(receiptHref),
  };

  // Sample shop mobile
  await mPage.goto(`${BASE_URL}/book?mode=sample`, { waitUntil: "networkidle" });
  await checkOverflow(mPage, "sample-book-390");
  const hasSampleBanner = await mPage.getByText(/Sample shop \(practice data\)/i).isVisible();
  await shot(mPage, "08-sample-book-mobile");

  // Open first unpaid sale drawer in sample shop and test fake alert block
  await mPage.getByRole("button", { name: "Details" }).first().click();
  await mPage.getByRole("dialog").waitFor({ timeout: 10000 });
  await mPage.getByRole("button", { name: "Test fake alert block" }).click();
  await mPage.getByText(/Fake alert blocked/i).waitFor({ timeout: 10000 });
  await shot(mPage, "09-sample-fake-alert-blocked-mobile");

  results.flows.sampleShop = { hasSampleBanner, fakeAlertBlocked: true };
  await mobile.close();
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const hasOverflowFail = results.overflowChecks.some((c) => !c.ok);
if (hasOverflowFail || results.pageErrors.length > 0) {
  process.exitCode = 1;
}

// Optional local Chromium UX regression: node tests/browser-onboarding.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const source = process.env.CALLUP_TEST_BASE || fileURLToPath(new URL("../", import.meta.url));
const types = { html: "text/html", js: "text/javascript", css: "text/css", png: "image/png", svg: "image/svg+xml" };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://127.0.0.1").pathname.slice(1) || "index.html";
  if (!/^(?:[\w.-]+\/)*[\w.-]+$/.test(path) || path.split("/").includes("..")) return res.writeHead(400).end();
  try {
    const bytes = await readFile(join(source, path));
    res.writeHead(200, { "Content-Type": types[path.split(".").pop()] || "application/octet-stream", "Cache-Control": "no-store" }).end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
const browser = await chromium.launch(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN, args: ["--no-sandbox", "--disable-dev-shm-usage"] } : {});
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  for (const width of [320, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width === 320 ? 568 : 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(base);
    await page.getByLabel("에이전시 이름").focus();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText("첫 시즌 에이전시");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").textContent(), "사무실 열기");
    await page.evaluate(() => {
      const realSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function() {
        Storage.prototype.setItem = realSet;
        throw new DOMException("quota", "QuotaExceededError");
      };
    });
    await page.keyboard.press("Enter");
    await page.getByRole("alert").waitFor();
    assert.equal(await page.getByLabel("에이전시 이름").inputValue(), "첫 시즌 에이전시");
    assert.equal(await page.locator("#agency").evaluate(el=>el===document.activeElement), true);
    assert.equal(await page.evaluate(()=>localStorage.getItem("callup-save-v1")), null);
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#content").evaluate(el=>el===document.activeElement), true, "office opening must focus the new screen");
    const introduction = page.getByRole("button", { name: /소개서 열기/ });
    await introduction.focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#paper").evaluate(el=>el===document.activeElement), true, "opened report receives focus");
    const close = page.locator('[data-action="close"]');
    await close.focus();
    await page.keyboard.press("Enter");
    assert.equal(await introduction.evaluate(el=>el===document.activeElement), true, "report close restores its original opener");
    await page.getByRole("button", { name: "타이틀로 돌아가기" }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator(".welcome h1").evaluate(el=>el===document.activeElement), true, "title action must focus new screen heading");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").textContent(), "이어하기");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#content").evaluate(el=>el===document.activeElement), true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth), width);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("callup-save-v1")).agency), "첫 시즌 에이전시");
    console.log("PASS", width, "keyboard office → report/return → title → continue; save intact; no overflow");
    await context.close();
  }
  const denied=await browser.newContext();
  await denied.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError');}});});
  const page=await denied.newPage(); await page.goto(base);
  assert(await page.getByRole('button',{name:'저장소 다시 열기'}).isVisible());
  assert.equal(await page.getByRole('button',{name:'원본 저장 파일 보관'}).count(),0);
  assert.equal(await page.getByRole('button',{name:'사무실 열기'}).isDisabled(),true);
  await denied.close();
} finally {
  await browser.close();
  server.close();
}

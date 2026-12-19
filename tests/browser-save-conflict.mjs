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
  const ctx = await browser.newContext({viewport:{width:320,height:568},reducedMotion:"reduce"});
  const a = await ctx.newPage(), b = await ctx.newPage();
  const state = page => page.evaluate(()=>JSON.parse(localStorage.getItem("callup-save-v1")));
  await a.goto(base);
  await a.getByRole("button",{name:"사무실 열기"}).click();
  await b.goto(base);
  await b.getByRole("button",{name:"이어하기"}).click();
  await b.getByLabel("진행할 주 수").selectOption("4");
  await b.getByRole("button",{name:"다음 주 진행"}).click();
  await b.getByText("4주 진행했습니다.",{exact:false}).waitFor();
  assert.equal((await state(b)).week,5);
  const reload = a.getByRole("button",{name:"최신 진행 다시 열기"});
  const warnDisplayed = await reload.isVisible();
  await a.getByRole("button",{name:"다음 주 진행"}).click();
  await a.waitForFunction(() => {
    const next=document.querySelector('[data-action="advance"]');
    return next && !next.disabled;
  });
  assert.equal((await state(b)).week,5,"older tab must not roll back newer week");
  assert.ok(warnDisplayed || await reload.isVisible());
  assert.ok(await reload.evaluate(button => {
    const color = value => value.match(/\d+/g).slice(0,3).map(v => Number(v)/255);
    const luminance = rgb => rgb.map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4)
      .reduce((sum, n, i) => sum + n*[.2126,.7152,.0722][i],0);
    const fg=luminance(color(getComputedStyle(button).color));
    const bg=luminance(color(getComputedStyle(button.closest(".save-conflict")).backgroundColor));
    return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05) >= 4.5;
  }), "reload action requires AA normal text contrast");
  await a.getByRole("button",{name:"타이틀로 돌아가기"}).click();
  assert.equal(await reload.isVisible(), true);
  await a.getByRole("button",{name:"이어하기"}).click();
  await a.getByRole("button",{name:"다음 주 진행"}).click();
  assert.equal((await state(b)).week,5,"title round-trip must not clear stale save protection");
  await reload.click();
  await a.getByRole("button",{name:"이어하기"}).click();
  assert.equal(await a.locator("#content h1").textContent(),"5주차");
  console.log("PASS: stale tabs cannot roll back week 5 via Advance or title navigation; reload opens latest progress");

  await a.evaluate(() => {
    const original=Storage.prototype.setItem;
    window.restoreStorage=()=>{Storage.prototype.setItem=original;};
    Storage.prototype.setItem=function(key,value) {
      if (key==="callup-save-v1") throw new DOMException("fixture capacity", "QuotaExceededError");
      return original.call(this,key,value);
    };
  });
  await a.getByRole("button",{name:"다음 주 진행"}).click();
  await a.getByRole("alert").getByText("저장하지 못했습니다.",{exact:false}).waitFor();
  assert.equal((await state(a)).week,5,"failed write preserves previous snapshot");
  await a.evaluate(()=>window.restoreStorage());
  await a.getByRole("button",{name:"다음 주 진행"}).click();
  await a.getByText("1주 진행했습니다.",{exact:false}).waitFor();
  assert.equal((await state(a)).week,6,"retry advances once once storage recovers");
  console.log("PASS: storage failure leaves week unchanged and retry saves exactly one new week");
} finally {
  await browser.close();
  server.close();
}

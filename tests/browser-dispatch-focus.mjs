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
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const url="http://127.0.0.1:"+server.address().port;
  for (const width of [320,1440]) {
    const page = await browser.newPage({viewport:{width,height:800}});
    await page.goto(url);
    await page.getByRole("button",{name:"사무실 열기"}).click();
    const weeks = page.getByLabel("진행할 주 수");
    await weeks.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Tab");
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      let writes = 0;
      Storage.prototype.setItem = function(key, value) {
        if (key === "callup-save-v1" && ++writes === 2) throw new DOMException("fixture capacity", "QuotaExceededError");
        return original.call(this,key,value);
      };
    });
    await page.keyboard.press("Enter");
    await page.getByText(/저장하지 못했습니다/).waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("callup-save-v1")).week), 2);
    await page.getByText(/1주 진행해 2주차까지 저장/).waitFor({timeout:2000});
    assert.equal(await page.locator(":focus").getAttribute("id"), "weeks");
    assert.equal(await weeks.inputValue(), "1");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.getByText(/3주차 업무를 저장/).waitFor();
    await page.reload();
    await page.getByRole("button",{name:/이어/}).click();
    assert.equal(await page.locator(".masthead > div > small").textContent(), "2026 · 3주차");
    await page.close();
  }
  for(const scale of [100,200]){
    const context=await browser.newContext({viewport:{width:320,height:568},reducedMotion:"reduce"});
    const page=await context.newPage();
    if(scale===200) await page.route("**/src/style.css",async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text())+"\n:root{font-size:200% !important}"});
    });
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("callup-save-v1")));
    await page.goto(url);
    await page.getByLabel("에이전시 이름").fill("SuperLongBaseballAgencyX");
    await page.getByRole("button",{name:"사무실 열기"}).focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button",{name:"스카우트",exact:true}).focus();
    await page.keyboard.press("Enter");
    const dispatch=page.getByRole("button",{name:"한국 스카우트 파견",exact:true});
    await dispatch.focus();
    await page.keyboard.press("Enter");
    await page.getByText("파견을 저장했습니다.",{exact:true}).waitFor();
    const status=page.getByText(/복귀까지 2주/);
    assert.equal(await status.evaluate(el=>el===document.activeElement),true,"successful dispatch focuses the scheduled return status");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").getAttribute("id"),"weeks");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").textContent(),"다음 주 진행");
    await page.keyboard.press("Enter");
    await page.getByText("1주 진행했습니다.",{exact:false}).waitFor();
    assert.equal((await state()).week,2);
    assert.equal((await state()).money,14500000);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    console.log("PASS",scale+"%","scheduled status → weeks → Advance by keyboard; saved exactly once and no overflow");
    await context.close();
  }

  const context=await browser.newContext({viewport:{width:320,height:568}});
  const page=await context.newPage();
  await page.goto(url);
  await page.getByRole("button",{name:"사무실 열기"}).click();
  await page.getByRole("button",{name:"스카우트",exact:true}).click();
  const dispatch=page.getByRole("button",{name:"한국 스카우트 파견",exact:true});
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    window.restoreStorage=()=>{Storage.prototype.setItem=original;};
    Storage.prototype.setItem=function(key,value){
      if(key==="callup-save-v1") throw new DOMException("fixture capacity","QuotaExceededError");
      return original.call(this,key,value);
    };
  });
  await dispatch.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("alert").getByText("저장하지 못했습니다.",{exact:false}).waitFor();
  assert.equal(await dispatch.evaluate(el=>el===document.activeElement),true,"failed dispatch returns to the retry control");
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("callup-save-v1")).missions.length),0);
  await page.evaluate(()=>window.restoreStorage());
  await page.keyboard.press("Enter");
  await page.getByText("파견을 저장했습니다.",{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("callup-save-v1")).missions.length),1);
  console.log("PASS failed save refocuses dispatch; keyboard retry stores one mission");
}finally{
  await browser.close();
  server.close();
}

#!/usr/bin/env node
/**
 * Draws the picture shown when a Talk link is shared (src/app/opengraph-image.jpg, 1200 x 630): the first screen's
 * words and painting. Run it against a running site, for its fonts and styles, when the first screen's look changes:
 *
 *   node scripts/e2e-stack.mjs up && node scripts/og-image.mjs [http://127.0.0.1:3200]
 */
import { chromium } from "@playwright/test";

const site = process.argv[2] || "http://127.0.0.1:3200";
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`${site}/welcome`);
await page.evaluate(() => {
  const words = (cls) => `<p class="big-words ${cls}" style="position:absolute;left:0;top:0;margin:0;font-size:236px">Talk<br>better</p>`;
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;inset:0;z-index:99;background:var(--paper);overflow:hidden";
  el.innerHTML = `
    <p style="position:absolute;left:64px;top:36px;margin:0;font-size:48px;font-weight:700;letter-spacing:-.065em;line-height:1">talk</p>
    <div style="position:absolute;left:64px;top:122px">${words("")}</div>
    <div class="word-strip" style="position:absolute;left:557px;top:0;width:190px;height:630px;overflow:hidden">
      <img src="/art/sky-and-fields.png" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:40% 50%">
      <div style="position:absolute;left:-493px;top:122px">${words("")}</div>
    </div>
    <ol class="dot-steps" style="position:absolute;left:806px;top:190px;font-size:36px;line-height:1.25;width:340px"><li>Talk for a minute</li><li>Hear what to fix</li><li>Say it better</li></ol>
    <p class="serif" style="position:absolute;left:806px;top:478px;margin:0;font-size:36px;font-style:italic;color:var(--muted);white-space:nowrap">Free to try<span style="color:var(--olive)">.</span></p>`;
  document.body.append(el);
});
await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]));
await page.screenshot({ path: "src/app/opengraph-image.jpg", type: "jpeg", quality: 88 });
await browser.close();

import { expect, type Page } from "@playwright/test";

/**
 * Walks the chapter player from the step it's on to the end, the way a learner does: plays what there is to hear,
 * records when asked (the fake microphone talks), picks an answer when there's a choice, and keeps a score below the
 * bar rather than retrying. Returns the step headings it went through.
 */
export async function walkChapter(page: Page, maxSteps = 24): Promise<string[]> {
  const seen: string[] = [];
  const advance = page.getByRole("button", { name: /^(Next|Finish)$/ }).filter({ visible: true }).first();
  const keep = page.getByRole("button", { name: "Keep this score" }).filter({ visible: true });
  for (let i = 0; i < maxSteps; i++) {
    const heading = page.getByRole("heading", { level: 1 }).filter({ visible: true }).first();
    await expect(heading).toBeVisible();
    const title = await heading.innerText();
    if (!(await advance.count())) return seen; // the chapter's end screen
    seen.push(title);

    const play = page.getByRole("button", { name: /^Play/ }).filter({ visible: true });
    if (await play.count()) {
      await play.first().click();
      await expect(advance).toBeEnabled({ timeout: 12_000 }).catch(() => {});
    }
    const record = page.getByRole("button", { name: "Record" }).filter({ visible: true });
    if (!(await advance.isEnabled()) && (await record.count())) {
      await record.click();
      await page.waitForTimeout(4000);
      await page.getByRole("button", { name: "Stop recording" }).click();
      await expect.poll(async () => (await advance.isEnabled()) || (await keep.count()) > 0, { timeout: 60_000, message: `"${title}" was scored` }).toBe(true);
      if (!(await advance.isEnabled())) {
        await keep.click();
        await expect(heading).not.toHaveText(title, { timeout: 15_000 }).catch(() => {});
        continue;
      }
    }
    // A choice: try the answers until one lets the learner move on.
    const choices = page.locator("main button:visible").and(page.locator(":not([aria-label^='Go to step']):not([aria-label^='Play']):not([aria-label^='Pause']):not([aria-label='Next']):not([aria-label='Finish']):not([aria-expanded])"));
    for (let k = 0; !(await advance.isEnabled()) && k < (await choices.count()); k++) {
      await choices.nth(k).click();
      await page.waitForTimeout(800);
    }
    await expect(advance, `"${title}" lets the learner move on`).toBeEnabled({ timeout: 5000 });
    await advance.click();
    await expect(heading).not.toHaveText(title, { timeout: 30_000 }).catch(() => {});
  }
  throw new Error(`The chapter didn't end after ${maxSteps} steps: ${seen.join(" > ")}`);
}

import { describe, expect, it } from "vitest";
import { escapeLink, inAppBrowser, outsideUrl } from "../../src/lib/in-app-browser";

const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID_WV = "Mozilla/5.0 (Linux; Android 15; Pixel 7 Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36";

describe("browsers inside other apps", () => {
  it.each([
    [`${IOS} Mobile/15E148 Instagram 390.0.0.28.85 (iPhone16,2; iOS 18_5)`, "Instagram", "ios"],
    [`${ANDROID_WV} Instagram 390.0.0.43.81 Android`, "Instagram", "android"],
    [`${IOS} Mobile/15E148 [FBAN/FBIOS;FBAV/520.0.0.38.101;FBDV/iPhone16,2]`, "Facebook", "ios"],
    [`${ANDROID_WV} [FB_IAB/FB4A;FBAV/520.0.0.44.99;]`, "Facebook", "android"],
    [`${IOS} Mobile/15E148 musical_ly_40.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store BytedanceWebview/d8a21c6`, "TikTok", "ios"],
    [`${ANDROID_WV} trill_400103 BytedanceWebview/d8a21c6`, "TikTok", "android"],
    [`${IOS} Mobile/15E148 [LinkedInApp]/9.31.1`, "LinkedIn", "ios"],
    [`${IOS} Mobile/15E148`, null, "ios"],
    [ANDROID_WV, null, "android"],
  ])("%s", (ua, app, os) => {
    expect(inAppBrowser(ua)).toEqual({ app, os });
    expect(inAppBrowser(ua, true), "Talk's own app, or Talk on the home screen").toBeNull();
  });

  it.each([
    `${IOS} Version/18.5 Mobile/15E148 Safari/604.1`,
    `${IOS} CriOS/140.0.0.0 Mobile/15E148 Safari/604.1`,
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  ])("leaves real browsers alone: %s", (ua) => expect(inAppBrowser(ua)).toBeNull());

  it("keeps the post's label and the page on the way out", () => {
    expect(outsideUrl("https://talk.test", "/", "utm_source=tiktok&utm_content=video-1")).toBe("https://talk.test/?utm_source=tiktok&utm_content=video-1");
    expect(outsideUrl("https://talk.test", "/signup?next=%2Fplan", "utm_source=x")).toBe("https://talk.test/signup?next=%2Fplan&utm_source=x");
    expect(outsideUrl("https://talk.test", "/", null)).toBe("https://talk.test/");
  });

  it("offers a link out only where the app follows it", () => {
    const url = "https://talk.test/?ref=fb";
    expect(escapeLink({ app: "Facebook", os: "ios" }, url)).toBe("x-safari-https://talk.test/?ref=fb");
    expect(escapeLink({ app: "Instagram", os: "android" }, url)).toBe("intent://talk.test/?ref=fb#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end");
    expect(escapeLink({ app: "Instagram", os: "ios" }, url)).toBeNull();
    expect(escapeLink({ app: "TikTok", os: "android" }, url)).toBeNull();
  });
});

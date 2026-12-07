package app.talk.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.CookieManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.UUID;

/**
 * Free minutes without an account follow the phone, not the install: before the site loads, this sets the cookie
 * talk_device to a hash of an ID that stays the same when the app is deleted and installed again. On Android that is
 * ANDROID_ID, which is fixed per phone, user and app-signing key. The site hashes it again and keeps only that
 * (src/lib/limits/meter.ts). The iPhone half is DeviceId in ios/App/App/SceneDelegate.swift.
 */
@CapacitorPlugin(name = "DeviceId")
public class DeviceIdPlugin extends Plugin {

    @Override
    public void load() {
        // Runs before the bridge loads the first page (Capacitor's Bridge registers plugins, then loads the web view).
        try {
            String site = getBridge().getServerUrl();
            if (site == null) return;
            Uri url = Uri.parse(site);
            boolean secure = "https".equals(url.getScheme());
            String cookie = "talk_device=" + hashed(rawId(getContext())) + "; Path=/; Max-Age=31536000; SameSite=Lax" + (secure ? "; Secure" : "");
            CookieManager cookies = CookieManager.getInstance();
            cookies.setCookie(url.getScheme() + "://" + url.getAuthority(), cookie);
            cookies.flush();
        } catch (Exception ignored) {
            // Without the cookie the site still works; only the per-phone guest limit is missing.
        }
    }

    private static String rawId(Context context) {
        String id = Settings.Secure.getString(context.getContentResolver(), Settings.Secure.ANDROID_ID);
        if (id != null && !id.isEmpty()) return "android:" + id;
        // Very rare: no ANDROID_ID. A random ID kept by the app (doesn't survive a reinstall, but never blocks anyone).
        SharedPreferences prefs = context.getSharedPreferences("talk", Context.MODE_PRIVATE);
        String saved = prefs.getString("device_id", null);
        if (saved == null) {
            saved = UUID.randomUUID().toString();
            prefs.edit().putString("device_id", saved).apply();
        }
        return "random:" + saved;
    }

    private static String hashed(String raw) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(("talk-device:" + raw).getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(digest, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }
}

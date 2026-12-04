package app.talk.mobile;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Google refuses to sign in inside an app's web view, so the Google step opens in a Chrome Custom Tab (the phone's
 * real browser, with its saved Google accounts). The site ends by redirecting to talkapp://auth?token=...; Android
 * hands that address back to this app (intent filter in AndroidManifest.xml) and it goes back to the page.
 * The same plugin exists for iPhone (WebAuthPlugin in ios/App/App/SceneDelegate.swift), so the page has one way in:
 * Capacitor.Plugins.WebAuth.start({ url, scheme }) resolves to { url } or rejects with CANCELLED.
 */
@CapacitorPlugin(name = "WebAuth")
public class WebAuthPlugin extends Plugin {

    private PluginCall pending;
    private String scheme;

    @PluginMethod
    public void start(PluginCall call) {
        String raw = call.getString("url");
        String wanted = call.getString("scheme");
        Uri url = raw == null ? null : Uri.parse(raw);
        if (url == null || wanted == null || wanted.isEmpty() || !allowed(url)) {
            call.reject("url (https) and scheme are needed");
            return;
        }
        cancelPending();
        pending = call;
        scheme = wanted;
        try {
            new CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(getActivity(), url);
        } catch (ActivityNotFoundException noCustomTabs) {
            try {
                getActivity().startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (ActivityNotFoundException noBrowser) {
                pending = null;
                call.reject("There is no web browser on this phone to sign in with.", "NO_BROWSER");
            }
        }
    }

    /** Plain http only for a test site on this machine (TALK_APP_URL in capacitor.config.js). */
    private static boolean allowed(Uri url) {
        if ("https".equals(url.getScheme())) return true;
        String host = url.getHost();
        return "http".equals(url.getScheme()) && ("10.0.2.2".equals(host) || "127.0.0.1".equals(host) || "localhost".equals(host));
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        Uri data = intent == null ? null : intent.getData();
        if (pending == null || data == null || !data.getScheme().equalsIgnoreCase(scheme)) return;
        JSObject result = new JSObject();
        result.put("url", data.toString());
        pending.resolve(result);
        pending = null;
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        // Back in the app without the talkapp:// address: the person closed the browser tab.
        if (pending != null) getActivity().getWindow().getDecorView().postDelayed(this::cancelPending, 1000);
    }

    private void cancelPending() {
        if (pending == null) return;
        pending.reject("cancelled", "CANCELLED");
        pending = null;
    }
}

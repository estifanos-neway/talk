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
 *
 * A talkapp://auth?token=... address that arrives on its own (the "Open the Talk app" button after an email link was
 * opened in the browser) signs the app's web view in through /api/app-auth/claim.
 */
@CapacitorPlugin(name = "WebAuth")
public class WebAuthPlugin extends Plugin {

    private PluginCall pending;
    private String scheme;

    @Override
    public void load() {
        Intent launch = getActivity().getIntent();
        if (launch != null && openFromOutside(launch.getData())) getActivity().setIntent(new Intent(Intent.ACTION_MAIN));
    }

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
        if (pending == null) {
            openFromOutside(data);
            return;
        }
        if (data == null || !data.getScheme().equalsIgnoreCase(scheme)) return;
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

    /** talkapp://auth?token=...&next=... from outside: open /api/app-auth/claim in the web view. */
    private boolean openFromOutside(Uri data) {
        if (data == null || !"talkapp".equals(data.getScheme()) || !"auth".equals(data.getHost())) return false;
        String token = data.getQueryParameter("token");
        if (token == null || token.isEmpty()) return false;
        String next = data.getQueryParameter("next");
        String claim = Uri.parse(getBridge().getServerUrl()).buildUpon().path("/api/app-auth/claim").clearQuery()
            .appendQueryParameter("token", token).appendQueryParameter("next", next == null ? "/" : next).build().toString();
        // After the app's first page starts loading, so this one wins.
        getBridge().getWebView().post(() -> getBridge().getWebView().loadUrl(claim));
        return true;
    }

    private void cancelPending() {
        if (pending == null) return;
        pending.reject("cancelled", "CANCELLED");
        pending = null;
    }
}

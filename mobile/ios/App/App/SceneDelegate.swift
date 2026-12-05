import UIKit
import Capacitor
import AuthenticationServices

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let root = TalkBridgeViewController()
        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = root
        window?.makeKeyAndVisible()
        for context in connectionOptions.urlContexts { root.openAppAuth(context.url) }

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for context in URLContexts { (window?.rootViewController as? TalkBridgeViewController)?.openAppAuth(context.url) }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// The web app's screens, plus Talk's own native helpers.
class TalkBridgeViewController: CAPBridgeViewController {
    private var waitingAuthURL: URL?
    /// iOS can hand the same address over twice (launch options and openURL); a token works once, so claim it once.
    private var lastAuthToken: String?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(WebAuthPlugin())
        if let url = waitingAuthURL {
            waitingAuthURL = nil
            openAppAuth(url)
        }
    }

    /// talkapp://auth?token=...&next=... opened from outside the app (the "Open the Talk app" button after an email
    /// link was opened in Safari): sign the web view in through /api/app-auth/claim (src/lib/accounts/app-auth.ts).
    func openAppAuth(_ url: URL) {
        guard url.scheme == "talkapp", url.host == "auth",
              let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              let token = items.first(where: { $0.name == "token" })?.value, !token.isEmpty else { return }
        guard let bridge = bridge else {
            waitingAuthURL = url
            return
        }
        guard var claim = URLComponents(url: bridge.config.serverURL, resolvingAgainstBaseURL: false) else { return }
        claim.path = "/api/app-auth/claim"
        claim.queryItems = [
            URLQueryItem(name: "token", value: token),
            URLQueryItem(name: "next", value: items.first(where: { $0.name == "next" })?.value ?? "/"),
        ]
        guard let target = claim.url, token != lastAuthToken else { return }
        lastAuthToken = token
        // After the app's first page starts loading, so this one wins.
        DispatchQueue.main.async { [weak self] in _ = self?.webView?.load(URLRequest(url: target)) }
    }
}

/// Google refuses to sign people in inside an app's web view, so the web app asks this plugin to run the Google step in
/// Apple's sign-in sheet (ASWebAuthenticationSession) instead. The sheet opens `url` on Talk's site and closes when the
/// site redirects to `<scheme>://...`; that address (with a one-time token) goes back to the page.
/// From JavaScript: `Capacitor.Plugins.WebAuth.start({ url, scheme })` resolves to `{ url }`.
@objc(WebAuthPlugin)
public class WebAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "WebAuthPlugin"
    public let jsName = "WebAuth"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise)]
    private var session: ASWebAuthenticationSession?

    @objc func start(_ call: CAPPluginCall) {
        // Plain http only for a test site on this machine (TALK_APP_URL in capacitor.config.js).
        guard let raw = call.getString("url"), let url = URL(string: raw),
              url.scheme == "https" || (url.scheme == "http" && ["127.0.0.1", "localhost"].contains(url.host ?? "")),
              let scheme = call.getString("scheme"), !scheme.isEmpty else {
            call.reject("url (https) and scheme are needed")
            return
        }
        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { [weak self] callbackURL, error in
                self?.session = nil
                if let callbackURL = callbackURL {
                    call.resolve(["url": callbackURL.absoluteString])
                } else if let error = error as? ASWebAuthenticationSessionError, error.code == .canceledLogin {
                    call.reject("cancelled", "CANCELLED")
                } else {
                    call.reject(error?.localizedDescription ?? "sign-in failed")
                }
            }
            session.presentationContextProvider = self
            // Share Safari's sign-ins, so someone already signed in to Google there only has to pick an account.
            session.prefersEphemeralWebBrowserSession = false
            self.session = session
            if !session.start() {
                self.session = nil
                call.reject("could not open the sign-in sheet")
            }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        return bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}

import AVFoundation
import Swifter
import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {}

final class StudioSceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = StudioController()
        self.window = window
        window.makeKeyAndVisible()
    }
}

final class StudioController: UIViewController, WKNavigationDelegate, WKDownloadDelegate, WKUIDelegate {
    private let server = HttpServer()
    // A stable origin preserves WebKit's project storage between launches.
    private let home = URL(string: "http://127.0.0.1:38765/")!
    private var exports: [ObjectIdentifier: URL] = [:]

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(WKUserScript(source: "window.afterhoursIPad = true",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: .zero, configuration: config)
        let midi = StudioMIDI(home: home)
        midi.web = web
        let scripts = config.userContentController
        scripts.addScriptMessageHandler(midi, contentWorld: .page, name: "studioMIDI")
        web.navigationDelegate = self
        web.uiDelegate = self
        web.translatesAutoresizingMaskIntoConstraints = false
        view.backgroundColor = .black
        view.addSubview(web)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo: area.topAnchor),
            web.bottomAnchor.constraint(equalTo: area.bottomAnchor), web.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: area.trailingAnchor)])
        do {
            guard let source = Bundle.main.url(forResource: "MIDI", withExtension: "js") else {
                throw CocoaError(.fileNoSuchFile)
            }
            let script = try String(contentsOf: source, encoding: .utf8)
            scripts.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback)
            try? session.setPreferredIOBufferDuration(0.005)
            try serveAssets()
            web.load(URLRequest(url: home))
        } catch {
            let label = UILabel()
            label.text = "Afterhours could not open the studio. " + error.localizedDescription
            label.numberOfLines = 0
            label.textColor = .white
            view = label
        }
    }

    private func serveAssets() throws {
        guard let root = Bundle.main.url(forResource: "Studio", withExtension: nil),
              let files = FileManager.default.enumerator(at: root, includingPropertiesForKeys: [.isRegularFileKey]) else {
            throw CocoaError(.fileNoSuchFile)
        }
        let types = ["js": "text/javascript", "css": "text/css", "html": "text/html; charset=utf-8",
                     "woff2": "font/woff2", "svg": "image/svg+xml", "json": "application/json",
                     "wav": "audio/wav", "flac": "audio/flac"]
        for case let file as URL in files {
            guard try file.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true else { continue }
            let route = String(file.path.dropFirst(root.path.count))
            let handler: (HttpRequest) -> HttpResponse = { _ in
                guard let data = try? Data(contentsOf: file) else { return .notFound }
                return .ok(.data(data, contentType: types[file.pathExtension] ?? "text/plain"))
            }
            server.GET[route] = handler
            if route == "/index.html" { server.GET["/"] = handler }
        }
        server.listenAddressIPv4 = home.host
        try server.start(UInt16(home.port!), forceIPv4: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "Afterhours", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if action.shouldPerformDownload && url?.absoluteString.hasPrefix("blob:" + home.absoluteString) == true {
            decisionHandler(.download)
        } else {
            decisionHandler(url?.scheme == home.scheme && url?.host == home.host && url?.port == home.port ? .allow : .cancel)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false)
            let url = directory.appendingPathComponent((suggestedFilename as NSString).lastPathComponent)
            exports[ObjectIdentifier(download)] = url
            completionHandler(url)
        } catch { completionHandler(nil) }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = exports.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        share.popoverPresentationController?.sourceView = view
        share.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        share.completionWithItemsHandler = { _, _, _, _ in
            try? FileManager.default.removeItem(at: url.deletingLastPathComponent())
        }
        present(share, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let file = exports.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
        }
        let alert = UIAlertController(title: "Export failed", message: error.localizedDescription, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }
}

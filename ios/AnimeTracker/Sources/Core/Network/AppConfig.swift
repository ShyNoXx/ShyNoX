import Foundation

/// Reads deployment configuration from the app's Info.plist.
///
/// `BackendBaseURL` and `BackendAPIKey` are injected at build time via the
/// XcodeGen spec, keeping environment values out of source.
enum AppConfig {
    static var backendBaseURL: URL {
        let raw = Bundle.main.object(forInfoDictionaryKey: "BackendBaseURL") as? String
        return raw.flatMap(URL.init(string:)) ?? URL(string: "http://localhost:8080")!
    }

    static var backendAPIKey: String? {
        let key = Bundle.main.object(forInfoDictionaryKey: "BackendAPIKey") as? String
        return (key?.isEmpty == false) ? key : nil
    }

    static var appVersion: String {
        let v = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0.0"
        let b = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "1"
        return "\(v) (\(b))"
    }
}

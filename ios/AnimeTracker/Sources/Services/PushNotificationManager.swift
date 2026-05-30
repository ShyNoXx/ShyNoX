import Foundation
import UserNotifications
import UIKit

/// Manages APNs permission, device-token registration and notification routing.
///
/// The `AppDelegate` forwards token + delivery callbacks here. On tap, it
/// publishes `pendingAnimeID` which the root view observes to deep-link to the
/// relevant detail screen.
@MainActor
@Observable
final class PushNotificationManager: NSObject {
    enum AuthorizationStatus {
        case notDetermined, denied, authorized, provisional

        var label: String {
            switch self {
            case .notDetermined: return "Not Requested"
            case .denied: return "Denied"
            case .authorized: return "Authorized"
            case .provisional: return "Provisional"
            }
        }
    }

    private let backend: BackendClient

    private(set) var authorizationStatus: AuthorizationStatus = .notDetermined
    private(set) var deviceToken: String?
    /// Set when a notification is tapped; the root view consumes and clears it.
    var pendingAnimeID: Int?

    init(backend: BackendClient) {
        self.backend = backend
        super.init()
    }

    /// Refresh the cached authorization status from the system.
    func refreshAuthorizationStatus() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        authorizationStatus = map(settings.authorizationStatus)
    }

    /// Request notification permission, then register for remote notifications.
    func requestAuthorization() async {
        do {
            let granted = try await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .badge, .sound])
            authorizationStatus = granted ? .authorized : .denied
            if granted {
                UIApplication.shared.registerForRemoteNotifications()
            }
        } catch {
            authorizationStatus = .denied
        }
    }

    // MARK: - AppDelegate callbacks

    /// Called when APNs issues a device token. Forwards it to the backend.
    func didRegister(deviceToken data: Data) {
        let token = data.map { String(format: "%02x", $0) }.joined()
        deviceToken = token
        Task {
            try? await backend.registerDevice(token: token)
        }
    }

    func didFailToRegister(error: Error) {
        // Token registration can fail in the simulator; non-fatal.
        deviceToken = nil
    }

    /// Called when the user taps a notification.
    func handleNotificationTap(userInfo: [AnyHashable: Any]) {
        if let animeId = userInfo["animeId"] as? Int {
            pendingAnimeID = animeId
        } else if let str = userInfo["animeId"] as? String, let animeId = Int(str) {
            pendingAnimeID = animeId
        }
    }

    private func map(_ status: UNAuthorizationStatus) -> AuthorizationStatus {
        switch status {
        case .authorized: return .authorized
        case .denied: return .denied
        case .provisional: return .provisional
        case .ephemeral: return .authorized
        case .notDetermined: return .notDetermined
        @unknown default: return .notDetermined
        }
    }
}

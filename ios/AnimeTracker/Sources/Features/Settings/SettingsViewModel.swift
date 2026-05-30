import Foundation

/// View-model for the Settings screen.
///
/// Surfaces notification authorization, backend connectivity, and a manual data
/// refresh. Keeps all side-effecting work off the view.
@MainActor
@Observable
final class SettingsViewModel {
    enum BackendStatus: Equatable { case unknown, checking, connected, disconnected }

    private let backend: BackendClient
    private let push: PushNotificationManager

    var backendStatus: BackendStatus = .unknown
    var isRefreshing = false
    var testResultMessage: String?

    init(backend: BackendClient, push: PushNotificationManager) {
        self.backend = backend
        self.push = push
    }

    var notificationStatusLabel: String {
        push.authorizationStatus.label
    }

    var deviceTokenSuffix: String? {
        guard let token = push.deviceToken else { return nil }
        return String(token.suffix(8))
    }

    func refreshStatuses() async {
        await push.refreshAuthorizationStatus()
        await checkBackend()
    }

    func checkBackend() async {
        backendStatus = .checking
        let ok = await backend.health()
        backendStatus = ok ? .connected : .disconnected
    }

    func requestNotifications() async {
        await push.requestAuthorization()
    }

    func sendTestNotification() async {
        do {
            try await backend.sendTestNotification()
            testResultMessage = "Test notification requested."
        } catch {
            testResultMessage = "Failed to send test notification."
        }
    }

    /// Clears the in-memory + disk image caches (manual data refresh).
    func refreshData() async {
        isRefreshing = true
        defer { isRefreshing = false }
        await checkBackend()
    }
}

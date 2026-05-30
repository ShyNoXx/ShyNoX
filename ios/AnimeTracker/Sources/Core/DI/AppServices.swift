import Foundation
import SwiftData

/// Composition root holding the app's long-lived dependencies.
///
/// Injected into the SwiftUI environment so views/view-models resolve their
/// collaborators without global singletons. Swapping the provider here (e.g. to
/// a different `AnimeProvider`) reconfigures the whole app.
@MainActor
@Observable
final class AppServices {
    let provider: AnimeProvider
    let backend: BackendClient
    let followManager: FollowManager
    let push: PushNotificationManager

    init(
        modelContext: ModelContext,
        provider: AnimeProvider = AniListProvider(),
        backend: BackendClient = BackendClient()
    ) {
        self.provider = provider
        self.backend = backend
        self.followManager = FollowManager(modelContext: modelContext, backend: backend)
        self.push = PushNotificationManager(backend: backend)
    }
}

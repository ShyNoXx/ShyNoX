import SwiftUI
import SwiftData

/// App entry point.
///
/// Sets up the SwiftData container, constructs the `AppServices` composition
/// root, wires the push manager into the `AppDelegate`, and presents `RootView`.
@main
struct AnimeTrackerApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    /// Shared SwiftData container for the app's local models.
    let modelContainer: ModelContainer

    @State private var services: AppServices

    init() {
        let schema = Schema([FollowedAnime.self, NotificationPreferences.self])
        let configuration = ModelConfiguration(schema: schema, isStoredInMemoryOnly: false)
        do {
            let container = try ModelContainer(for: schema, configurations: [configuration])
            self.modelContainer = container
            let services = AppServices(modelContext: container.mainContext)
            _services = State(initialValue: services)
            AppDelegate.pushManager = services.push
        } catch {
            fatalError("Failed to create ModelContainer: \(error)")
        }
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(services)
                .preferredColorScheme(.dark)
                .tint(Theme.Colors.accent)
        }
        .modelContainer(modelContainer)
    }
}

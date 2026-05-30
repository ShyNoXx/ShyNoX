import SwiftUI

/// Root tab navigation: Home, Following, Settings.
///
/// Owns the deep-link `path` so a tapped notification can push the relevant
/// anime detail from anywhere in the app.
struct RootView: View {
    @Environment(AppServices.self) private var services
    @State private var selectedTab: Tab = .home
    @State private var deepLinkAnimeID: Int?

    enum Tab: Hashable { case home, following, settings }

    var body: some View {
        TabView(selection: $selectedTab) {
            HomeView()
                .tabItem { Label("Home", systemImage: "house.fill") }
                .tag(Tab.home)

            FollowingView()
                .tabItem { Label("Following", systemImage: "bookmark.fill") }
                .tag(Tab.following)

            SettingsView()
                .tabItem { Label("Settings", systemImage: "gearshape.fill") }
                .tag(Tab.settings)
        }
        .tint(Theme.Colors.accent)
        .task {
            await services.push.refreshAuthorizationStatus()
        }
        // React to a tapped notification: jump to Home and present the detail.
        .onChange(of: services.push.pendingAnimeID) { _, newValue in
            guard let id = newValue else { return }
            selectedTab = .home
            deepLinkAnimeID = id
            services.push.pendingAnimeID = nil
        }
        .sheet(item: Binding(
            get: { deepLinkAnimeID.map(IdentifiedInt.init) },
            set: { deepLinkAnimeID = $0?.value }
        )) { identified in
            NavigationStack {
                DetailView(animeId: identified.value, fallback: nil)
            }
            .preferredColorScheme(.dark)
        }
    }
}

/// Wraps an `Int` so it can be used with `.sheet(item:)`.
private struct IdentifiedInt: Identifiable {
    let value: Int
    var id: Int { value }
}

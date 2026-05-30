import SwiftUI
import SwiftData

/// Following screen: grid of followed anime with search + removal.
struct FollowingView: View {
    @Environment(AppServices.self) private var services
    /// SwiftData drives the grid directly so it updates the instant a follow
    /// changes — no manual refresh needed.
    @Query(sort: \FollowedAnime.followedAt, order: .reverse)
    private var followed: [FollowedAnime]

    @State private var searchText = ""
    @State private var selected: FollowedAnime?

    private let columns = Array(
        repeating: GridItem(.flexible(), spacing: Theme.Poster.gridSpacing),
        count: 3
    )

    private var filtered: [FollowedAnime] {
        let query = searchText.trimmingCharacters(in: .whitespaces).lowercased()
        guard !query.isEmpty else { return followed }
        return followed.filter { $0.title.lowercased().contains(query) }
    }

    var body: some View {
        NavigationStack {
            Group {
                if followed.isEmpty {
                    EmptyStateView(
                        systemImage: "bookmark",
                        title: "Nothing Followed Yet",
                        message: "Follow anime to track new episodes and seasons."
                    )
                } else {
                    grid
                }
            }
            .appBackground()
            .navigationTitle("Following")
            .navigationDestination(item: $selected) { item in
                DetailView(
                    animeId: item.animeId,
                    fallback: AnimeSummary(
                        id: item.animeId, title: item.title, posterURL: item.posterURL,
                        bannerURL: nil, status: .unknown, format: nil, seasonLabel: nil
                    )
                )
            }
        }
        .searchable(text: $searchText, prompt: "Search followed")
    }

    private var grid: some View {
        ScrollView {
            LazyVGrid(columns: columns, spacing: Theme.Spacing.lg) {
                ForEach(filtered) { item in
                    Button { selected = item } label: {
                        PosterCard(title: item.title, posterURL: item.posterURL, width: nil)
                    }
                    .buttonStyle(.plain)
                    .contextMenu {
                        Button(role: .destructive) {
                            Task { await services.followManager.unfollow(animeId: item.animeId) }
                        } label: {
                            Label("Remove", systemImage: "trash")
                        }
                    }
                }
            }
            .padding(Theme.Spacing.md)
        }
    }
}

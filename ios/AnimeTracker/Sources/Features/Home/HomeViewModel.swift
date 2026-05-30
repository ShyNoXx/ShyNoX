import Foundation

/// View-model for the Home screen.
///
/// Loads the three catalog rows concurrently and drives search with debounce.
@MainActor
@Observable
final class HomeViewModel {
    enum LoadState: Equatable {
        case idle, loading, loaded, failed(String)
    }

    private let provider: AnimeProvider

    var state: LoadState = .idle
    var trending: [AnimeSummary] = []
    var popular: [AnimeSummary] = []
    var airing: [AnimeSummary] = []

    var searchText = ""
    var searchResults: [AnimeSummary] = []
    var isSearching = false

    private var searchTask: Task<Void, Never>?

    init(provider: AnimeProvider) {
        self.provider = provider
    }

    var isShowingSearchResults: Bool {
        !searchText.trimmingCharacters(in: .whitespaces).isEmpty
    }

    /// Load all catalog rows concurrently. Safe to call repeatedly (pull-to-refresh).
    func load() async {
        state = .loading
        do {
            async let trendingResult = provider.trending()
            async let popularResult = provider.popular()
            async let airingResult = provider.airing()
            (trending, popular, airing) = try await (trendingResult, popularResult, airingResult)
            state = .loaded
        } catch {
            state = .failed((error as? LocalizedError)?.errorDescription ?? "Failed to load anime.")
        }
    }

    /// Debounced search triggered as the user types.
    func searchChanged() {
        searchTask?.cancel()
        let query = searchText.trimmingCharacters(in: .whitespaces)
        guard !query.isEmpty else {
            searchResults = []
            isSearching = false
            return
        }
        searchTask = Task {
            try? await Task.sleep(for: .milliseconds(350))
            guard !Task.isCancelled else { return }
            isSearching = true
            defer { isSearching = false }
            do {
                let results = try await provider.search(query: query)
                guard !Task.isCancelled else { return }
                searchResults = results
            } catch {
                searchResults = []
            }
        }
    }
}

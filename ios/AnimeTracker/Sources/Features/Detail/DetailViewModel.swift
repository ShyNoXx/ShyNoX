import Foundation

/// View-model for the anime Detail screen.
@MainActor
@Observable
final class DetailViewModel {
    enum LoadState: Equatable { case loading, loaded, failed(String) }

    private let provider: AnimeProvider
    private let animeId: Int

    var state: LoadState = .loading
    var detail: AnimeDetail?
    /// Used to render immediately while the full detail loads.
    let fallback: AnimeSummary?

    init(animeId: Int, fallback: AnimeSummary?, provider: AnimeProvider) {
        self.animeId = animeId
        self.fallback = fallback
        self.provider = provider
    }

    func load() async {
        state = .loading
        do {
            if let result = try await provider.detail(id: animeId) {
                detail = result
                state = .loaded
            } else {
                state = .failed("Anime not found.")
            }
        } catch {
            state = .failed((error as? LocalizedError)?.errorDescription ?? "Failed to load details.")
        }
    }

    /// Best-available poster while loading (fallback, then loaded detail).
    var posterURL: URL? { detail?.posterURL ?? fallback?.posterURL }
    var bannerURL: URL? { detail?.bannerURL ?? fallback?.bannerURL }
    var title: String { detail?.title ?? fallback?.title ?? "" }
}

import Foundation
import SwiftData

/// Coordinates the followed-anime list across SwiftData (local) and the backend.
///
/// Local persistence is the source of truth for the UI (instant + offline);
/// backend calls are best-effort so a transient network issue never blocks the
/// user from following/unfollowing locally.
@MainActor
@Observable
final class FollowManager {
    private let modelContext: ModelContext
    private let backend: BackendClient

    /// Set of currently-followed anime ids, kept in memory for O(1) UI lookups.
    private(set) var followedIDs: Set<Int> = []
    var lastError: String?

    init(modelContext: ModelContext, backend: BackendClient) {
        self.modelContext = modelContext
        self.backend = backend
        refreshFollowedIDs()
    }

    func isFollowing(_ animeId: Int) -> Bool {
        followedIDs.contains(animeId)
    }

    /// Follow an anime: persist locally, then sync to the backend.
    func follow(_ anime: AnimeSummary) async {
        guard !followedIDs.contains(anime.id) else { return }
        let model = FollowedAnime(
            animeId: anime.id,
            title: anime.title,
            posterURLString: anime.posterURL?.absoluteString
        )
        modelContext.insert(model)
        save()
        followedIDs.insert(anime.id)

        do {
            try await backend.follow(anime)
        } catch {
            // Local follow stands; surface the sync failure non-fatally.
            lastError = "Followed locally, but backend sync failed."
        }
    }

    /// Unfollow an anime: remove locally, then sync to the backend.
    func unfollow(animeId: Int) async {
        let descriptor = FetchDescriptor<FollowedAnime>(
            predicate: #Predicate { $0.animeId == animeId }
        )
        if let existing = try? modelContext.fetch(descriptor) {
            existing.forEach(modelContext.delete)
            save()
        }
        followedIDs.remove(animeId)

        do {
            try await backend.unfollow(animeId: animeId)
        } catch {
            lastError = "Removed locally, but backend sync failed."
        }
    }

    /// All followed anime, newest first.
    func allFollowed() -> [FollowedAnime] {
        let descriptor = FetchDescriptor<FollowedAnime>(
            sortBy: [SortDescriptor(\.followedAt, order: .reverse)]
        )
        return (try? modelContext.fetch(descriptor)) ?? []
    }

    // MARK: - Private

    private func refreshFollowedIDs() {
        followedIDs = Set(allFollowed().map(\.animeId))
    }

    private func save() {
        do {
            try modelContext.save()
        } catch {
            lastError = "Failed to save changes."
        }
    }
}

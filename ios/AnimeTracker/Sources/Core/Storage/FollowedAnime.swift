import Foundation
import SwiftData

/// SwiftData model for a locally-followed anime.
///
/// Mirrors the backend's `followed_anime` row so the UI can render the Following
/// screen instantly/offline, while the backend keeps its own copy for polling.
@Model
final class FollowedAnime {
    /// AniList media id — unique per anime.
    @Attribute(.unique) var animeId: Int
    var title: String
    var posterURLString: String?
    var followedAt: Date

    init(animeId: Int, title: String, posterURLString: String?, followedAt: Date = .now) {
        self.animeId = animeId
        self.title = title
        self.posterURLString = posterURLString
        self.followedAt = followedAt
    }

    var posterURL: URL? { posterURLString.flatMap(URL.init(string:)) }
}

import Foundation
import SwiftData

/// SwiftData model holding the user's notification preferences.
///
/// A single row exists per install. Defaults to all event types enabled.
@Model
final class NotificationPreferences {
    var newEpisode: Bool
    var seasonAnnouncement: Bool
    var seasonRelease: Bool
    var releaseDateAnnouncement: Bool
    var updatedAt: Date

    init(
        newEpisode: Bool = true,
        seasonAnnouncement: Bool = true,
        seasonRelease: Bool = true,
        releaseDateAnnouncement: Bool = true,
        updatedAt: Date = .now
    ) {
        self.newEpisode = newEpisode
        self.seasonAnnouncement = seasonAnnouncement
        self.seasonRelease = seasonRelease
        self.releaseDateAnnouncement = releaseDateAnnouncement
        self.updatedAt = updatedAt
    }
}

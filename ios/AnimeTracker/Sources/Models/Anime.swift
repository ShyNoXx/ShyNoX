import Foundation

/// Normalised media status, decoupled from any single provider's enum.
enum AnimeStatus: String, Codable, Sendable {
    case notYetReleased = "NOT_YET_RELEASED"
    case releasing = "RELEASING"
    case finished = "FINISHED"
    case hiatus = "HIATUS"
    case cancelled = "CANCELLED"
    case unknown = "UNKNOWN"

    /// Human-friendly label for the UI.
    var label: String {
        switch self {
        case .notYetReleased: return "Not Yet Released"
        case .releasing: return "Currently Airing"
        case .finished: return "Finished"
        case .hiatus: return "On Hiatus"
        case .cancelled: return "Cancelled"
        case .unknown: return "Unknown"
        }
    }
}

/// Lightweight anime representation used by lists, rows and grids.
struct AnimeSummary: Identifiable, Hashable, Sendable {
    let id: Int
    let title: String
    let posterURL: URL?
    let bannerURL: URL?
    let status: AnimeStatus
    let format: String?
    let seasonLabel: String?
}

/// The next scheduled episode.
struct NextEpisode: Hashable, Sendable {
    let episode: Int
    let airingAt: Date
    let timeUntilAiring: TimeInterval

    /// e.g. "Ep 13 in 2d 4h"
    var displayText: String {
        let formatter = DateComponentsFormatter()
        formatter.allowedUnits = [.day, .hour, .minute]
        formatter.unitsStyle = .abbreviated
        formatter.maximumUnitCount = 2
        let remaining = formatter.string(from: max(0, timeUntilAiring)) ?? ""
        return "Ep \(episode) in \(remaining)"
    }
}

/// Full anime detail used by the detail screen.
struct AnimeDetail: Identifiable, Hashable, Sendable {
    let id: Int
    let title: String
    let posterURL: URL?
    let bannerURL: URL?
    let status: AnimeStatus
    let format: String?
    let seasonLabel: String?
    let description: String?
    let episodes: Int?
    let airedEpisodes: Int?
    let nextEpisode: NextEpisode?
    let startDate: String?
    let averageScore: Int?
    let genres: [String]

    /// Convenience projection back to a summary (for follow persistence).
    var summary: AnimeSummary {
        AnimeSummary(
            id: id, title: title, posterURL: posterURL, bannerURL: bannerURL,
            status: status, format: format, seasonLabel: seasonLabel
        )
    }
}

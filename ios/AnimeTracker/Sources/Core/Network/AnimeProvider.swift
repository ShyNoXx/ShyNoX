import Foundation

/// Provider abstraction (iOS side).
///
/// The UI/ViewModels depend only on this protocol, so swapping AniList for
/// another data source (or adding a fallback) requires no view changes —
/// mirroring the backend's provider architecture.
protocol AnimeProvider: Sendable {
    func search(query: String) async throws -> [AnimeSummary]
    func trending() async throws -> [AnimeSummary]
    func popular() async throws -> [AnimeSummary]
    func airing() async throws -> [AnimeSummary]
    func detail(id: Int) async throws -> AnimeDetail?
}

/// Errors surfaced by providers and network clients.
enum NetworkError: LocalizedError {
    case invalidURL
    case requestFailed(status: Int)
    case decoding(Error)
    case transport(Error)
    case upstream(String)

    var errorDescription: String? {
        switch self {
        case .invalidURL: return "Invalid URL."
        case .requestFailed(let status): return "Request failed (HTTP \(status))."
        case .decoding: return "Could not read the server response."
        case .transport: return "Network connection problem."
        case .upstream(let message): return message
        }
    }
}

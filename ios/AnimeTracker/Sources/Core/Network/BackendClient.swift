import Foundation

/// Client for the personal Anime Tracker backend.
///
/// Responsible for registering the APNs device token and syncing follow/unfollow
/// actions so the backend can poll AniList and push notifications. Catalog data
/// does NOT come from here (the app queries AniList directly for responsiveness).
final class BackendClient: Sendable {
    private let baseURL: URL
    private let apiKey: String?
    private let session: URLSession

    init(
        baseURL: URL = AppConfig.backendBaseURL,
        apiKey: String? = AppConfig.backendAPIKey,
        session: URLSession = .shared
    ) {
        self.baseURL = baseURL
        self.apiKey = apiKey
        self.session = session
    }

    // MARK: - Public API

    /// Health check used by the Settings screen's connection indicator.
    func health() async -> Bool {
        guard let request = makeRequest(path: "/health", method: "GET") else { return false }
        guard let (_, response) = try? await session.data(for: request),
              let http = response as? HTTPURLResponse else { return false }
        return (200..<300).contains(http.statusCode)
    }

    /// Register / refresh this device's APNs token.
    func registerDevice(token: String) async throws {
        try await send(path: "/device/register", body: ["token": token, "platform": "ios"])
    }

    /// Tell the backend to start tracking an anime for notifications.
    func follow(_ anime: AnimeSummary) async throws {
        var body: [String: any Sendable] = ["animeId": anime.id, "title": anime.title]
        if let poster = anime.posterURL?.absoluteString { body["posterUrl"] = poster }
        try await send(path: "/anime/follow", body: body)
    }

    /// Tell the backend to stop tracking an anime.
    func unfollow(animeId: Int) async throws {
        try await send(path: "/anime/unfollow", body: ["animeId": animeId])
    }

    /// Request a server-side test push (used by Settings, optional).
    func sendTestNotification() async throws {
        try await send(path: "/notifications/test", body: [:])
    }

    // MARK: - Private

    @discardableResult
    private func send(path: String, body: [String: any Sendable]) async throws -> Data {
        guard var request = makeRequest(path: path, method: "POST") else {
            throw NetworkError.invalidURL
        }
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response): (Data, URLResponse)
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw NetworkError.transport(error)
        }
        guard let http = response as? HTTPURLResponse else {
            throw NetworkError.requestFailed(status: -1)
        }
        guard (200..<300).contains(http.statusCode) else {
            throw NetworkError.requestFailed(status: http.statusCode)
        }
        return data
    }

    private func makeRequest(path: String, method: String) -> URLRequest? {
        guard let url = URL(string: path, relativeTo: baseURL) else { return nil }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let apiKey { request.setValue(apiKey, forHTTPHeaderField: "x-api-key") }
        request.timeoutInterval = 15
        return request
    }
}

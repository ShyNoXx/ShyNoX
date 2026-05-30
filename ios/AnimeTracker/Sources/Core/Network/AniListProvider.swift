import Foundation

/// AniList GraphQL provider for the iOS app.
///
/// Talks directly to the public AniList API for browsing/searching so the app
/// is responsive and doesn't depend on the personal backend for catalog data.
/// The backend is used only for follow-sync + push notifications.
final class AniListProvider: AnimeProvider {
    private let endpoint = URL(string: "https://graphql.anilist.co")!
    private let session: URLSession

    init(session: URLSession = .shared) {
        self.session = session
    }

    // MARK: - Public API

    func search(query: String) async throws -> [AnimeSummary] {
        let data: PageResponse = try await execute(
            query: Queries.search,
            variables: ["search": query, "perPage": 25]
        )
        return data.page.media.map(\.summary)
    }

    func trending() async throws -> [AnimeSummary] {
        try await list(sort: "TRENDING_DESC")
    }

    func popular() async throws -> [AnimeSummary] {
        try await list(sort: "POPULARITY_DESC")
    }

    func airing() async throws -> [AnimeSummary] {
        let data: PageResponse = try await execute(
            query: Queries.airing, variables: ["perPage": 20]
        )
        return data.page.media.map(\.summary)
    }

    func detail(id: Int) async throws -> AnimeDetail? {
        let data: MediaResponse = try await execute(
            query: Queries.detail, variables: ["id": id]
        )
        return data.media?.detail
    }

    // MARK: - Private

    private func list(sort: String) async throws -> [AnimeSummary] {
        let data: PageResponse = try await execute(
            query: Queries.list(sort: sort), variables: ["perPage": 20]
        )
        return data.page.media.map(\.summary)
    }

    private func execute<T: Decodable>(
        query: String,
        variables: [String: any Sendable]
    ) async throws -> T {
        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.httpBody = try JSONSerialization.data(
            withJSONObject: ["query": query, "variables": variables]
        )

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

        do {
            let envelope = try JSONDecoder().decode(GraphQLResponse<T>.self, from: data)
            if let errors = envelope.errors, let first = errors.first {
                throw NetworkError.upstream(first.message)
            }
            guard let payload = envelope.data else {
                throw NetworkError.upstream("Empty response")
            }
            return payload
        } catch let error as NetworkError {
            throw error
        } catch {
            throw NetworkError.decoding(error)
        }
    }
}

// MARK: - GraphQL response decoding

private struct GraphQLResponse<T: Decodable>: Decodable {
    let data: T?
    let errors: [GraphQLError]?
}

private struct GraphQLError: Decodable {
    let message: String
}

private struct PageResponse: Decodable {
    let page: AniListPage
    enum CodingKeys: String, CodingKey { case page = "Page" }
}

private struct MediaResponse: Decodable {
    let media: AniListMedia?
    enum CodingKeys: String, CodingKey { case media = "Media" }
}

private struct AniListPage: Decodable {
    let media: [AniListMedia]
}

/// Raw AniList media, mapped into domain models via `summary` / `detail`.
private struct AniListMedia: Decodable {
    struct Title: Decodable { let romaji: String?; let english: String?; let native: String? }
    struct CoverImage: Decodable { let extraLarge: String?; let large: String?; let medium: String? }
    struct FuzzyDate: Decodable { let year: Int?; let month: Int?; let day: Int? }
    struct Airing: Decodable { let episode: Int; let airingAt: Int; let timeUntilAiring: Int }

    let id: Int
    let title: Title
    let coverImage: CoverImage?
    let bannerImage: String?
    let status: String?
    let format: String?
    let season: String?
    let seasonYear: Int?
    let description: String?
    let episodes: Int?
    let averageScore: Int?
    let genres: [String]?
    let startDate: FuzzyDate?
    let nextAiringEpisode: Airing?

    private var displayTitle: String {
        title.english ?? title.romaji ?? title.native ?? "Untitled"
    }

    private var posterURL: URL? {
        let str = coverImage?.extraLarge ?? coverImage?.large ?? coverImage?.medium
        return str.flatMap(URL.init(string:))
    }

    private var seasonLabel: String? {
        if let season, let seasonYear { return "\(season.capitalized) \(seasonYear)" }
        if let seasonYear { return String(seasonYear) }
        return nil
    }

    private var animeStatus: AnimeStatus {
        status.flatMap(AnimeStatus.init(rawValue:)) ?? .unknown
    }

    private var isoStartDate: String? {
        guard let year = startDate?.year else { return nil }
        let m = String(format: "%02d", startDate?.month ?? 1)
        let d = String(format: "%02d", startDate?.day ?? 1)
        return "\(year)-\(m)-\(d)"
    }

    var summary: AnimeSummary {
        AnimeSummary(
            id: id, title: displayTitle, posterURL: posterURL,
            bannerURL: bannerImage.flatMap(URL.init(string:)),
            status: animeStatus, format: format, seasonLabel: seasonLabel
        )
    }

    var detail: AnimeDetail {
        let next: NextEpisode? = nextAiringEpisode.map {
            NextEpisode(
                episode: $0.episode,
                airingAt: Date(timeIntervalSince1970: TimeInterval($0.airingAt)),
                timeUntilAiring: TimeInterval($0.timeUntilAiring)
            )
        }
        let aired: Int? = next.map { max(0, $0.episode - 1) } ?? (animeStatus == .finished ? episodes : nil)
        return AnimeDetail(
            id: id, title: displayTitle, posterURL: posterURL,
            bannerURL: bannerImage.flatMap(URL.init(string:)),
            status: animeStatus, format: format, seasonLabel: seasonLabel,
            description: description?.strippedHTML, episodes: episodes,
            airedEpisodes: aired, nextEpisode: next, startDate: isoStartDate,
            averageScore: averageScore, genres: genres ?? []
        )
    }
}

import Foundation

/// AniList GraphQL query documents, mirroring the backend's queries so both
/// sides consume identical fields.
enum Queries {
    private static let summaryFields = """
      id
      title { romaji english native }
      coverImage { extraLarge large medium }
      bannerImage
      status
      format
      season
      seasonYear
    """

    private static let detailFields = """
      \(summaryFields)
      description(asHtml: false)
      episodes
      averageScore
      genres
      startDate { year month day }
      nextAiringEpisode { episode airingAt timeUntilAiring }
    """

    static let search = """
      query Search($search: String!, $perPage: Int!) {
        Page(perPage: $perPage) {
          media(search: $search, type: ANIME, sort: SEARCH_MATCH) { \(summaryFields) }
        }
      }
    """

    static func list(sort: String) -> String {
        """
        query List($perPage: Int!) {
          Page(perPage: $perPage) {
            media(type: ANIME, sort: \(sort), isAdult: false) { \(summaryFields) }
          }
        }
        """
    }

    static let airing = """
      query Airing($perPage: Int!) {
        Page(perPage: $perPage) {
          media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) { \(summaryFields) }
        }
      }
    """

    static let detail = """
      query Detail($id: Int!) {
        Media(id: $id, type: ANIME) { \(detailFields) }
      }
    """
}

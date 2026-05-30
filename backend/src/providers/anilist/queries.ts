/**
 * AniList GraphQL query documents and shared field fragments.
 * Kept separate from the client so they're easy to read and maintain.
 */

const MEDIA_SUMMARY_FIELDS = `
  id
  title { romaji english native }
  coverImage { extraLarge large medium }
  bannerImage
  status
  format
  season
  seasonYear
`;

const MEDIA_DETAIL_FIELDS = `
  ${MEDIA_SUMMARY_FIELDS}
  description(asHtml: false)
  episodes
  averageScore
  genres
  startDate { year month day }
  nextAiringEpisode { episode airingAt timeUntilAiring }
`;

export const SEARCH_QUERY = `
  query Search($search: String!, $perPage: Int!) {
    Page(perPage: $perPage) {
      media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
        ${MEDIA_SUMMARY_FIELDS}
      }
    }
  }
`;

export const LIST_QUERY = (sort: string) => `
  query List($perPage: Int!) {
    Page(perPage: $perPage) {
      media(type: ANIME, sort: ${sort}, isAdult: false) {
        ${MEDIA_SUMMARY_FIELDS}
      }
    }
  }
`;

export const AIRING_QUERY = `
  query Airing($perPage: Int!) {
    Page(perPage: $perPage) {
      media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) {
        ${MEDIA_SUMMARY_FIELDS}
      }
    }
  }
`;

export const DETAIL_QUERY = `
  query Detail($id: Int!) {
    Media(id: $id, type: ANIME) {
      ${MEDIA_DETAIL_FIELDS}
    }
  }
`;

export const DETAILS_BATCH_QUERY = `
  query DetailsBatch($ids: [Int!], $perPage: Int!) {
    Page(perPage: $perPage) {
      media(id_in: $ids, type: ANIME) {
        ${MEDIA_DETAIL_FIELDS}
      }
    }
  }
`;

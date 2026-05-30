import SwiftUI

/// A large rounded anime poster card with title — the core visual unit.
///
/// Pass an explicit `width` for fixed horizontal rows, or `nil` for flexible
/// grid cells where the enclosing `LazyVGrid` dictates the width.
struct PosterCard: View {
    let title: String
    let posterURL: URL?
    var width: CGFloat? = Theme.Poster.rowWidth

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            poster
            Text(title)
                .font(Theme.Typography.cardTitle)
                .foregroundStyle(Theme.Colors.textPrimary)
                .lineLimit(2)
                .frame(maxWidth: width == nil ? .infinity : width, alignment: .leading)
        }
        .frame(width: width)
    }

    @ViewBuilder
    private var poster: some View {
        let shape = RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous)
        Group {
            if let width {
                CachedAsyncImage(url: posterURL).frame(width: width, height: width * 1.5)
            } else {
                // Flexible: maintain the 2:3 poster aspect ratio inside the cell.
                CachedAsyncImage(url: posterURL).aspectRatio(2.0 / 3.0, contentMode: .fit)
            }
        }
        .clipShape(shape)
        .overlay(shape.stroke(Theme.Colors.separator, lineWidth: 0.5))
        .shadow(color: .black.opacity(0.4), radius: 6, y: 4)
    }
}

/// A horizontally-scrolling section of poster cards.
struct PosterRow: View {
    let title: String
    let items: [AnimeSummary]
    let onSelect: (AnimeSummary) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            Text(title)
                .font(Theme.Typography.sectionHeader)
                .foregroundStyle(Theme.Colors.textPrimary)
                .padding(.horizontal, Theme.Spacing.md)

            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(spacing: Theme.Spacing.md) {
                    ForEach(items) { item in
                        Button { onSelect(item) } label: {
                            PosterCard(title: item.title, posterURL: item.posterURL)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, Theme.Spacing.md)
            }
        }
    }
}

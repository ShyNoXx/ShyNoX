import SwiftUI

/// Lazy-loading remote image with a two-tier (memory + disk) cache.
///
/// Built on a shared `ImageLoader` actor so the same URL is never fetched or
/// decoded twice, keeping fast-scrolling poster rows smooth. Falls back to a
/// placeholder while loading and on failure.
struct CachedAsyncImage: View {
    let url: URL?
    var contentMode: ContentMode = .fill

    @State private var image: UIImage?
    @State private var isLoading = false

    var body: some View {
        ZStack {
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .aspectRatio(contentMode: contentMode)
                    .transition(.opacity)
            } else {
                placeholder
            }
        }
        .task(id: url) { await load() }
    }

    private var placeholder: some View {
        ZStack {
            Theme.Colors.surfaceElevated
            if isLoading {
                ProgressView().tint(Theme.Colors.textTertiary)
            } else {
                Image(systemName: "photo")
                    .font(.system(size: 28))
                    .foregroundStyle(Theme.Colors.textTertiary)
            }
        }
    }

    private func load() async {
        guard let url else { return }
        if let cached = await ImageLoader.shared.cachedImage(for: url) {
            image = cached
            return
        }
        isLoading = true
        defer { isLoading = false }
        if let loaded = await ImageLoader.shared.image(for: url) {
            withAnimation(.easeIn(duration: 0.2)) { image = loaded }
        }
    }
}

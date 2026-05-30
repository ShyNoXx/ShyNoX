import SwiftUI

/// Minimal anime detail screen with a follow/unfollow action.
struct DetailView: View {
    @Environment(AppServices.self) private var services
    @State private var viewModel: DetailViewModel?

    let animeId: Int
    let fallback: AnimeSummary?

    var body: some View {
        ScrollView {
            if let viewModel {
                content(viewModel)
            } else {
                LoadingView().frame(height: 400)
            }
        }
        .appBackground()
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if viewModel == nil {
                let vm = DetailViewModel(animeId: animeId, fallback: fallback, provider: services.provider)
                viewModel = vm
                await vm.load()
            }
        }
    }

    @ViewBuilder
    private func content(_ vm: DetailViewModel) -> some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.lg) {
            header(vm)

            VStack(alignment: .leading, spacing: Theme.Spacing.lg) {
                followButton(vm)

                switch vm.state {
                case .loading:
                    LoadingView().frame(height: 120)
                case .failed(let message):
                    ErrorStateView(message: message) { Task { await vm.load() } }
                        .frame(height: 160)
                case .loaded:
                    if let detail = vm.detail { details(detail) }
                }
            }
            .padding(.horizontal, Theme.Spacing.md)
        }
        .padding(.bottom, Theme.Spacing.xl)
    }

    // MARK: - Sections

    private func header(_ vm: DetailViewModel) -> some View {
        ZStack(alignment: .bottomLeading) {
            CachedAsyncImage(url: vm.bannerURL ?? vm.posterURL)
                .frame(height: 240)
                .frame(maxWidth: .infinity)
                .clipped()
                .overlay(
                    LinearGradient(
                        colors: [.clear, Theme.Colors.background],
                        startPoint: .top, endPoint: .bottom
                    )
                )

            HStack(alignment: .bottom, spacing: Theme.Spacing.md) {
                CachedAsyncImage(url: vm.posterURL)
                    .frame(width: 100, height: 150)
                    .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous))
                    .shadow(radius: 8, y: 4)

                Text(vm.title)
                    .font(Theme.Typography.title)
                    .foregroundStyle(Theme.Colors.textPrimary)
                    .lineLimit(3)
            }
            .padding(.horizontal, Theme.Spacing.md)
            .padding(.bottom, Theme.Spacing.sm)
        }
    }

    @ViewBuilder
    private func followButton(_ vm: DetailViewModel) -> some View {
        let isFollowing = services.followManager.isFollowing(animeId)
        if isFollowing {
            Button {
                Task { await services.followManager.unfollow(animeId: animeId) }
            } label: {
                Label("Following", systemImage: "checkmark")
            }
            .buttonStyle(SecondaryButtonStyle())
        } else {
            Button {
                let summary = vm.detail?.summary ?? fallback
                if let summary { Task { await services.followManager.follow(summary) } }
            } label: {
                Label("Follow", systemImage: "bell.fill")
            }
            .buttonStyle(AccentButtonStyle())
            .disabled(vm.detail == nil && fallback == nil)
        }
    }

    @ViewBuilder
    private func details(_ detail: AnimeDetail) -> some View {
        // Status + next episode
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            infoRow(label: "Status", value: detail.status.label)
            if let next = detail.nextEpisode {
                infoRow(label: "Next Episode", value: next.displayText)
            } else if let aired = detail.airedEpisodes, let total = detail.episodes {
                infoRow(label: "Episodes", value: "\(aired) / \(total)")
            }
            if let season = detail.seasonLabel {
                infoRow(label: "Season", value: season)
            }
            if let score = detail.averageScore {
                infoRow(label: "Score", value: "\(score)%")
            }
        }
        .padding(Theme.Spacing.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.Colors.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.card))

        if !detail.genres.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: Theme.Spacing.sm) {
                    ForEach(detail.genres, id: \.self) { genre in
                        Text(genre)
                            .font(Theme.Typography.caption)
                            .foregroundStyle(Theme.Colors.textSecondary)
                            .padding(.vertical, 6)
                            .padding(.horizontal, 12)
                            .background(Theme.Colors.surfaceElevated, in: Capsule())
                    }
                }
            }
        }

        if let description = detail.description, !description.isEmpty {
            Text("Synopsis")
                .font(Theme.Typography.sectionHeader)
                .foregroundStyle(Theme.Colors.textPrimary)
            Text(description)
                .font(Theme.Typography.body)
                .foregroundStyle(Theme.Colors.textSecondary)
        }
    }

    private func infoRow(label: String, value: String) -> some View {
        HStack {
            Text(label)
                .font(Theme.Typography.caption)
                .foregroundStyle(Theme.Colors.textSecondary)
            Spacer()
            Text(value)
                .font(Theme.Typography.body)
                .foregroundStyle(Theme.Colors.textPrimary)
        }
    }
}

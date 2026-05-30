import SwiftUI

/// Home screen: search bar + Trending / Popular / Currently Airing rows.
struct HomeView: View {
    @Environment(AppServices.self) private var services
    @State private var viewModel: HomeViewModel?
    @State private var selected: AnimeSummary?

    var body: some View {
        NavigationStack {
            Group {
                if let viewModel {
                    content(viewModel)
                } else {
                    LoadingView()
                }
            }
            .appBackground()
            .navigationTitle("Anime Tracker")
            .navigationDestination(item: $selected) { anime in
                DetailView(animeId: anime.id, fallback: anime)
            }
        }
        .task {
            if viewModel == nil {
                let vm = HomeViewModel(provider: services.provider)
                viewModel = vm
                await vm.load()
            }
        }
    }

    @ViewBuilder
    private func content(_ vm: HomeViewModel) -> some View {
        @Bindable var vm = vm
        ScrollView {
            VStack(alignment: .leading, spacing: Theme.Spacing.lg) {
                searchBar(vm)

                if vm.isShowingSearchResults {
                    searchResults(vm)
                } else {
                    switch vm.state {
                    case .loading, .idle:
                        LoadingView().frame(height: 300)
                    case .failed(let message):
                        ErrorStateView(message: message) { Task { await vm.load() } }
                            .frame(height: 300)
                    case .loaded:
                        catalog(vm)
                    }
                }
            }
            .padding(.vertical, Theme.Spacing.md)
        }
        .scrollDismissesKeyboard(.immediately)
        .refreshable { await vm.load() }
    }

    private func searchBar(_ vm: Bindable<HomeViewModel>) -> some View {
        HStack(spacing: Theme.Spacing.sm) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(Theme.Colors.textSecondary)
            TextField("Search anime", text: vm.searchText)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .foregroundStyle(Theme.Colors.textPrimary)
                .onChange(of: vm.wrappedValue.searchText) { _, _ in
                    vm.wrappedValue.searchChanged()
                }
            if !vm.wrappedValue.searchText.isEmpty {
                Button { vm.wrappedValue.searchText = ""; vm.wrappedValue.searchChanged() } label: {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundStyle(Theme.Colors.textTertiary)
                }
            }
        }
        .padding(Theme.Spacing.md)
        .background(Theme.Colors.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.button))
        .padding(.horizontal, Theme.Spacing.md)
    }

    @ViewBuilder
    private func searchResults(_ vm: HomeViewModel) -> some View {
        if vm.isSearching {
            LoadingView().frame(height: 200)
        } else if vm.searchResults.isEmpty {
            EmptyStateView(
                systemImage: "magnifyingglass",
                title: "No Results",
                message: "Try a different title."
            )
            .frame(height: 200)
        } else {
            LazyVGrid(
                columns: Array(repeating: GridItem(.flexible(), spacing: Theme.Poster.gridSpacing), count: 3),
                spacing: Theme.Spacing.lg
            ) {
                ForEach(vm.searchResults) { anime in
                    Button { selected = anime } label: {
                        PosterCard(title: anime.title, posterURL: anime.posterURL, width: nil)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, Theme.Spacing.md)
        }
    }

    @ViewBuilder
    private func catalog(_ vm: HomeViewModel) -> some View {
        if !vm.trending.isEmpty {
            PosterRow(title: "Trending Now", items: vm.trending) { selected = $0 }
        }
        if !vm.popular.isEmpty {
            PosterRow(title: "Popular", items: vm.popular) { selected = $0 }
        }
        if !vm.airing.isEmpty {
            PosterRow(title: "Currently Airing", items: vm.airing) { selected = $0 }
        }
    }
}

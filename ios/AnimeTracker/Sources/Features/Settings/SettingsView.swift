import SwiftUI

/// Settings screen: notification permission, backend status, manual refresh,
/// and app version.
struct SettingsView: View {
    @Environment(AppServices.self) private var services
    @State private var viewModel: SettingsViewModel?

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
            .navigationTitle("Settings")
        }
        .task {
            if viewModel == nil {
                let vm = SettingsViewModel(backend: services.backend, push: services.push)
                viewModel = vm
                await vm.refreshStatuses()
            }
        }
    }

    @ViewBuilder
    private func content(_ vm: SettingsViewModel) -> some View {
        List {
            notificationsSection(vm)
            backendSection(vm)
            dataSection(vm)
            aboutSection
        }
        .scrollContentBackground(.hidden)
        .listStyle(.insetGrouped)
    }

    // MARK: - Sections

    private func notificationsSection(_ vm: SettingsViewModel) -> some View {
        Section {
            statusRow(
                title: "Permission",
                value: vm.notificationStatusLabel,
                color: vm.notificationStatusLabel == "Authorized" ? Theme.Colors.success : Theme.Colors.warning
            )
            if let suffix = vm.deviceTokenSuffix {
                statusRow(title: "Device Token", value: "…\(suffix)", color: Theme.Colors.textSecondary)
            }
            if services.push.authorizationStatus != .authorized {
                Button("Enable Notifications") {
                    Task { await vm.requestNotifications() }
                }
                .foregroundStyle(Theme.Colors.accent)
            }
            Button("Send Test Notification") {
                Task { await vm.sendTestNotification() }
            }
            .foregroundStyle(Theme.Colors.accent)
            if let message = vm.testResultMessage {
                Text(message)
                    .font(Theme.Typography.caption)
                    .foregroundStyle(Theme.Colors.textSecondary)
            }
        } header: {
            Text("Notifications")
        }
        .listRowBackground(Theme.Colors.surface)
    }

    private func backendSection(_ vm: SettingsViewModel) -> some View {
        Section {
            statusRow(
                title: "Connection",
                value: backendLabel(vm.backendStatus),
                color: backendColor(vm.backendStatus)
            )
            Button("Check Connection") {
                Task { await vm.checkBackend() }
            }
            .foregroundStyle(Theme.Colors.accent)
        } header: {
            Text("Backend")
        }
        .listRowBackground(Theme.Colors.surface)
    }

    private func dataSection(_ vm: SettingsViewModel) -> some View {
        Section {
            Button {
                Task { await vm.refreshData() }
            } label: {
                HStack {
                    Text("Refresh Data")
                    Spacer()
                    if vm.isRefreshing { ProgressView().tint(Theme.Colors.accent) }
                }
            }
            .foregroundStyle(Theme.Colors.accent)
        } header: {
            Text("Data")
        }
        .listRowBackground(Theme.Colors.surface)
    }

    private var aboutSection: some View {
        Section {
            statusRow(title: "Version", value: AppConfig.appVersion, color: Theme.Colors.textSecondary)
        } header: {
            Text("About")
        }
        .listRowBackground(Theme.Colors.surface)
    }

    // MARK: - Helpers

    private func statusRow(title: String, value: String, color: Color) -> some View {
        HStack {
            Text(title).foregroundStyle(Theme.Colors.textPrimary)
            Spacer()
            Text(value).foregroundStyle(color)
        }
    }

    private func backendLabel(_ status: SettingsViewModel.BackendStatus) -> String {
        switch status {
        case .unknown: return "Unknown"
        case .checking: return "Checking…"
        case .connected: return "Connected"
        case .disconnected: return "Disconnected"
        }
    }

    private func backendColor(_ status: SettingsViewModel.BackendStatus) -> Color {
        switch status {
        case .connected: return Theme.Colors.success
        case .disconnected: return Theme.Colors.accent
        default: return Theme.Colors.textSecondary
        }
    }
}

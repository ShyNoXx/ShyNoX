import SwiftUI

/// Central design tokens for the Netflix-inspired, dark-only UI.
///
/// All colors, spacing, radii and typography live here so the look stays
/// consistent and is trivial to retune in one place.
enum Theme {

    // MARK: Colors

    enum Colors {
        /// Near-black app background.
        static let background = Color(red: 0.04, green: 0.04, blue: 0.05)
        /// Slightly lighter surface for cards / sheets.
        static let surface = Color(red: 0.10, green: 0.10, blue: 0.12)
        static let surfaceElevated = Color(red: 0.15, green: 0.15, blue: 0.17)
        /// Signature red accent.
        static let accent = Color(red: 0.90, green: 0.10, blue: 0.16)
        static let accentPressed = Color(red: 0.72, green: 0.08, blue: 0.13)
        static let textPrimary = Color.white
        static let textSecondary = Color.white.opacity(0.65)
        static let textTertiary = Color.white.opacity(0.40)
        static let separator = Color.white.opacity(0.08)
        static let success = Color(red: 0.20, green: 0.78, blue: 0.35)
        static let warning = Color(red: 0.95, green: 0.62, blue: 0.07)
    }

    // MARK: Spacing

    enum Spacing {
        static let xs: CGFloat = 4
        static let sm: CGFloat = 8
        static let md: CGFloat = 16
        static let lg: CGFloat = 24
        static let xl: CGFloat = 32
    }

    // MARK: Radii

    enum Radius {
        static let card: CGFloat = 12
        static let button: CGFloat = 10
        static let pill: CGFloat = 999
    }

    // MARK: Typography

    enum Typography {
        static let largeTitle = Font.system(size: 32, weight: .heavy, design: .rounded)
        static let title = Font.system(size: 24, weight: .bold, design: .rounded)
        static let sectionHeader = Font.system(size: 20, weight: .bold, design: .rounded)
        static let body = Font.system(size: 16, weight: .regular)
        static let caption = Font.system(size: 13, weight: .medium)
        static let cardTitle = Font.system(size: 14, weight: .semibold)
    }

    // MARK: Poster sizing

    enum Poster {
        static let rowWidth: CGFloat = 130
        static let rowHeight: CGFloat = 195 // 2:3 aspect ratio
        static let gridSpacing: CGFloat = 12
    }
}

extension View {
    /// Applies the standard dark app background, ignoring safe areas.
    func appBackground() -> some View {
        background(Theme.Colors.background.ignoresSafeArea())
    }
}

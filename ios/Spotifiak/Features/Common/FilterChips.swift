import SwiftUI

/// Spotify's filter pills; tapping the selected one clears it.
struct FilterChips<Kind: Hashable & CaseIterable & RawRepresentable<String>>: View where Kind.AllCases: RandomAccessCollection {
    @Binding var selection: Kind?

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(Kind.allCases, id: \.self) { kind in
                    Button { selection = selection == kind ? nil : kind } label: {
                        Text(kind.rawValue)
                            .font(.footnote)
                            .foregroundStyle(selection == kind ? .black : .white)
                            .padding(.horizontal, 14)
                            .frame(height: 32)
                            .background(selection == kind ? Theme.green : Theme.elevated, in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(selection == kind ? .isSelected : [])
                }
            }
            .padding(.horizontal)
        }
    }
}

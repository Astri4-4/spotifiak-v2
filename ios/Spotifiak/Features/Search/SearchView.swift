import SpotifiakCore
import SwiftUI

/// Searches as the user types (300 ms debounce): titles, albums, playlists (own and public), podcasts,
/// Deezer (to download), artists.
struct SearchView: View {
    @Environment(Session.self) private var session
    @Environment(PlayerEngine.self) private var player
    @State private var query = ""
    @State private var results: SearchResults?
    /// From the podcast directory; empty when it doesn't answer.
    @State private var podcasts: [PodcastSearchResult] = []
    /// Downloadable through deemix; nil when deemix doesn't answer.
    @State private var deezer: [DeezerTrack]?
    @State private var deezerAlbums: [DeezerAlbum] = []
    @State private var deezerArtists: [DeezerArtist] = []
    /// One kind of result; nil shows a few of each.
    @State private var filter: Filter?
    /// Downloads started during this search, by "track:<id>", "album:<id>", "artist:<id>".
    @State private var started: [String: DownloadState] = [:]
    /// Asked before downloading a whole discography.
    @State private var confirmingArtist: DeezerArtist?
    @State private var error: String?
    @State private var attempt = 0
    @FocusState private var focused: Bool
    /// The library's artists, as the "Parcourir tout" tiles shown before typing.
    @State private var browse: [Artist] = []
    @State private var genres: [Genre] = []
    @State private var recent: [String] = []

    enum Filter: String, CaseIterable {
        case artists = "Artistes", tracks = "Titres", albums = "Albums", playlists = "Playlists", podcasts = "Podcasts",
             deezer = "À télécharger"
    }

    private var trimmed: String { query.trimmingCharacters(in: .whitespaces) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    Text("Rechercher").font(.title.bold())
                    Spacer()
                    NavigationLink(value: Route.downloads) {
                        Image(systemName: "arrow.down.circle").font(.title2).frame(width: 44, height: 44)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Téléchargements")
                }
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").font(.title3.weight(.semibold))
                    TextField("", text: $query, prompt: Text("Que souhaitez-vous écouter ?").foregroundStyle(Color(white: 0.33)))
                        .focused($focused)
                        .autocorrectionDisabled()
                        .submitLabel(.search)
                    if !query.isEmpty {
                        Button { query = "" } label: { Image(systemName: "xmark") }
                            .accessibilityLabel("Effacer")
                    }
                }
                .foregroundStyle(.black)
                .padding(.horizontal, 12)
                .frame(height: 48)
                .background(.white, in: RoundedRectangle(cornerRadius: 6))
                .onTapGesture { focused = true }

                if trimmed.isEmpty && !recent.isEmpty {
                    section("Recherches récentes") {
                        ForEach(recent, id: \.self) { text in
                            Button { query = text } label: {
                                HStack(spacing: 12) {
                                    Image(systemName: "clock.arrow.circlepath").foregroundStyle(Theme.subdued)
                                    Text(text).lineLimit(1)
                                    Spacer(minLength: 0)
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        }
                        Button("Effacer les recherches récentes") {
                            recent = []
                            Task { try? await session.requireAPI().clearRecentSearches() }
                        }
                        .font(.subheadline.bold())
                        .foregroundStyle(Theme.subdued)
                    }
                }
                if trimmed.isEmpty && !browse.isEmpty {
                    NavigationLink(value: Route.discover) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Découvrir").font(.title2.bold())
                            Text("De nouveaux artistes proches de ce que tu écoutes, à écouter avant de télécharger")
                                .font(.subheadline)
                                .foregroundStyle(.white.opacity(0.8))
                                .multilineTextAlignment(.leading)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding()
                        .background(LinearGradient(colors: [Color(red: 0.52, green: 0, blue: 0.91), Color(red: 0.12, green: 0.2, blue: 0.39)],
                                                   startPoint: .topLeading, endPoint: .bottomTrailing),
                                    in: RoundedRectangle(cornerRadius: 8))
                    }
                    .buttonStyle(.plain)
                    NavigationLink(value: Route.quiz(nil)) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Blind test").font(.title2.bold())
                            Text("Défie tes amis sur les titres que vous écoutez")
                                .font(.subheadline)
                                .foregroundStyle(.white.opacity(0.85))
                                .multilineTextAlignment(.leading)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding()
                        .background(LinearGradient(colors: [Color(red: 0.91, green: 0.07, blue: 0.36), Color(red: 0.96, green: 0.61, blue: 0.14)],
                                                   startPoint: .topLeading, endPoint: .bottomTrailing),
                                    in: RoundedRectangle(cornerRadius: 8))
                    }
                    .buttonStyle(.plain)
                    if !genres.isEmpty {
                        section("Genres") {
                            LazyVGrid(columns: [GridItem(spacing: 12), GridItem(spacing: 12)], spacing: 12) {
                                ForEach(Array(genres.enumerated()), id: \.element.id) { index, genre in
                                    BrowseTile(route: .mix(genre.mixId), title: genre.name, color: BrowseTile.colors[index % BrowseTile.colors.count])
                                }
                            }
                        }
                    }
                    section("Parcourir tout") {
                        LazyVGrid(columns: [GridItem(spacing: 12), GridItem(spacing: 12)], spacing: 12) {
                            ForEach(Array(browse.enumerated()), id: \.element.id) { index, artist in
                                BrowseTile(route: .artist(artist.id), title: artist.name, color: BrowseTile.colors[index % BrowseTile.colors.count], artist: artist)
                            }
                        }
                    }
                } else if let results {
                    // Library first, then what Deezer can download; with no chip selected, a few of each kind.
                    FilterChips(selection: $filter).padding(.horizontal, -16)
                    if shows(.artists) && !results.artists.isEmpty {
                        section("Artistes", more: results.artists.count > 3 ? .artists : nil) {
                            ForEach(capped(results.artists, 3)) { artist in
                                NavigationLink(value: Route.artist(artist.id)) {
                                    row(session.api?.pictureURL(artist: artist), artist.name, "Artiste", circle: true)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                    if shows(.tracks) && !results.tracks.isEmpty {
                        section("Titres", more: results.tracks.count > 4 ? .tracks : nil) {
                            // Indices into the whole list: playing one queues every result.
                            ForEach(capped(Array(results.tracks.indices), 4), id: \.self) { TrackRow(tracks: results.tracks, index: $0) }
                        }
                    }
                    if shows(.albums) && !results.albums.isEmpty {
                        section("Albums", more: results.albums.count > 3 ? .albums : nil) {
                            ForEach(capped(results.albums, 3)) { album in
                                NavigationLink(value: Route.album(album.id)) {
                                    row(session.api?.coverURL(album: album), album.title, "Album • \(album.artist.name)", circle: false)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                    if shows(.playlists) && !results.playlists.isEmpty {
                        section("Playlists", more: results.playlists.count > 3 ? .playlists : nil) {
                            ForEach(capped(results.playlists, 3)) { playlist in
                                NavigationLink(value: Route.playlist(playlist.id)) {
                                    HStack(spacing: 12) {
                                        Mosaic(covers: playlist.covers).frame(width: 48, height: 48)
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(playlist.name).lineLimit(1)
                                            Text("Playlist • \(playlist.owner.displayName)")
                                                .font(.subheadline)
                                                .foregroundStyle(Theme.subdued)
                                                .lineLimit(1)
                                        }
                                        Spacer(minLength: 0)
                                    }
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                    if shows(.podcasts) && !podcasts.isEmpty {
                        section("Podcasts", more: podcasts.count > 3 ? .podcasts : nil) {
                            ForEach(capped(podcasts, 3), id: \.feedUrl) { podcast in
                                NavigationLink(value: podcast.podcastId.map(Route.podcast) ?? .podcastFeed(podcast.feedUrl)) {
                                    row(podcast.imageUrl, podcast.title, "Podcast • \(podcast.author ?? "")", circle: false)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                    if shows(.deezer) { deezerSection }
                }
            }
            .padding()
        }
        .scrollDismissesKeyboard(.immediately)
        .overlay {
            if let error {
                ContentUnavailableView {
                    Label(error, systemImage: "wifi.exclamationmark")
                } actions: {
                    Button("Réessayer") { attempt += 1 }
                }
            } else if let results, results.tracks.isEmpty && results.albums.isEmpty && results.artists.isEmpty && results.playlists.isEmpty && podcasts.isEmpty
                        && deezer?.isEmpty != false {
                ContentUnavailableView.search(text: trimmed)
            } else if trimmed.isEmpty && browse.isEmpty {
                VStack(spacing: 8) {
                    Text("Écoutez ce que vous aimez").font(.title3.bold())
                    Text("Recherchez des titres, des albums et des artistes.").foregroundStyle(Theme.subdued)
                }
                .multilineTextAlignment(.center)
                .padding()
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .confirmationDialog(
            confirmingArtist.map { "Télécharger les \($0.nb_album) albums de \($0.name) ?" } ?? "",
            isPresented: Binding(get: { confirmingArtist != nil }, set: { if !$0 { confirmingArtist = nil } }),
            titleVisibility: .visible,
            presenting: confirmingArtist
        ) { artist in
            Button("Télécharger la discographie") { download(key: "artist:\(artist.id)", link: artist.link, what: artist.name) }
        }
        .task(id: "\(trimmed)#\(attempt)") { await search() }
        .task {
            browse = (try? await session.requireAPI().artists()) ?? []
            genres = (try? await session.requireAPI().genres()) ?? []
        }
    }

    /// What deemix can download into the library: tracks, albums, artists (their discography).
    /// What the library already has plays or opens instead.
    @ViewBuilder private var deezerSection: some View {
        if filter == nil && (deezer?.isEmpty == false || !deezerAlbums.isEmpty || !deezerArtists.isEmpty) {
            VStack(alignment: .leading, spacing: 4) {
                Text("À télécharger depuis Deezer").font(.title2.bold())
                Text("Pas encore dans ta bibliothèque : touche ↓ pour l'ajouter.").font(.subheadline).foregroundStyle(Theme.subdued)
            }
            .padding(.top, 8)
        }
        if let deezer, !deezer.isEmpty {
            section("Titres sur Deezer", more: deezer.count > 4 ? .deezer : nil) {
                ForEach(capped(deezer, 4)) { track in
                    HStack(spacing: 12) {
                        RemoteImage(url: track.album.cover_medium).frame(width: 48, height: 48)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(track.title).lineLimit(1)
                            Text("\(track.artist.name) • \(formatDuration(track.duration))")
                                .font(.subheadline)
                                .foregroundStyle(Theme.subdued)
                                .lineLimit(1)
                        }
                        Spacer(minLength: 0)
                        if let local = track.libraryTrack {
                            Button { player.play([local], startAt: 0) } label: {
                                Image(systemName: "play.circle.fill").font(.title2).foregroundStyle(Theme.green).frame(width: 44, height: 44)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("\(track.title) est dans ta bibliothèque : lire")
                        } else {
                            downloadControl(started["track:\(track.id)"] ?? track.download, label: "Télécharger \(track.title)") {
                                download(key: "track:\(track.id)", link: track.link, what: track.title)
                            }
                        }
                    }
                }
            }
        } else if deezer == nil {
            Text("Deezer est injoignable (deemix ne répond pas).").font(.footnote).foregroundStyle(Theme.subdued)
        }
        if !deezerAlbums.isEmpty {
            section("Albums sur Deezer", more: deezerAlbums.count > 3 ? .deezer : nil) {
                ForEach(capped(deezerAlbums, 3)) { album in
                    HStack(spacing: 12) {
                        row(album.cover_medium, album.title, "\(album.artist.name) • \(trackCount(album.nb_tracks))", circle: false)
                        if let id = album.libraryAlbumId {
                            NavigationLink(value: Route.album(id)) { inLibraryLabel }
                                .buttonStyle(.plain)
                                .accessibilityLabel("\(album.title) est dans ta bibliothèque : ouvrir")
                        } else {
                            downloadControl(started["album:\(album.id)"] ?? album.download, label: "Télécharger l'album \(album.title)") {
                                download(key: "album:\(album.id)", link: album.link, what: album.title)
                            }
                        }
                    }
                }
            }
        }
        if !deezerArtists.isEmpty {
            section("Artistes sur Deezer", more: deezerArtists.count > 3 ? .deezer : nil) {
                ForEach(capped(deezerArtists, 3)) { artist in
                    HStack(spacing: 12) {
                        row(artist.picture_medium, artist.name, "\(artist.nb_album) album\(artist.nb_album > 1 ? "s" : "")", circle: true)
                        if let id = artist.libraryArtistId {
                            NavigationLink(value: Route.artist(id)) { inLibraryLabel }
                                .buttonStyle(.plain)
                                .accessibilityLabel("\(artist.name) est dans ta bibliothèque : ouvrir")
                        }
                        downloadControl(started["artist:\(artist.id)"], label: "Télécharger la discographie de \(artist.name)") {
                            confirmingArtist = artist
                        }
                    }
                }
            }
        }
    }

    private var inLibraryLabel: some View {
        Image(systemName: "checkmark.circle.fill").font(.title2).foregroundStyle(Theme.green).frame(width: 44, height: 44)
    }

    /// A download button, or where the download stands (opens the downloads page).
    @ViewBuilder
    private func downloadControl(_ state: DownloadState?, label: String, action: @escaping () -> Void) -> some View {
        if let state, state.isActive {
            NavigationLink(value: Route.downloads) {
                Text(state.status == .queued || state.progress == 0 ? "En attente" : "\(state.progress) %")
                    .font(.caption.bold().monospacedDigit())
                    .foregroundStyle(Theme.green)
                    .frame(minWidth: 44, minHeight: 44)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Téléchargement en cours : voir les téléchargements")
        } else {
            Button(action: action) {
                Image(systemName: "arrow.down.circle").font(.title2).foregroundStyle(Theme.subdued).frame(width: 44, height: 44)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(label)
        }
    }

    private func download(key: String, link: String, what: String) {
        started[key] = DownloadState(id: "", status: .queued, progress: 0)
        Task {
            do {
                let downloads = try await session.requireAPI().download(link)
                if let first = downloads.first {
                    started[key] = DownloadState(id: first.id, status: first.status, progress: first.progress)
                }
                player.showToast("Téléchargement lancé : tu seras prévenu quand \(what) sera prêt")
            } catch {
                started[key] = nil
                player.showToast((error as? APIError)?.message ?? "Téléchargement impossible")
            }
        }
    }

    /// `more`: the filter that lists everything, offered while "Tout" shows only a few.
    private func section<Content: View>(_ title: String, more: Filter? = nil, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                Text(title).font(.title3.bold())
                Spacer()
                if filter == nil, let more {
                    Button("Tout afficher") { filter = more }
                        .font(.subheadline.bold())
                        .foregroundStyle(Theme.subdued)
                }
            }
            content()
        }
    }

    private func shows(_ kind: Filter) -> Bool { filter == nil || filter == kind }

    /// The first `count` while showing every kind, all of them once filtered.
    private func capped<T>(_ items: [T], _ count: Int) -> [T] { filter == nil ? Array(items.prefix(count)) : items }

    private func search() async {
        let text = trimmed
        guard !text.isEmpty else {
            recent = (try? await session.requireAPI().recentSearches()) ?? recent
            results = nil
            podcasts = []
            deezer = []
            deezerAlbums = []
            deezerArtists = []
            filter = nil
            error = nil
            return
        }
        guard (try? await Task.sleep(for: .milliseconds(300))) != nil else { return }
        do {
            let api = try session.requireAPI()
            async let podcastResults = try? api.searchPodcasts(text)
            async let deezerResults = try? api.searchDeezer(text)
            async let albumResults = try? api.searchDeezerAlbums(text)
            async let artistResults = try? api.searchDeezerArtists(text)
            results = try await api.search(text)
            podcasts = Array((await podcastResults ?? []).prefix(5))
            deezer = await deezerResults
            deezerAlbums = await albumResults ?? []
            deezerArtists = await artistResults ?? []
            error = nil
            // Kept in the history only once the query has stayed on screen a moment, not every keystroke.
            if (try? await Task.sleep(for: .milliseconds(1200))) != nil {
                try? await api.addRecentSearch(text)
            }
        } catch is CancellationError {
        } catch let apiError as APIError where apiError.status != 0 {
            error = apiError.message
        } catch {
            if !Task.isCancelled { self.error = "Serveur injoignable" }
        }
    }

    private func row(_ image: URL?, _ title: String, _ subtitle: String, circle: Bool) -> some View {
        HStack(spacing: 12) {
            RemoteImage(url: image, placeholder: circle ? "person.fill" : "music.note")
                .frame(width: 48, height: 48)
                .clipShape(circle ? AnyShape(Circle()) : AnyShape(Rectangle()))
            VStack(alignment: .leading, spacing: 2) {
                Text(title).lineLimit(1)
                Text(subtitle).font(.subheadline).foregroundStyle(Theme.subdued).lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .contentShape(Rectangle())
    }
}

/// A colored tile with the artist's name and their picture tilted in the corner.
private struct BrowseTile: View {
    let route: Route
    let title: String
    let color: Color
    /// Its picture tilted in the corner; genres have none.
    var artist: Artist?
    @Environment(Session.self) private var session

    /// Spotify's category colors.
    static let colors: [Color] = [
        Color(red: 0.86, green: 0.09, blue: 0.47), Color(red: 0.12, green: 0.2, blue: 0.39),
        Color(red: 0.52, green: 0.47, blue: 0.27), Color(red: 0.47, green: 0.2, blue: 0.67),
        Color(red: 0.91, green: 0.07, blue: 0.16), Color(red: 0.15, green: 0.52, blue: 0.27),
        Color(red: 0.55, green: 0.1, blue: 0.2), Color(red: 0.05, green: 0.45, blue: 0.93),
    ]

    var body: some View {
        NavigationLink(value: route) {
            ZStack(alignment: .topLeading) {
                color
                if let artist {
                    RemoteImage(url: session.api?.pictureURL(artist: artist), placeholder: "person.fill")
                        .frame(width: 64, height: 64)
                        .clipShape(RoundedRectangle(cornerRadius: 4))
                        .shadow(radius: 4)
                        .rotationEffect(.degrees(25))
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
                        .offset(x: 14, y: 4)
                }
                Text(title)
                    .font(.headline)
                    .lineLimit(2)
                    .padding(12)
            }
            .frame(height: 100)
            .clipShape(RoundedRectangle(cornerRadius: 6))
        }
        .buttonStyle(.plain)
    }
}

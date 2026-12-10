// Same origin by default: nginx (production) and Vite (development) proxy /api to the
// API, so the session cookie also reaches <audio> and <img> requests.
const API_URL = import.meta.env.VITE_API_URL ?? '/api'

export type Role = 'admin' | 'user'

export interface User {
  id: string
  username: string
  displayName: string
  role: Role
  /** Friends see what this user listens to. */
  shareActivity: boolean
  /** When the profile picture last changed; null without one. */
  avatarUpdatedAt: string | null
}

export interface ManagedUser extends User {
  createdAt: string
  lastSeenAt: string | null
}

export interface AuthStatus {
  user: User | null
  needsSetup: boolean
  signupOpen: boolean
}

/** Fired when the API answers 401: the session expired or was revoked. */
export const UNAUTHORIZED_EVENT = 'spotifiak:unauthorized'

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export interface Track {
  id: string
  title: string
  artistName: string
  artistId: string
  album: { id: string; title: string; coverUrl: string | null } | null
  durationSec: number | null
  trackNumber: number | null
  discNumber: number | null
  addedAt: string
  /** File extension ("flac"); absent on podcast episodes. */
  format?: string
  /** Set when this is a podcast episode played through the player (see podcasts.ts). */
  episode?: { podcastId: string; audioUrl: string; startAt: number }
  /** Client side only: start here (seconds) instead of at the beginning, e.g. a quoted passage. */
  startAt?: number
}

export interface Album {
  id: string
  title: string
  year: number | null
  createdAt: string
  /** From Deezer; null when not matched (then the file art is used). */
  coverUrl: string | null
  artist: { id: string; name: string; pictureUrl: string | null }
  coverTrackId: string | null
  trackCount: number
}

/** An album in the user's library; savedAt orders the library. */
export interface SavedAlbum extends Album {
  savedAt: string
}

export interface AlbumDetail extends Album {
  tracks: Track[]
}

export interface Artist {
  id: string
  name: string
  /** From Deezer (or one of the artist's album covers); null when not matched. */
  pictureUrl: string | null
  coverTrackId: string | null
}

export interface FollowedArtist extends Artist {
  followedAt: string
}

export interface ArtistDetail extends Artist {
  albums: Album[]
  tracks: Track[]
}

export interface MosaicCover {
  trackId: string
  coverUrl: string | null
}

export interface PlaylistSummary {
  id: string
  name: string
  description: string | null
  /** Listed for, and playable by, every account. */
  public: boolean
  updatedAt: string
  trackCount: number
  covers: MosaicCover[]
}

/** Another account's public playlist. */
export interface PublicPlaylist extends Omit<PlaylistSummary, 'public'> {
  owner: { displayName: string }
}

export interface PlaylistEntry {
  id: string
  /** addedAt is when the entry was added to the playlist. */
  track: Track
}

export interface PlaylistDetail {
  id: string
  name: string
  description: string | null
  public: boolean
  /** Only the owner edits it; others see it once it is public. */
  owned: boolean
  updatedAt: string
  owner: { displayName: string }
  covers: MosaicCover[]
  entries: PlaylistEntry[]
}

export interface SearchResults {
  tracks: Track[]
  albums: Album[]
  artists: Artist[]
  /** The user's own playlists and everyone's public ones. */
  playlists: PublicPlaylist[]
}

export type DownloadStatus = 'queued' | 'downloading' | 'done' | 'partial' | 'failed'

/** The user's latest download of a search result. */
export interface DownloadState {
  id: string
  status: DownloadStatus
  progress: number
}

export interface DeezerTrack {
  id: number
  title: string
  duration: number
  link: string
  artist: { id: number; name: string }
  album: { id: number; title: string; cover_medium: string }
  /** Deezer's 30 s extract; empty for some tracks. */
  preview?: string
  /** The same track in the library: play it rather than download it again. */
  libraryTrack?: Track | null
  download?: DownloadState | null
}

export interface DeezerAlbum {
  id: number
  title: string
  link: string
  cover_medium: string
  nb_tracks: number
  record_type?: string
  artist: { id: number; name: string }
  libraryAlbumId: string | null
  download: DownloadState | null
}

export interface DeezerArtist {
  id: number
  name: string
  link: string
  picture_medium: string
  nb_album: number
  libraryArtistId: string | null
}

/** A download sent to deemix, followed until it is in the library. */
export interface Download {
  id: string
  type: string
  deezerId: string
  title: string
  artist: string
  coverUrl: string | null
  status: DownloadStatus
  progress: number
  /** Tracks */
  size: number
  downloaded: number
  failed: number
  error: string | null
  /** Finished and found in the library (or given up looking). */
  ready: boolean
  trackId: string | null
  albumId: string | null
  createdAt: string
  finishedAt: string | null
}

export interface DuplicateCopy {
  id: string
  title: string
  artistName: string
  album: { id: string; title: string } | null
  durationSec: number | null
  path: string
  fileSize: number
  format: string
  bitrateKbps: number | null
}

/** Copies of the same track, best one first. */
export interface DuplicateGroup {
  tracks: DuplicateCopy[]
}

export interface JamPerson {
  id: string
  displayName: string
  avatarUpdatedAt?: string | null
}

export interface JamEntry {
  id: string
  track: Track
  addedBy: JamPerson
}

/** A shared listening session; position is in seconds when the server sent it. */
export interface JamState {
  id: string
  host: JamPerson
  participants: JamPerson[]
  /** Played tracks, the current one (at index), then the tracks added to the queue. */
  queue: JamEntry[]
  index: number
  /** The rest of what was launched (a playlist...): plays once the queue is empty. */
  fallback: JamEntry[]
  fallbackName: string | null
  playing: boolean
  position: number
}

/** What a Jam starts with: the tracks after `index` become its fallback. */
export interface JamStart {
  trackIds: string[]
  index: number
  position: number
  playing: boolean
  source?: string
}

export interface JamInvite {
  id: string
  host: JamPerson
  participants: JamPerson[]
  joined: boolean
}

export type JamCommand =
  | { type: 'play' | 'pause'; position?: number }
  | { type: 'seek'; position: number }
  | { type: 'next' | 'prev' }
  | { type: 'ended' | 'jump' | 'remove'; entryId: string }
  | { type: 'add'; trackIds: string[] }
  | { type: 'playTracks'; trackIds: string[]; index: number; source?: string }
  /** Within the queue or within the fallback: before another entry, or at the end (null). */
  | { type: 'move'; entryId: string; beforeEntryId: string | null }

export interface PodcastSummary {
  id: string
  title: string
  author: string | null
  hasImage: boolean
}

export interface SubscribedPodcast extends PodcastSummary {
  subscribedAt: string
}

export interface EpisodeProgress {
  positionSec: number
  completed: boolean
}

export interface Episode {
  id: string
  title: string
  /** Plain text, shortened. */
  description: string | null
  durationSec: number | null
  publishedAt: string
  /** null for a YouTube video of a created podcast: the API serves its audio. */
  audioUrl: string | null
  sourceUrl: string | null
  /** Videos of created podcasts are downloaded first; feed episodes are always ready. */
  status: 'ready' | 'queued' | 'downloading' | 'failed'
  error: string | null
  hasImage: boolean
  podcast: { id: string; title: string }
  progress: EpisodeProgress | null
}

export interface PodcastDetail extends PodcastSummary {
  description: string | null
  link: string | null
  /** null for podcasts created in Spotifiak. */
  feedUrl: string | null
  /** Created by this account: it adds videos, edits and deletes it. */
  owned: boolean
  subscribed: boolean
  episodeCount: number
  /** Most recent first, at most 300. */
  episodes: Episode[]
}

/** From the podcast directory; podcastId is set when Spotifiak already knows the feed. */
export interface PodcastSearchResult {
  feedUrl: string
  title: string
  author: string | null
  imageUrl: string | null
  podcastId: string | null
}

export type ScanMode = 'quick' | 'full'

export interface ScanStatus {
  running: boolean
  mode: ScanMode | null
  phase: 'listing' | 'indexing' | 'cleanup' | null
  dirsListed: number
  progress: { done: number; total: number; startedAt: string } | null
  lastStartedAt: string | null
  lastFinishedAt: string | null
  lastDurationMs: number | null
  lastMode: ScanMode | null
  lastResult: { added: number; updated: number; removed: number; failed: number; files: number; checked: number } | null
  lastError: string | null
  enrichment: {
    enabled: boolean
    running: boolean
    albums: { done: number; total: number; matched: number }
    artists: { done: number; total: number; matched: number }
    lastFinishedAt: string | null
    lastFailed: number
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { credentials: 'include', ...init })
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(body?.error ?? `${init?.method ?? 'GET'} ${path} failed: ${res.status}`, res.status)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

export const auth = {
  status: () => request<AuthStatus>('/auth/status'),
  login: (username: string, password: string) => send<{ user: User }>('POST', '/auth/login', { username, password }),
  register: (username: string, password: string, displayName?: string) =>
    send<{ user: User }>('POST', '/auth/register', { username, password, displayName }),
  logout: () => send<{ ok: true }>('POST', '/auth/logout'),
  updateProfile: (data: { displayName?: string; shareActivity?: boolean }) => send<{ user: User }>('PATCH', '/me', data),
  changePassword: (currentPassword: string, newPassword: string) =>
    send<{ ok: true }>('POST', '/me/password', { currentPassword, newPassword }),
}

export const collection = {
  likedIds: () => request<string[]>('/me/likes/ids'),
  /** addedAt is when each track was liked. */
  liked: () => request<Track[]>('/me/likes'),
  like: (trackId: string) => send<void>('PUT', `/me/likes/${trackId}`),
  unlike: (trackId: string) => send<void>('DELETE', `/me/likes/${trackId}`),
  savedAlbums: () => request<SavedAlbum[]>('/me/albums'),
  saveAlbum: (id: string) => send<void>('PUT', `/me/albums/${id}`),
  unsaveAlbum: (id: string) => send<void>('DELETE', `/me/albums/${id}`),
  followedArtists: () => request<FollowedArtist[]>('/me/artists'),
  followArtist: (id: string) => send<void>('PUT', `/me/artists/${id}`),
  unfollowArtist: (id: string) => send<void>('DELETE', `/me/artists/${id}`),
  playlists: () => request<PlaylistSummary[]>('/playlists'),
  publicPlaylists: () => request<PublicPlaylist[]>('/playlists/public'),
  playlist: (id: string) => request<PlaylistDetail>(`/playlists/${id}`),
  createPlaylist: (name?: string) => send<{ id: string; name: string }>('POST', '/playlists', { name }),
  updatePlaylist: (id: string, data: { name?: string; description?: string; public?: boolean }) =>
    send<{ id: string; name: string; description: string | null; public: boolean }>('PATCH', `/playlists/${id}`, data),
  deletePlaylist: (id: string) => send<void>('DELETE', `/playlists/${id}`),
  addToPlaylist: (id: string, trackIds: string[]) =>
    send<{ added: number }>('POST', `/playlists/${id}/tracks`, { trackIds }),
  removeFromPlaylist: (id: string, entryId: string) => send<void>('DELETE', `/playlists/${id}/tracks/${entryId}`),
  /** Moves an entry before `beforeEntryId`, or to the end when null. */
  moveInPlaylist: (id: string, entryId: string, beforeEntryId: string | null) =>
    send<void>('PATCH', `/playlists/${id}/tracks/${entryId}`, { beforeEntryId }),
}

export interface SpotifyStatus {
  configured: boolean
  /** Only sent to admins, to register it in the Spotify app. */
  redirectUri: string | null
  account: { displayName: string | null; spotifyUserId: string; connectedAt: string } | null
}

export interface SpotifyPlaylist {
  id: string
  name: string
  owner: string
  total: number
  image: string | null
  importable: boolean
  importedPlaylistId: string | null
}

export type ImportStatus = 'running' | 'waiting' | 'done' | 'failed'

export interface SpotifyImport {
  id: string
  name: string
  liked: boolean
  status: ImportStatus
  error: string | null
  playlistId: string | null
  createdAt: string
  total: number
  counts: { pending: number; matched: number; queued: number; not_found: number }
}

export interface MissingTrack {
  id: string
  title: string
  artist: string
  album: string | null
  status: 'queued' | 'not_found'
}

export const spotify = {
  status: () => request<SpotifyStatus>('/spotify/status'),
  authorizeUrl: () => request<{ url: string }>('/spotify/authorize'),
  disconnect: () => send<void>('DELETE', '/spotify/connection'),
  playlists: () => request<{ likedTotal: number; playlists: SpotifyPlaylist[] }>('/spotify/playlists'),
  importPlaylist: (playlistId: string, name: string) =>
    send<{ id: string; playlistId: string | null }>('POST', '/spotify/imports', { playlistId, name }),
  importLiked: () => send<{ id: string; playlistId: null }>('POST', '/spotify/imports', { liked: true }),
  imports: () => request<SpotifyImport[]>('/spotify/imports'),
  missing: (importId: string) => request<MissingTrack[]>(`/spotify/imports/${importId}/missing`),
}

export const jam = {
  current: () => request<JamState | null>('/jam/current'),
  start: (initial: JamStart) =>
    send<JamState>('POST', '/jam', initial),
  invite: (id: string) => request<JamInvite>(`/jam/${encodeURIComponent(id)}`),
  join: (id: string) => send<JamState>('POST', `/jam/${encodeURIComponent(id)}/join`),
  leave: (id: string) => send<void>('POST', `/jam/${id}/leave`),
  remove: (id: string, userId: string) => send<void>('DELETE', `/jam/${id}/participants/${userId}`),
  command: (id: string, command: JamCommand) => send<void>('POST', `/jam/${id}/commands`, command),
  eventsUrl: (id: string) => `${API_URL}/jam/${id}/events`,
}

export const podcasts = {
  search: (q: string) => request<PodcastSearchResult[]>(`/podcasts/search?${query({ q })}`),
  /** Reads the feed the first time; returns the podcast's id. */
  open: (feedUrl: string) => send<{ id: string }>('POST', '/podcasts', { feedUrl }),
  get: (id: string) => request<PodcastDetail>(`/podcasts/${id}`),
  subscriptions: () => request<SubscribedPodcast[]>('/me/podcasts'),
  subscribe: (id: string) => send<void>('PUT', `/me/podcasts/${id}`),
  unsubscribe: (id: string) => send<void>('DELETE', `/me/podcasts/${id}`),
  /** Unfinished episodes of the subscribed podcasts, newest first. */
  newEpisodes: () => request<Episode[]>('/me/podcasts/episodes'),
  saveProgress: (episodeId: string, progress: EpisodeProgress) =>
    send<void>('PUT', `/me/episodes/${episodeId}/progress`, progress),
  audioUrl: (episodeId: string) => `${API_URL}/episodes/${episodeId}/audio`,
  // Podcasts made of YouTube videos
  creation: () => request<{ enabled: boolean }>('/podcasts/creation'),
  create: () => send<{ id: string; title: string }>('POST', '/podcasts/created'),
  update: (id: string, data: { title?: string; description?: string }) => send<void>('PATCH', `/podcasts/${id}`, data),
  remove: (id: string) => send<void>('DELETE', `/podcasts/${id}`),
  /** A video or a whole playlist: skipped counts its videos already in the podcast. */
  addVideo: (id: string, url: string) =>
    send<{ added: number; skipped: number }>('POST', `/podcasts/${id}/episodes`, { url }),
  retry: (id: string, episodeId: string) => send<void>('POST', `/podcasts/${id}/episodes/${episodeId}/retry`),
  removeEpisode: (id: string, episodeId: string) => send<void>('DELETE', `/podcasts/${id}/episodes/${episodeId}`),
}

/** Where the current user stands with someone. */
export type Relation = 'friend' | 'sent' | 'received' | null

export interface Person {
  id: string
  username: string
  displayName: string
  avatarUpdatedAt: string | null
}

export interface FriendPlay {
  track: Track
  playedAt: string
  /** Still within the track's length since it started. */
  listening: boolean
}

export interface FriendActivity extends FriendPlay {
  user: Person
}

export interface Friends {
  friends: (Person & { since: string | null })[]
  /** Requests waiting for this user's answer. */
  incoming: (Person & { sentAt: string })[]
  outgoing: (Person & { sentAt: string })[]
}

export interface Profile {
  user: Person
  relation: Relation
  /** A friend who doesn't share their activity. */
  activityHidden: boolean
  recentPlays: FriendPlay[]
  playlists: PublicPlaylist[]
}

/** A track a friend shared, or an invitation to their Jam (jamActive while it runs). */
export interface Notification {
  id: string
  type: 'share' | 'jam'
  from: Person
  track: Track | null
  jamId: string | null
  jamActive: boolean
  message: string | null
  /** A quoted lyric line, and where it starts in the track (seconds). */
  quote: string | null
  position: number | null
  createdAt: string
  read: boolean
}

export const social = {
  people: (q: string) => request<(Person & { relation: Relation })[]>(`/people?${query({ q })}`),
  profile: (userId: string) => request<Profile>(`/people/${userId}`),
  friends: () => request<Friends>('/friends'),
  /** Sends a request, or accepts theirs when they asked first. */
  addFriend: (userId: string) => send<{ relation: Relation }>('POST', `/friends/${userId}`),
  acceptFriend: (userId: string) => send<{ relation: Relation }>('POST', `/friends/${userId}/accept`),
  /** Declines or cancels a request, or ends a friendship. */
  removeFriend: (userId: string) => send<void>('DELETE', `/friends/${userId}`),
  activity: () => request<FriendActivity[]>('/friends/activity'),
  recordPlay: (trackId: string) => send<void>('POST', '/me/plays', { trackId }),
  skip: (trackId: string) => send<void>('POST', '/me/skips', { trackId }),
  /** Takes a skipped track back into mixes and radios. */
  unskip: (trackId: string) => send<void>('DELETE', `/me/skips/${trackId}`),
  duels: () => request<Duel[]>('/me/duels'),
  voteDuel: (friendId: string, liked: boolean) => send<void>('PUT', `/me/duels/${friendId}`, { liked }),
  tasteMap: () => request<TasteMap>('/me/taste-map'),
  share: (trackId: string, userIds: string[], message?: string, passage?: { quote: string; position?: number }) =>
    send<{ sent: number }>('POST', '/shares', { trackId, userIds, message, ...passage }),
  inviteToJam: (jamId: string, userIds: string[]) => send<{ sent: number }>('POST', `/jam/${jamId}/invite`, { userIds }),
  notifications: () => request<Notification[]>('/me/notifications'),
  counts: () => request<{ unread: number; friendRequests: number }>('/me/notifications/count'),
  markRead: () => send<void>('POST', '/me/notifications/read'),
  removeNotification: (id: string) => send<void>('DELETE', `/me/notifications/${id}`),
  /** A small picture (see resizeAvatar): JPEG, PNG or WebP, 1 MB at most. */
  uploadAvatar: (picture: Blob) =>
    request<{ avatarUpdatedAt: string }>('/me/avatar', { method: 'PUT', headers: { 'content-type': picture.type }, body: picture }),
  removeAvatar: () => send<void>('DELETE', '/me/avatar'),
}

/** The followed artist a calendar entry is about. */
export interface CalendarArtist {
  id: string
  name: string
  pictureUrl: string | null
}

/** A Deezer release of a followed artist (the last six months, and announced ones). */
export interface CalendarRelease {
  /** Deezer album id. */
  id: number
  title: string
  /** album, single, ep or compile. */
  type: string
  /** YYYY-MM-DD */
  date: string
  coverUrl: string | null
  /** The Deezer page, which deemix downloads. */
  link: string
  /** The album in the library, when it's there already. */
  albumId: string | null
  artist: CalendarArtist
}

/** An upcoming show of a followed artist, from Ticketmaster. */
export interface CalendarConcert {
  id: string
  name: string
  /** YYYY-MM-DD and HH:MM, local to the venue. */
  date: string
  time: string | null
  venue: string | null
  city: string | null
  country: string | null
  url: string | null
  cancelled: boolean
  artist: CalendarArtist
}

export interface Calendar {
  /** Off without a Ticketmaster key on the server. */
  concertsEnabled: boolean
  /** Artists whose releases or shows are still loading: ask again until 0. */
  loading: number
  releases: CalendarRelease[]
  concerts: CalendarConcert[]
}

export const users = {
  list: () => request<ManagedUser[]>('/users'),
  create: (data: { username: string; password: string; displayName?: string; role: Role }) =>
    send<{ user: User }>('POST', '/users', data),
  update: (id: string, data: { role?: Role; password?: string; displayName?: string }) =>
    send<{ user: User }>('PATCH', `/users/${id}`, data),
  remove: (id: string) => send<void>('DELETE', `/users/${id}`),
}

const query = (params: Record<string, string>) => new URLSearchParams(params).toString()

/**
 * A mix made from what people listen to: Daily Mix N, "Entre amis", Discover Weekly, Release Radar;
 * or, opened by id, a radio (radio-artist-<id>, radio-track-<id>), a genre (genre-<id>) or the history.
 */
export interface MixSummary {
  id: string
  kind: 'daily' | 'blend' | 'weekly' | 'radar' | 'radio' | 'genre' | 'history' | 'moment' | 'place' | 'skipped'
  title: string
  description: string
  /** The friend of an "Entre amis" mix. */
  friend: Person | null
  trackCount: number
  covers: MosaicCover[]
}

export interface MixDetail extends MixSummary {
  /** In "Entre amis": whose taste each track comes from. */
  tracks: (Track & { from?: 'both' | 'me' | 'friend' | null })[]
}

/** This week's taste duel with a friend: their pick for me, mine for them, and the score (all weeks). */
export interface Duel {
  friend: Person
  week: string
  forMe: { track: Track; myVote: boolean | null } | null
  fromMe: { track: Track; theirVote: boolean | null } | null
  score: { me: number; friend: number }
}

/** Me and my friends, and how close each pair's tastes are (0–1). */
export interface TasteMap {
  people: Person[]
  links: { a: string; b: string; similarity: number; artists: string[] }[]
}

/** Music outside the library: new artists for the user, albums to finish, friends' artists' top tracks. */
export interface Suggestions {
  albums: { album: Album; have: number; total: number; link: string }[]
  tracks: (DeezerTrack & { fans: string[] })[]
  /** New artists close to the ones the user plays; `because`: which one. */
  forYou: (DeezerTrack & { because: string })[]
}

export interface Genre {
  /** Used in its mix id: genre-<id>. */
  id: string
  name: string
  trackCount: number
}

/** The user's year in Spotifiak. */
export interface Wrapped {
  year: number
  /** Years with plays, newest first. */
  years: number[]
  plays: number
  minutes: number
  topTracks: (Track & { plays: number })[]
  topArtists: (Artist & { plays: number })[]
  topGenres: { name: string; plays: number }[]
}

/** A track's lyrics: synced ones have a time (seconds) per line. */
export interface Lyrics {
  synced: boolean
  lines: { time: number | null; text: string }[]
  instrumental: boolean
  source: 'file' | 'tags' | 'lrclib' | null
}

export const api = {
  tracks: () => request<{ items: Track[]; total: number }>('/tracks?limit=200'),
  albums: () => request<{ items: Album[] }>('/albums?limit=200'),
  album: (id: string) => request<AlbumDetail>(`/albums/${id}`),
  artists: () => request<{ items: Artist[] }>('/artists?limit=200'),
  artist: (id: string) => request<ArtistDetail>(`/artists/${id}`),
  search: (q: string) => request<SearchResults>(`/search?${query({ q })}`),
  calendar: () => request<Calendar>('/me/calendar'),
  recentSearches: () => request<string[]>('/me/searches'),
  addRecentSearch: (q: string) => send<void>('POST', '/me/searches', { query: q }),
  removeRecentSearch: (q: string) => send<void>('DELETE', `/me/searches?${query({ query: q })}`),
  clearRecentSearches: () => send<void>('DELETE', '/me/searches'),
  deezerSearch: (q: string) => request<DeezerTrack[]>(`/deezer/search?${query({ q })}`),
  deezerAlbums: (q: string) => request<DeezerAlbum[]>(`/deezer/search?${query({ q, type: 'album' })}`),
  deezerArtists: (q: string) => request<DeezerArtist[]>(`/deezer/search?${query({ q, type: 'artist' })}`),
  /** A Deezer link: track, album or artist (their discography). See startDownload in downloads.ts. */
  download: (url: string) => send<{ queued: boolean; downloads: Download[] }>('POST', '/downloads', { url }),
  downloads: () => request<Download[]>('/me/downloads'),
  retryDownload: (id: string) => send<Download>('POST', `/me/downloads/${id}/retry`),
  removeDownload: (id: string) => send<void>('DELETE', `/me/downloads/${id}`),
  clearFinishedDownloads: () => send<void>('DELETE', '/me/downloads'),
  scanStatus: () => request<ScanStatus>('/library/scan'),
  startScan: (mode: ScanMode) => send<{ started: boolean }>('POST', `/library/scan?full=${mode === 'full'}`),
  duplicates: () => request<DuplicateGroup[]>('/library/duplicates'),
  removeDuplicates: (groups: { keepId: string; removeIds: string[] }[]) =>
    send<{ removed: number; failed: { path: string; error: string }[] }>('POST', '/library/duplicates/resolve', { groups }),
  streamUrl: (trackId: string) => `${API_URL}/tracks/${trackId}/stream`,
  albumDownloadUrl: (albumId: string) => `${API_URL}/albums/${albumId}/download`,
  lyrics: (trackId: string) => request<Lyrics>(`/tracks/${trackId}/lyrics`),
  mixes: () => request<MixSummary[]>('/me/mixes'),
  mix: (id: string) => request<MixDetail>(`/me/mixes/${id}`),
  recentAlbums: () => request<Album[]>('/me/recent'),
  genres: () => request<Genre[]>('/genres'),
  suggestions: () => request<Suggestions>('/me/suggestions'),
  wrapped: (year?: number) => request<Wrapped>(`/me/wrapped${year ? `?year=${year}` : ''}`),
}

const fileCover = (trackId: string | null) => (trackId ? `${API_URL}/tracks/${trackId}/cover` : null)

/** Deezer images when matched, otherwise the art from the audio files. */
export const images = {
  /** The profile picture; the date in the URL makes a new one bypass the cache. */
  avatar: (p: { id: string; avatarUpdatedAt?: string | null }) =>
    p.avatarUpdatedAt ? `${API_URL}/people/${p.id}/avatar?v=${encodeURIComponent(p.avatarUpdatedAt)}` : null,
  track: (t: Track) => (t.episode ? `${API_URL}/episodes/${t.id}/image` : (t.album?.coverUrl ?? fileCover(t.id))),
  album: (a: Album) => a.coverUrl ?? fileCover(a.coverTrackId),
  artist: (a: Artist) => a.pictureUrl ?? fileCover(a.coverTrackId),
  mosaic: (c: MosaicCover) => c.coverUrl ?? fileCover(c.trackId),
  // Podcast artwork goes through the API: publishers' servers rarely allow CORS.
  podcast: (p: PodcastSummary) => (p.hasImage ? `${API_URL}/podcasts/${p.id}/image` : null),
  episode: (e: Episode) => (e.hasImage ? `${API_URL}/episodes/${e.id}/image` : null),
}

// --- Blind test ---

export type QuizPhase = 'lobby' | 'countdown' | 'question' | 'reveal' | 'over'

export interface QuizState {
  id: string
  host: JamPerson
  players: (JamPerson & { score: number })[]
  phase: QuizPhase
  roundCount: number
  index: number
  /** Left in this phase when the message was sent. */
  remainingMs: number
  round: {
    choices: { title: string; artist: string }[]
    clipStart: number
    answered: string[]
    mine: number | null
    /** Set once revealed. */
    answer: number | null
    track: Track | null
    results: { userId: string; choice: number; ms: number; points: number }[]
  } | null
}

export const quiz = {
  create: () => send<QuizState>('POST', '/quiz'),
  join: (id: string) => send<QuizState>('POST', `/quiz/${encodeURIComponent(id)}/join`),
  start: (id: string) => send<void>('POST', `/quiz/${id}/start`),
  answer: (id: string, index: number, choice: number) => send<void>('POST', `/quiz/${id}/answer`, { index, choice }),
  invite: (id: string, userIds: string[]) => send<{ sent: number }>('POST', `/quiz/${id}/invite`, { userIds }),
  leave: (id: string) => send<void>('POST', `/quiz/${id}/leave`),
  clipUrl: (id: string, index: number) => `${API_URL}/quiz/${id}/clip/${index}`,
  eventsUrl: (id: string) => `${API_URL}/quiz/${id}/events`,
}

// --- Time capsules ---

export interface SealedCapsule {
  id: string
  from: JamPerson
  openAt: string
  createdAt: string
}

export interface OpenedCapsule extends SealedCapsule {
  track: Track
  message: string | null
}

export interface SentCapsule {
  id: string
  to: JamPerson
  track: Track
  message: string | null
  openAt: string
  createdAt: string
  open: boolean
}

export const capsules = {
  list: () => request<{ sealed: SealedCapsule[]; opened: OpenedCapsule[]; sent: SentCapsule[] }>('/me/capsules'),
  /** `toId`: the user's own id for a capsule to oneself. */
  seal: (trackId: string, toId: string, openAt: Date, message?: string) =>
    send<{ id: string }>('POST', '/capsules', { trackId, toId, openAt: openAt.toISOString(), message }),
  remove: (id: string) => send<void>('DELETE', `/capsules/${id}`),
}

// --- Ères musicales ---

/** A chapter of the user's listening history, named after the artists that define it. */
export interface Era {
  id: string
  title: string
  start: string
  end: string
  plays: number
  /** Still going: the latest chapter, with recent plays. */
  current: boolean
  artists: (Artist & { plays: number })[]
  tracks: Track[]
}

export const eras = {
  list: () => request<Era[]>('/me/eras'),
}

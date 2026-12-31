export interface Song {
  title: string
  artist: string
  url: string
}

/**
 * Every audio file in src/music, in order of file name. Name them "Title - Artist.mp3".
 * Only their addresses are bundled: a song downloads when someone plays it.
 */
const files = import.meta.glob<string>('../music/*.{mp3,m4a,ogg,wav}', { eager: true, query: '?url', import: 'default' })

export const songs: Song[] = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  .map(([path, url]) => {
    const name = path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.'))
    // Split at the last dash, so a title can have one of its own.
    const dash = name.lastIndexOf(' - ')
    return dash < 0
      ? { title: name, artist: '', url }
      : { title: name.slice(0, dash), artist: name.slice(dash + 3), url }
  })

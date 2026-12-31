import { useEffect, useRef, useState } from 'react'
import type { Song } from '../data/songs'

/** Going back this many seconds into a song restarts it instead of changing songs. */
const RESTART_AFTER = 3
/** Share of the visitor's own volume to start at. iPhones and iPads ignore this and use their full volume. */
const START_VOLUME = 0.1

/** What hand motions can do to the music. */
export interface MusicControls {
  toggle: () => void
  next: () => void
  /** Turns the volume up or down by a share of full volume. */
  changeVolume: (by: number) => void
}

export type MusicPlayerState = ReturnType<typeof useMusicPlayer>

/** Plays a list of songs in a loop through one <audio>. Spread `audioProps` on that element. */
export function useMusicPlayer(songs: Song[]) {
  const audio = useRef<HTMLAudioElement>(null)
  const playNext = useRef(false)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)
  const [volume, setVolume] = useState(START_VOLUME)

  // Rejects when another song is picked before this one starts; a file that won't load reports through onError.
  const start = () => void audio.current?.play().catch(() => setPlaying(false))

  useEffect(() => {
    if (audio.current) audio.current.volume = volume
  }, [volume])

  // Switching tabs, minimizing the window or leaving the page stops the music. It stays paused until the visitor plays it again.
  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden) audio.current?.pause()
    }
    document.addEventListener('visibilitychange', pauseWhenHidden)
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden)
  }, [])

  // The new address reaches the element after a render, so playing has to wait for it.
  useEffect(() => {
    if (!playNext.current) return
    playNext.current = false
    start()
  }, [index])

  const seek = (seconds: number) => {
    if (!audio.current) return
    audio.current.currentTime = seconds
    setTime(seconds)
  }

  const choose = (next: number, play: boolean) => {
    const wrapped = (next + songs.length) % songs.length
    if (wrapped === index) {
      seek(0)
      if (play) start()
      return
    }
    playNext.current = play
    setIndex(wrapped)
    setTime(0)
    setDuration(0)
    setFailed(false)
  }

  return {
    song: songs[index],
    index,
    playing,
    time,
    duration,
    failed,
    volume,
    setVolume,
    changeVolume: (by: number) => setVolume((current) => Math.min(1, Math.max(0, current + by))),
    seek,
    toggle: () => (playing ? audio.current?.pause() : start()),
    play: (next: number) => choose(next, true),
    next: () => choose(index + 1, playing),
    previous: () => (time > RESTART_AFTER ? seek(0) : choose(index - 1, playing)),
    audioProps: {
      ref: audio,
      src: songs[index]?.url,
      // Enough to show the length. The song itself waits for play.
      preload: 'metadata',
      onPlay: () => setPlaying(true),
      onPause: () => setPlaying(false),
      onEnded: () => choose(index + 1, true),
      onTimeUpdate: () => setTime(audio.current?.currentTime ?? 0),
      onLoadedMetadata: () => setDuration(audio.current?.duration ?? 0),
      onError: () => {
        setFailed(true)
        setPlaying(false)
      },
    } as const,
  }
}

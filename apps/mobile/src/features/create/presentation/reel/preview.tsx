/* eslint-disable react-hooks/immutability -- expo-video sets time, speed and sound as properties of its native player. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useEventListener } from 'expo';
import { VideoView, useVideoPlayer } from 'expo-video';
import { clipSeconds, locate, type ReelClipDraft, type ReelMusic, type ReelProject } from '../../domain/reel';

/** Which clip is on screen. `turn` goes up each time a clip starts, also when the same one starts again. */
export interface Playhead {
  index: number;
  turn: number;
  /** Where to start in the clip's own video; null = its first frame. */
  at: number | null;
  /** Moment of the reel the song has to jump to. A new object each time; stays the same while clips follow on. */
  cue: { time: number };
}

/**
 * Plays the clips one after the other with their trims, speed, sound and music, before anything is exported.
 * Only the clip on screen and the next one are loaded.
 */
export function ReelPreview({ project, playing, playhead, onPlayhead, onTime, still, loopClip }: {
  project: ReelProject; playing: boolean; playhead: Playhead; onPlayhead: (next: Playhead) => void;
  /** Seconds since the start of the whole reel. */
  onTime: (seconds: number) => void;
  /** Shows this moment of the current clip while trimming. */
  still: number | null;
  /** Repeats the current clip instead of moving on, so the clip being edited stays put. */
  loopClip: boolean;
}) {
  const { clips, music } = project;
  const index = Math.min(playhead.index, clips.length - 1);
  const next = (index + 1) % clips.length;
  const before = clips.slice(0, index).reduce((sum, clip) => sum + clipSeconds(clip), 0);
  return <View style={StyleSheet.absoluteFill}>
    {clips.map((clip, i) => (i !== index && i !== next ? null : <ClipPlayer
      key={clip.id}
      clip={clip}
      active={i === index}
      turn={i === index ? playhead.turn : -1}
      from={i === index ? playhead.at : null}
      volume={project.volume}
      playing={playing && still === null}
      still={i === index ? still : null}
      onTime={seconds => onTime(before + (seconds - clip.start) / clip.speed)}
      onEnd={() => {
        const to = loopClip ? index : next;
        onPlayhead({ index: to, turn: playhead.turn + 1, at: null, cue: loopClip || to === 0 ? { time: loopClip ? before : 0 } : playhead.cue });
      }}
    />))}
    {music ? <MusicPlayer key={music.uri} music={music} playing={playing && still === null} cue={playhead.cue} /> : null}
  </View>;
}

function ClipPlayer({ clip, active, turn, from, volume, playing, still, onTime, onEnd }: {
  clip: ReelClipDraft; active: boolean; turn: number; from: number | null; volume: number; playing: boolean; still: number | null; onTime: (seconds: number) => void; onEnd: () => void;
}) {
  const player = useVideoPlayer(clip.uri, p => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.05;
    p.audioMixingMode = 'mixWithOthers';
    p.currentTime = clip.start;
  });
  const ended = useRef(false);
  const { start, end, speed, sound } = clip;
  useEffect(() => {
    player.playbackRate = speed;
    player.muted = !sound;
    player.volume = volume;
  }, [player, speed, sound, volume]);
  // To its starting moment whenever this clip's turn comes, and after trimming.
  const begin = from !== null && from >= start && from < end - 0.05 ? from : start;
  useEffect(() => {
    ended.current = false;
    player.currentTime = still ?? begin;
  }, [player, turn, begin, still]);
  useEffect(() => {
    if (active && playing) player.play(); else player.pause();
  }, [player, active, playing, turn]);

  const finish = () => {
    if (!active || !playing || ended.current) return;
    ended.current = true;
    onEnd();
  };
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (!active || !playing || ended.current) return;
    if (currentTime >= end - 0.03) finish(); else if (currentTime >= start - 0.1) onTime(Math.max(currentTime, start));
  });
  useEventListener(player, 'playToEnd', finish);

  return <VideoView player={player} style={[StyleSheet.absoluteFill, { opacity: active ? 1 : 0 }]} contentFit={clip.fit === 'fit' ? 'contain' : 'cover'} nativeControls={false} surfaceType="textureView" fullscreenOptions={{ enable: false }} pointerEvents="none" />;
}

/** The song under the reel: keeps in step with the reel and repeats from its chosen start. */
function MusicPlayer({ music, playing, cue }: { music: ReelMusic; playing: boolean; cue: { time: number } }) {
  const { offset, volume, duration } = music;
  const player = useVideoPlayer(music.uri, p => { p.loop = false; p.audioMixingMode = 'mixWithOthers'; });
  useEffect(() => {
    player.volume = volume;
  }, [player, volume]);
  useEffect(() => {
    player.currentTime = offset + (cue.time % Math.max(0.1, duration - offset));
  }, [player, cue, offset, duration]);
  useEffect(() => { if (playing) player.play(); else player.pause(); }, [player, playing]);
  useEventListener(player, 'playToEnd', () => {
    player.currentTime = offset;
    if (playing) player.play();
  });
  return null;
}

/** Play state for the preview. */
export function usePlayhead() {
  const [playhead, setPlayhead] = useState<Playhead>({ index: 0, turn: 0, at: null, cue: { time: 0 } });
  /** Jumps to a moment of the reel. */
  const seek = useCallback((project: ReelProject, seconds: number) => {
    const { index, at } = locate(project, seconds);
    setPlayhead(p => ({ index, turn: p.turn + 1, at, cue: { time: seconds } }));
  }, []);
  return { playhead, setPlayhead, seek };
}

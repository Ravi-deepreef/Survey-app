import { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../../i18n';
import { fonts, useColors } from '../../theme';
import { formatClock, meterLevel } from './aiUi';
import { MicOrb } from './MicOrb';
import { useAiColors } from './aiTheme';
import { usePulse } from './Motion';

/** Milliseconds since `startedAt` (epoch ms), re-rendering ~4×/s; frozen at `stoppedAt` when set. */
export function useElapsed(startedAt: number | null, stoppedAt: number | null = null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null || stoppedAt !== null) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [startedAt, stoppedAt]);
  if (startedAt === null) return 0;
  return Math.max(0, (stoppedAt ?? now) - startedAt);
}

/** M08 footer: red pulsing dot + m:ss recording time (ticks every second). */
export function RecTimer({ startedAt, stoppedAt }: { startedAt: number | null; stoppedAt: number | null }) {
  const ai = useAiColors();
  const colors = useColors();
  const { t } = useI18n();
  const ms = useElapsed(startedAt, stoppedAt);
  const dot = usePulse(1, 0.35, 1200, stoppedAt === null && startedAt !== null);
  const clock = formatClock(ms);
  const secs = Math.floor(ms / 1000);
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={t(secs === 1 ? 'ai.recordingTime.one' : 'ai.recordingTime.other', { secs })}
      style={[styles.timer, { backgroundColor: colors.surfaceMuted }]}
    >
      <Animated.View style={[styles.recDot, { backgroundColor: ai.recDot, opacity: dot }]} />
      <Text style={[styles.clock, { color: colors.text }]}>{clock}</Text>
    </View>
  );
}

type Recorder = { getStatus?: () => { metering?: number } };

/** Polls the recorder's metering (if enabled and supported) and drives the orb with it. */
export function ListeningOrb({ recorder, recording, processing }: { recorder: unknown; recording: boolean; processing?: boolean }) {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => {
    const r = recorder as Recorder;
    if (!recording || processing || typeof r?.getStatus !== 'function') {
      setLevel(null);
      return;
    }
    const t = setInterval(() => {
      try {
        setLevel(meterLevel(r.getStatus?.().metering));
      } catch {
        setLevel(null);
      }
    }, 100);
    return () => clearInterval(t);
  }, [recorder, recording, processing]);
  return <MicOrb level={level} processing={processing} />;
}

const styles = StyleSheet.create({
  timer: { height: 56, paddingHorizontal: 16, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  recDot: { width: 8, height: 8, borderRadius: 4 },
  clock: { fontFamily: fonts.semibold, fontSize: 17, fontVariant: ['tabular-nums'], minWidth: 38 },
});

import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Question } from '../../survey/store';
import { fonts, type Colors, useColors } from '../../theme';
import { AiBadge, ConfidencePill } from './AiBadge';
import { useAiColors, type AiColors } from './aiTheme';

type Option = Question['options'][number];

/** M07/M08: options not answerable yet; dashed outline, muted text. `grid` = two columns (M08). */
export function MutedOptions({ options, grid, dashed = true }: { options: Option[]; grid?: boolean; dashed?: boolean }) {
  const colors = useColors();
  const ai = useAiColors();
  const s = makeStyles(colors, ai);
  return (
    <View style={grid ? s.grid : s.list} accessibilityState={{ disabled: true }}>
      {options.map((o) => (
        <View
          key={o.id}
          style={[
            s.option,
            grid && s.gridItem,
            dashed
              ? { borderStyle: 'dashed', borderColor: ai.muteBorder, backgroundColor: ai.muteFill }
              : { borderColor: colors.border, backgroundColor: colors.surface },
          ]}
        >
          <View style={[s.radio, { borderStyle: dashed ? 'dashed' : 'solid', borderColor: ai.muteBorder }]} />
          <Text style={[s.label, { color: dashed ? colors.textTertiary : colors.muted }]}>{o.label}</Text>
        </View>
      ))}
    </View>
  );
}

type ResultProps = {
  question: Question;
  chosen: string[];
  /** Shown on the chosen option(s). */
  confidence: { label: string; low: boolean } | null;
};

/** M09: the captured answer highlighted (indigo border/fill + check) with confidence and AI tags. */
export function ResultOptions({ question: q, chosen, confidence }: ResultProps) {
  const colors = useColors();
  const ai = useAiColors();
  const s = makeStyles(colors, ai);
  const multi = q.type === 'multi_choice';
  return (
    <View style={s.list}>
      {q.options.map((o) => {
        const on = chosen.includes(o.id);
        return (
          <View
            key={o.id}
            accessible
            accessibilityRole={multi ? 'checkbox' : 'radio'}
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on, disabled: true }}
            style={[s.option, on ? s.optionOn : s.optionOff]}
          >
            <View style={[multi ? s.box : s.radio, on && { borderColor: colors.primary, backgroundColor: colors.primary }]}>
              {on && <Feather name="check" size={13} color={colors.onPrimary} />}
            </View>
            <Text style={[s.label, { color: colors.text }, on && s.labelOn]}>{o.label}</Text>
            {on && confidence && <ConfidencePill label={confidence.label} low={confidence.low} />}
            {on && <AiBadge />}
          </View>
        );
      })}
    </View>
  );
}

type PickProps = {
  question: Question;
  chosen: string[];
  guess: string[];
  confidence: { label: string; low: boolean } | null;
  onPick: (optionId: string) => void;
};

/** M11: tap to change the AI's best guess. */
export function PickOptions({ question: q, chosen, guess, confidence, onPick }: PickProps) {
  const colors = useColors();
  const ai = useAiColors();
  const s = makeStyles(colors, ai);
  const multi = q.type === 'multi_choice';
  return (
    <View style={s.list}>
      {q.options.map((o) => {
        const on = chosen.includes(o.id);
        const isGuess = guess.includes(o.id);
        return (
          <Pressable
            key={o.id}
            accessibilityRole={multi ? 'checkbox' : 'radio'}
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
            onPress={() => onPick(o.id)}
            style={[s.option, on ? s.optionOn : s.optionOff, { paddingRight: 12 }]}
          >
            {multi ? (
              <View style={[s.box, on && { borderColor: colors.primary, backgroundColor: colors.primary }]}>
                {on && <Feather name="check" size={13} color={colors.onPrimary} />}
              </View>
            ) : (
              <View style={[s.radio, s.radioSolid, on && { borderColor: colors.primary }]}>
                {on && <View style={[s.radioDot, { backgroundColor: colors.primary }]} />}
              </View>
            )}
            <Text style={[s.label, { color: colors.text }, on && s.labelOn]}>{o.label}</Text>
            {isGuess && <AiBadge />}
            {isGuess && confidence && <ConfidencePill label={confidence.label} low={confidence.low} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Colors, ai: AiColors) =>
  StyleSheet.create({
    list: { gap: 8 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    gridItem: { flexBasis: '47%', flexGrow: 1, minHeight: 52 },
    option: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      borderRadius: 14,
      borderWidth: 1.5,
    },
    optionOn: {
      minHeight: 64,
      borderColor: colors.primary,
      backgroundColor: colors.primaryTint,
      shadowColor: colors.primary,
      shadowOpacity: 0.12,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 0 },
    },
    optionOff: { borderColor: colors.border, backgroundColor: colors.surface },
    radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: ai.muteBorder, alignItems: 'center', justifyContent: 'center' },
    radioSolid: { borderWidth: 2, backgroundColor: colors.surface },
    radioDot: { width: 10, height: 10, borderRadius: 5 },
    box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: ai.muteBorder, alignItems: 'center', justifyContent: 'center' },
    label: { flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 24 },
    labelOn: { fontFamily: fonts.semibold },
  });

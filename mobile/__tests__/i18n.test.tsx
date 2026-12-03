import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import {
  I18nProvider,
  LANGUAGES,
  currentLang,
  speechLocale,
  translate,
  useI18n,
} from '../src/i18n';

jest.mock('expo-secure-store', () => jest.requireActual('../test-utils/helpers').memorySecureStore());

describe('translate()', () => {
  it('returns the string for the language', () => {
    expect(translate('en', 'language.title')).toBe('Choose your language');
    expect(translate('hi', 'language.title')).toBe('अपनी भाषा चुनें');
  });

  it('falls back to English, then to the key itself', () => {
    expect(translate('hi', '__only_in_tests__')).toBe('__only_in_tests__');
  });

  it('fills {placeholders}', () => {
    expect(translate('en', 'language.continueIn', { language: 'Hindi' })).toBe('Continue in Hindi');
  });
});

describe('language helpers', () => {
  it('lists English and Hindi with native names', () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual(['en', 'hi']);
    expect(LANGUAGES.find((l) => l.code === 'hi')?.nativeName).toBe('हिन्दी');
  });

  it('maps languages to Indian speech voices', () => {
    expect(speechLocale('en')).toBe('en-IN');
    expect(speechLocale('hi')).toBe('hi-IN');
  });
});

function Probe() {
  const { lang, t, hasChosen, setLang } = useI18n();
  return (
    <>
      <Text testID="lang">{lang}</Text>
      <Text testID="chosen">{String(hasChosen)}</Text>
      <Text testID="title">{t('language.title')}</Text>
      <Text testID="pick-hi" onPress={() => setLang('hi')}>
        hi
      </Text>
    </>
  );
}

describe('I18nProvider', () => {
  it('defaults to English and not chosen, then persists a choice', async () => {
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('lang')).toHaveTextContent('en'));
    expect(screen.getByTestId('chosen')).toHaveTextContent('false');

    await act(async () => {
      screen.getByTestId('pick-hi').props.onPress();
    });

    expect(screen.getByTestId('lang')).toHaveTextContent('hi');
    expect(screen.getByTestId('chosen')).toHaveTextContent('true');
    expect(screen.getByTestId('title')).toHaveTextContent('अपनी भाषा चुनें');
    expect(currentLang()).toBe('hi');

    const SecureStore = jest.requireMock('expo-secure-store');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('survey.language', 'hi');
  });
});

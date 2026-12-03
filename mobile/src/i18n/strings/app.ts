// UI strings for every screen except AI mode (that lives in ./ai.ts).
// Keep the same keys in en and hi. Dotted keys by screen: 'login.*', 'survey.*', 'question.*', ...
export const app: { en: Record<string, string>; hi: Record<string, string> } = {
  en: {
    'language.title': 'Choose your language',
    'language.subtitle': 'The app, the AI voice and the answers will use this language.',
    'language.continueIn': 'Continue in {language}',
    'language.change': 'Change language',
  },
  hi: {
    'language.title': 'अपनी भाषा चुनें',
    'language.subtitle': 'ऐप, AI आवाज़ और जवाब इसी भाषा में होंगे।',
    'language.continueIn': '{language} में आगे बढ़ें',
    'language.change': 'भाषा बदलें',
  },
};

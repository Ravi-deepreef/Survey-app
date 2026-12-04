// UI and spoken strings for AI mode (AiQuestion + components/ai/**).
// Keep the same keys in en and hi. Dotted keys: 'ai.*'.
// 'ai.speak.*' keys are read aloud by text-to-speech; everything else is shown on screen.
// Where the UI splits a value around a {placeholder} (e.g. 'ai.gotIt'), the
// placeholder may sit anywhere, so Hindi word order works.
export const ai: { en: Record<string, string>; hi: Record<string, string> } = {
  en: {
    // chips
    'ai.chip.speaking': 'AI is speaking',
    'ai.chip.listening': 'AI is listening',
    'ai.chip.thinking': 'AI is thinking',
    'ai.chip.reasking': 'Re-asking',

    'ai.questionN': 'Question {n}',
    'ai.skipQuestion': 'Skip question',

    // M07 speaking
    'ai.readingQuestion': 'Reading question…',
    'ai.options': 'Options',
    'ai.readAloudNext': 'Read aloud next',
    'ai.switchToManual': 'Switch to manual',
    'ai.skipReading': 'Skip reading',
    'ai.noHindiVoice': 'This phone has no Hindi voice installed. Questions may be read in another voice.',

    // M08 listening
    'ai.listenTitle': 'Listening… speak your answer',
    'ai.understanding': 'Understanding your answer…',
    'ai.hint.say': 'Say {options}',
    'ai.hint.multi': 'Say one or more options',
    'ai.hint.open': 'Speak the answer',
    'ai.or': 'or',
    'ai.stop': 'Stop',
    'ai.processing': 'Processing…',
    'ai.recordingTime.one': 'Recording time {secs} second',
    'ai.recordingTime.other': 'Recording time {secs} seconds',
    'ai.error.micPermission': 'Microphone permission is needed for AI mode',

    // M09 captured
    'ai.gotIt': 'Got it: {answer}',
    'ai.confirmedBySurveyor': 'Confirmed by surveyor',
    'ai.heardFromRespondent': 'Heard from respondent',
    'ai.confidence': '{pct}% confidence',
    'ai.confidenceLow': 'Low · {pct}%',
    'ai.nextIn': 'Next question in {secs}s',
    'ai.nextIn.a11y.one': 'Next question in {secs} second',
    'ai.nextIn.a11y.other': 'Next question in {secs} seconds',
    'ai.movingOn': 'Moving on automatically · Undo to ask again',
    'ai.undo': 'Undo',
    'ai.change': 'Change',

    // M10 re-ask
    'ai.reask.banner': 'Sorry, I didn’t catch that. Asking again (attempt {n} of {max})',
    'ai.reask.heard': 'Heard: {text}',
    'ai.reask.rereading': 'Re-reading question…',
    'ai.reask.listenAfter': 'Listening starts right after',
    'ai.reask.optionsHint': 'Options read aloud · tap to answer manually',
    'ai.reask.optionsA11y': 'Tap options to answer manually',
    'ai.answerManually': 'Answer manually',

    // M11 confirm
    'ai.confirm.title': 'Please confirm the answer',
    'ai.confirm.unclear.one': 'The respondent’s answer was unclear after {n} attempt.',
    'ai.confirm.unclear.other': 'The respondent’s answer was unclear after {n} attempts.',
    'ai.confirm.attemptN': 'Attempt {n}',
    'ai.confirm.nothingHeard': '(nothing heard)',
    'ai.confirm.bestGuess': 'AI best guess',
    'ai.confirm.tapToChange': 'Tap to change',
    'ai.confirm.editToChange': 'Edit if needed',
    'ai.answerInput': 'Answer',
    'ai.typeAnswer': 'Type the answer',
    'ai.confirm.askAgain': 'Ask again',
    'ai.confirm.confirmNext': 'Confirm & Next',
    'ai.confirm.markedAs': 'Marked as',
    'ai.confirm.aiConfirmed': 'AI-confirmed',
    'ai.confirm.inResults': 'in results',

    // spoken (text-to-speech)
    'ai.speak.options': 'Options:',
    'ai.speak.end': '.',
    'ai.speak.gotIt': 'Got it: {answer}',
    'ai.speak.repeat': 'Sorry, could you repeat?',
  },
  hi: {
    'ai.chip.speaking': 'AI बोल रहा है',
    'ai.chip.listening': 'AI सुन रहा है',
    'ai.chip.thinking': 'AI सोच रहा है',
    'ai.chip.reasking': 'दोबारा पूछ रहे हैं',

    'ai.questionN': 'प्रश्न {n}',
    'ai.skipQuestion': 'प्रश्न छोड़ें',

    'ai.readingQuestion': 'प्रश्न पढ़ा जा रहा है…',
    'ai.options': 'विकल्प',
    'ai.readAloudNext': 'इसके बाद पढ़े जाएँगे',
    'ai.switchToManual': 'मैन्युअल पर जाएँ',
    'ai.skipReading': 'पढ़ना छोड़ें',
    'ai.noHindiVoice': 'इस फ़ोन में हिंदी आवाज़ इंस्टॉल नहीं है। प्रश्न किसी दूसरी आवाज़ में पढ़े जा सकते हैं।',

    'ai.listenTitle': 'सुन रहे हैं… अपना जवाब बोलें',
    'ai.understanding': 'आपका जवाब समझ रहे हैं…',
    'ai.hint.say': '{options} बोलें',
    'ai.hint.multi': 'एक या अधिक विकल्प बोलें',
    'ai.hint.open': 'उत्तर बोलें',
    'ai.or': 'या',
    'ai.stop': 'रोकें',
    'ai.processing': 'प्रोसेस हो रहा है…',
    'ai.recordingTime.one': 'रिकॉर्डिंग समय {secs} सेकंड',
    'ai.recordingTime.other': 'रिकॉर्डिंग समय {secs} सेकंड',
    'ai.error.micPermission': 'AI मोड के लिए माइक्रोफ़ोन की अनुमति ज़रूरी है',

    'ai.gotIt': 'जवाब मिला: {answer}',
    'ai.confirmedBySurveyor': 'सर्वेयर ने पुष्टि की',
    'ai.heardFromRespondent': 'उत्तरदाता से सुना गया',
    'ai.confidence': '{pct}% विश्वास',
    'ai.confidenceLow': 'कम · {pct}%',
    'ai.nextIn': '{secs} सेकंड में अगला प्रश्न',
    'ai.nextIn.a11y.one': '{secs} सेकंड में अगला प्रश्न',
    'ai.nextIn.a11y.other': '{secs} सेकंड में अगला प्रश्न',
    'ai.movingOn': 'अपने आप आगे बढ़ रहे हैं · फिर से पूछने के लिए पूर्ववत करें',
    'ai.undo': 'पूर्ववत करें',
    'ai.change': 'बदलें',

    'ai.reask.banner': 'माफ़ कीजिए, मैं समझ नहीं पाया। फिर से पूछ रहे हैं (प्रयास {n} / {max})',
    'ai.reask.heard': 'सुना: {text}',
    'ai.reask.rereading': 'प्रश्न फिर से पढ़ा जा रहा है…',
    'ai.reask.listenAfter': 'इसके तुरंत बाद सुनना शुरू होगा',
    'ai.reask.optionsHint': 'विकल्प पढ़कर सुनाए गए · मैन्युअल जवाब के लिए टैप करें',
    'ai.reask.optionsA11y': 'मैन्युअल जवाब देने के लिए विकल्पों पर टैप करें',
    'ai.answerManually': 'मैन्युअल जवाब दें',

    'ai.confirm.title': 'कृपया जवाब की पुष्टि करें',
    'ai.confirm.unclear.one': '{n} प्रयास के बाद भी उत्तरदाता का जवाब स्पष्ट नहीं था।',
    'ai.confirm.unclear.other': '{n} प्रयासों के बाद भी उत्तरदाता का जवाब स्पष्ट नहीं था।',
    'ai.confirm.attemptN': 'प्रयास {n}',
    'ai.confirm.nothingHeard': '(कुछ सुनाई नहीं दिया)',
    'ai.confirm.bestGuess': 'AI का सबसे अच्छा अनुमान',
    'ai.confirm.tapToChange': 'बदलने के लिए टैप करें',
    'ai.confirm.editToChange': 'ज़रूरत हो तो बदलें',
    'ai.answerInput': 'उत्तर',
    'ai.typeAnswer': 'उत्तर यहाँ लिखें',
    'ai.confirm.askAgain': 'फिर से पूछें',
    'ai.confirm.confirmNext': 'पुष्टि करें और आगे',
    'ai.confirm.markedAs': 'परिणामों में',
    'ai.confirm.aiConfirmed': 'AI-पुष्टि',
    'ai.confirm.inResults': 'के रूप में दर्ज',

    'ai.speak.options': 'विकल्प:',
    'ai.speak.end': '।',
    'ai.speak.gotIt': 'ठीक है: {answer}',
    'ai.speak.repeat': 'माफ़ कीजिए, क्या आप दोहरा सकते हैं?',
  },
};

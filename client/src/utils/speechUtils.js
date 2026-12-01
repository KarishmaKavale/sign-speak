export const speechSupported = () =>
  typeof window !== "undefined" && "speechSynthesis" in window;

export const speakText = (text, lang = "en-US") => {
  if (!text || !speechSupported()) return;

  window.speechSynthesis.cancel();

  setTimeout(() => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;

    window.speechSynthesis.speak(utterance);
  }, 150);
};

export const stopSpeaking = () => {
  if (speechSupported()) window.speechSynthesis.cancel();
};

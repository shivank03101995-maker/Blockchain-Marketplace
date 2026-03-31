import { useLanguage } from "../context/LanguageContext";

const labels = {
  en: {
    language: "Language",
    english: "English",
    hindi: "Hindi"
  },
  hi: {
    language: "भाषा",
    english: "अंग्रेज़ी",
    hindi: "हिंदी"
  }
};

export default function LanguageSelect() {
  const { language, setLanguage } = useLanguage();
  const copy = labels[language];

  return (
    <div className="language-select-wrap">
      <label htmlFor="languageSelect">{copy.language}:</label>
      <select id="languageSelect" value={language} onChange={(e) => setLanguage(e.target.value)}>
        <option value="en">{copy.english}</option>
        <option value="hi">{copy.hindi}</option>
      </select>
    </div>
  );
}

import { createContext, useContext } from "react";

export const LANGUAGE_STORAGE_KEY = "landrecords-language";

const LanguageContext = createContext({
  language: "en",
  setLanguage: () => {}
});

export function LanguageProvider({ value, children }) {
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

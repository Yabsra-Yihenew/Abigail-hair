import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import dictionary from '../translations.json';

const LanguageContext = createContext(null);
export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => { try { return localStorage.getItem('ahf_language') === 'am' ? 'am' : 'en'; } catch { return 'en'; } });
  useEffect(() => {
    document.documentElement.lang = language;
    document.body.dataset.language = language;
    try { localStorage.setItem('ahf_language', language); } catch {}
  }, [language]);
  const value = useMemo(() => ({ language, setLanguage, t: text => {
    if (language !== 'am' || text == null) return text ?? '';
    const source = String(text), key = source.trim();
    if (dictionary[key] !== undefined) return source.replace(key, dictionary[key]);
    const core = key.replace(/[\s↗←→+]+$/u, '').trim();
    return dictionary[core] !== undefined ? source.replace(core, dictionary[core]) : source;
  } }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() { return useContext(LanguageContext); }
export function T({ children }) { const { t } = useLanguage(); return <>{t(children)}</>; }

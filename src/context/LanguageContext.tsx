import React, { createContext, useCallback, useContext, useState } from 'react';
import type { NavTab } from '../types/crm';

export type CRMLanguage = 'en' | 'hi-latn' | 'hi' | 'gu';

export const LANGUAGE_OPTIONS: Array<{
  id: CRMLanguage;
  label: string;
  nativeLabel: string;
  description: string;
}> = [
  { id: 'en', label: 'English', nativeLabel: 'English', description: 'Standard professional English' },
  { id: 'hi-latn', label: 'Hinglish', nativeLabel: 'Hinglish', description: 'Hindi written in English script' },
  { id: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', description: 'हिंदी में पूरा CRM इंटरफ़ेस' },
  { id: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી', description: 'ગુજરાતીમાં સંપૂર્ણ CRM ઇન્ટરફેસ' },
];

type TranslationDict = Record<string, string>;

const DICTIONARIES: Record<CRMLanguage, TranslationDict> = {
  en: {
    'nav.dashboard': 'Dashboard',
    'nav.catalog': 'Showcase',
    'nav.leads': 'Leads',
    'nav.properties': 'Properties',
    'nav.visits': 'Site Visits',
    'nav.notes': 'Notes',
    'nav.finance': 'Business Finance',
    'nav.templates': 'WhatsApp',
    'nav.wa_notifications': 'WA Notifications',
    'nav.staff': 'Team & Staff',
    'nav.settings': 'Settings',
    'nav.signOut': 'Sign Out / Switch',
    'nav.more': 'More',
    'common.searchPlaceholder': 'Search leads, projects, localities...',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.verify': 'Verify',
    'common.download': 'Download',
    'common.restore': 'Restore',
    'common.push': 'Push to Server',
    'settings.title': 'Settings & Workspace',
    'settings.subtitle': 'Manage branding, CRM language, backups, security, and WhatsApp preferences',
    'settings.tab.general': 'General & Showcase',
    'settings.tab.brand': 'Brand & Theme',
    'settings.tab.language': 'Language',
    'settings.tab.backup': 'Backup & Restore',
    'settings.tab.security': 'WhatsApp & Security',
    'settings.tab.admin': 'Data & Admin',
    'leads.title': 'Lead Pipeline',
    'leads.addLead': 'Add Lead',
    'leads.allTeam': 'All Team',
    'leads.unassigned': 'Unassigned',
    'leads.handledBy': 'Handled by',
  },
  'hi-latn': {
    'nav.dashboard': 'Dashboard',
    'nav.catalog': 'Showcase',
    'nav.leads': 'Leads',
    'nav.properties': 'Properties',
    'nav.visits': 'Site Visits',
    'nav.notes': 'Notes',
    'nav.finance': 'Business Finance',
    'nav.templates': 'WhatsApp',
    'nav.wa_notifications': 'WA Alerts',
    'nav.staff': 'Team & Staff',
    'nav.settings': 'Settings',
    'nav.signOut': 'Sign Out / Badlein',
    'nav.more': 'Aur',
    'common.searchPlaceholder': 'Leads, projects, area khojein...',
    'common.save': 'Save Karein',
    'common.cancel': 'Cancel',
    'common.verify': 'Verify Karein',
    'common.download': 'Download',
    'common.restore': 'Restore Karein',
    'common.push': 'Server Par Push',
    'settings.title': 'Settings & Workspace',
    'settings.subtitle': 'Brand colors, CRM language, data backup, security aur WhatsApp control',
    'settings.tab.general': 'General & Showcase',
    'settings.tab.brand': 'Brand & Colors',
    'settings.tab.language': 'Language (Bhasha)',
    'settings.tab.backup': 'Backup & Restore',
    'settings.tab.security': 'WhatsApp & PIN',
    'settings.tab.admin': 'Data & Admin',
    'leads.title': 'Lead Pipeline',
    'leads.addLead': 'Nayi Lead',
    'leads.allTeam': 'Puri Team',
    'leads.unassigned': 'Unassigned',
    'leads.handledBy': 'Handler',
  },
  hi: {
    'nav.dashboard': 'डैशबोर्ड',
    'nav.catalog': 'शोकेस',
    'nav.leads': 'लीड्स',
    'nav.properties': 'प्रॉपर्टीज़',
    'nav.visits': 'साइट विज़िट',
    'nav.notes': 'नोट्स',
    'nav.finance': 'बिज़नेस फाइनेंस',
    'nav.templates': 'व्हाट्सऐप',
    'nav.wa_notifications': 'WA सूचनाएँ',
    'nav.staff': 'टीम और स्टाफ',
    'nav.settings': 'सेटिंग्स',
    'nav.signOut': 'साइन आउट / बदलें',
    'nav.more': 'अन्य',
    'common.searchPlaceholder': 'लीड्स, प्रोजेक्ट्स, इलाका खोजें...',
    'common.save': 'सेव करें',
    'common.cancel': 'रद्द करें',
    'common.verify': 'वेरीफाई करें',
    'common.download': 'डाउनलोड',
    'common.restore': 'रिस्टोर करें',
    'common.push': 'सर्वर पर पुश करें',
    'settings.title': 'सेटिंग्स और वर्कस्पेस',
    'settings.subtitle': 'ब्रांडिंग, CRM भाषा, बैकअप, सुरक्षा और व्हाट्सऐप प्रबंधन',
    'settings.tab.general': 'जनरल व शोकेस',
    'settings.tab.brand': 'ब्रांड और थीम',
    'settings.tab.language': 'भाषा (Language)',
    'settings.tab.backup': 'बैकअप व रिस्टोर',
    'settings.tab.security': 'व्हाट्सऐप व पिन',
    'settings.tab.admin': 'डेटा और एडमिन',
    'leads.title': 'लीड पाइपलाइन',
    'leads.addLead': 'नई लीड जोड़ें',
    'leads.allTeam': 'पूरी टीम',
    'leads.unassigned': 'अनअसाइन्ड',
    'leads.handledBy': 'हैंडलर',
  },
  gu: {
    'nav.dashboard': 'ડેશબોર્ડ',
    'nav.catalog': 'શોકેસ',
    'nav.leads': 'લીડ્સ',
    'nav.properties': 'પ્રોપર્ટીઝ',
    'nav.visits': 'સાઇટ વિઝિટ',
    'nav.notes': 'નોટ્સ',
    'nav.finance': 'બિઝનેસ ફાઇનાન્સ',
    'nav.templates': 'વોટ્સએપ',
    'nav.wa_notifications': 'WA સૂચનાઓ',
    'nav.staff': 'ટીમ અને સ્ટાફ',
    'nav.settings': 'સેટિંગ્સ',
    'nav.signOut': 'સાઇન આઉટ / બદલો',
    'nav.more': 'વધુ',
    'common.searchPlaceholder': 'લીડ્સ, પ્રોજેક્ટ્સ, વિસ્તાર શોધો...',
    'common.save': 'સેવ કરો',
    'common.cancel': 'રદ કરો',
    'common.verify': 'વેરિફાય કરો',
    'common.download': 'ડાઉનલોડ',
    'common.restore': 'રિસ્ટોર કરો',
    'common.push': 'સર્વર પર પુશ કરો',
    'settings.title': 'સેટિંગ્સ અને વર્કસ્પેસ',
    'settings.subtitle': 'બ્રાન્ડિંગ, CRM ભાષા, બેકઅપ, સુરક્ષા અને વોટ્સએપ મેનેજમેન્ટ',
    'settings.tab.general': 'જનરલ અને શોકેસ',
    'settings.tab.brand': 'બ્રાન્ડ અને થીમ',
    'settings.tab.language': 'ભાષા (Language)',
    'settings.tab.backup': 'બેકઅપ અને રિસ્ટોર',
    'settings.tab.security': 'વોટ્સએપ અને પિન',
    'settings.tab.admin': 'ડેટા અને એડમિન',
    'leads.title': 'લીડ પાઇપલાઇન',
    'leads.addLead': 'નવી લીડ ઉમેરો',
    'leads.allTeam': 'સમગ્ર ટીમ',
    'leads.unassigned': 'અનઅસાઈન્ડ',
    'leads.handledBy': 'હેન્ડલર',
  },
};

const LANG_STORAGE_KEY = 'kivex_crm_lang_v1';

interface LanguageContextValue {
  language: CRMLanguage;
  setLanguage: (lang: CRMLanguage) => void;
  t: (key: string, fallback?: string) => string;
  navLabel: (tab: NavTab) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<CRMLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY) as CRMLanguage | null;
      if (saved && ['en', 'hi-latn', 'hi', 'gu'].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const setLanguage = useCallback((lang: CRMLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, []);

  const t = useCallback(
    (key: string, fallback?: string) => {
      return DICTIONARIES[language]?.[key] ?? DICTIONARIES.en[key] ?? fallback ?? key;
    },
    [language]
  );

  const navLabel = useCallback(
    (tab: NavTab) => t(`nav.${tab}`, tab),
    [t]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, navLabel }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'en' as CRMLanguage,
      setLanguage: () => {},
      t: (key: string, fallback?: string) => DICTIONARIES.en[key] ?? fallback ?? key,
      navLabel: (tab: NavTab) => DICTIONARIES.en[`nav.${tab}`] ?? tab,
    };
  }
  return ctx;
}

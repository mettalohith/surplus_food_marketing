import { createContext, useContext, useState } from 'react';

const LanguageContext = createContext(null);

const UI_STRINGS = {
  en: {
    exploreFood: 'Explore Food',
    myOrders: 'My Orders',
    foodSafetyAdvisor: 'Food Safety Advisor',
    groupOrders: 'Group Orders',
    recommendations: 'Recommended For You',
    surpriseBoxes: 'Surprise Food Boxes',
    viewOriginal: 'View Original',
    translateListing: 'Translate',
  },
  te: {
    exploreFood: 'ఆహారాన్ని అన్వేషించండి',
    myOrders: 'నా ఆర్డర్లు',
    foodSafetyAdvisor: 'ఆహార భద్రతా సలహాదారు',
    groupOrders: 'గ్రూప్ ఆర్డర్లు',
    recommendations: 'మీ కోసం సిఫార్సులు',
    surpriseBoxes: 'సర్ప్రైజ్ ఫుడ్ బాక్స్‌లు',
    viewOriginal: 'అసలు పాఠ్యం చూడండి',
    translateListing: 'అనువదించండి',
  },
  hi: {
    exploreFood: 'भोजन खोजें',
    myOrders: 'मेरे ऑर्डर',
    foodSafetyAdvisor: 'खाद्य सुरक्षा सलाहकार',
    groupOrders: 'ग्रुप ऑर्डर',
    recommendations: 'आपके लिए सुझाव',
    surpriseBoxes: 'सरप्राइज फूड बॉक्स',
    viewOriginal: 'मूल देखें',
    translateListing: 'अनुवाद करें',
  },
};

export const LanguageProvider = ({ children }) => {
  const [language, setLanguageState] = useState(() => {
    try {
      return localStorage.getItem('surplusguard_lang') || 'en';
    } catch {
      return 'en';
    }
  });

  const setLanguage = (lang) => {
    const valid = ['en', 'te', 'hi'].includes(lang) ? lang : 'en';
    setLanguageState(valid);
    try {
      localStorage.setItem('surplusguard_lang', valid);
    } catch {
      // Ignore storage failures
    }
  };

  const t = (key) => UI_STRINGS[language]?.[key] || UI_STRINGS.en[key] || key;

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
};

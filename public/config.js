// הגדרות האתר. אחרי הקמת Supabase מעתיקים לכאן את שני הערכים מ-Project Settings > API.
// כששני השדות ריקים האתר עובד במצב הדגמה: הנתונים נשמרים רק בדפדפן ואין התחברות אמיתית.
window.APP_CONFIG = {
  supabaseUrl: "",        // לדוגמה: "https://abcdefgh.supabase.co"
  supabaseAnonKey: "",    // המפתח הציבורי: Publishable key (sb_publishable_...). לעולם לא את ה-Secret key!
  examDate: null,
  showMyInsights: true,   // דף "ההתקדמות שלי" למתמחים. false מסתיר אותו (הנתונים עדיין נאספים)         // תאריך הבחינה כשיפורסם, בפורמט "2027-06-22"
  programName: "שלב א' – פסיכיאטריה של הילד והמתבגר"
};

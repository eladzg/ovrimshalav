// הגדרות האתר. אחרי הקמת Supabase מעתיקים לכאן את שני הערכים מ-Project Settings > API.
// כששני השדות ריקים האתר עובד במצב הדגמה: הנתונים נשמרים רק בדפדפן ואין התחברות אמיתית.
window.APP_CONFIG = {
  supabaseUrl: "https://zlpgqmpbqdpkrhfzgthq.supabase.co",        // לדוגמה: "https://abcdefgh.supabase.co"
  supabaseAnonKey: "sb_publishable_rh-dESWtKajZD7tQDIt7GQ_pTTYG5VH",    // המפתח הציבורי: Publishable key (sb_publishable_...). לעולם לא את ה-Secret key!
  examDate: null,         // תאריך הבחינה כשיפורסם, בפורמט "2027-06-22"
  live: "daily",           // שיעור מקוון בתוך האתר: "daily" (דורש את פונקציית השרת live ומפתח Daily), או "" לכיבוי
  demoEntry: false,        // כפתור "כניסה להתנסות" במסך הכניסה. false מסתיר אותו (לחסימה מלאה: לכבות ב-Supabase את Allow anonymous sign-ins)
  showMyInsights: true,   // דף "ההתקדמות שלי" למתמחים. false מסתיר אותו (הנתונים עדיין נאספים)
  programName: "שלב א' – פסיכיאטריה של הילד והמתבגר",
  contactEmail: "",     // דואר לפניות בנושא פרטיות ותנאי שימוש (אם ריק: פרטי רכז/ת הנגישות, ואם גם הם ריקים: דרך המרצה)
  // רכז/ת הנגישות: מופיע בהצהרת הנגישות (חובה לפי התקנות). שם, דואר וטלפון
  accessibility: { name: "", email: "", phone: "" }
};

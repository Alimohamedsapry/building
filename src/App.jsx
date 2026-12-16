/* =============================================================================
 * دفتر حسابات استكمال العمارة — المرحلة الأولى
 * العاشر من رمضان، الحي 28 — بدروم + 4 أدوار
 *
 * ملف واحد: React + Tailwind CSS + lucide-react + Recharts.
 * لا يوجد أي اتصال بالشبكة غير تحميل خطّي Cairo و Tajawal من Google Fonts.
 *
 * ترتيب الأقسام:
 *   1 الثوابت والقاموس
 *   2 أدوات المال والتنسيق
 *   3 المحلّل
 *   4 الاختبارات
 *   5 التخزين والترحيل
 *   6 الـ selectors
 *   7 المكوّنات المشتركة
 *   8 الصفحات
 *   9 التطبيق
 *
 * المزامنة بين الأجهزة: Firebase (تسجيل دخول Google + Firestore بتخزين محلي يعمل أوفلاين).
 *   ضع إعدادات مشروعك في FIREBASE_CONFIG (القسم 1). إن تُركت null يعمل التطبيق محلياً فقط.
 *
 * المرحلة الثانية (المستحقات، التكلفة المتوقعة، PWA) تُضاف عبر:
 *   - إضافة عنصر في NAV_ITEMS + صفحة في القسم 8
 *   - رفع SCHEMA_VERSION وإضافة خطوة في migrate()
 *   - selectors جديدة في القسم 6 تقرأ من نفس entries/parties
 * ========================================================================== */

import React, {
  useState, useEffect, useMemo, useRef, useCallback, createContext, useContext,
} from 'react';
import {
  Home, PlusCircle, List, Layers, MoreHorizontal, Mic, MicOff, Package, HardHat,
  Coffee, Settings as SettingsIcon, Download, Upload, Printer, Trash2, Pencil,
  Undo2, Check, X, AlertTriangle, Search, Filter, RotateCcw, Sun, Moon, Info,
  ChevronLeft, ChevronDown, ChevronUp, FlaskConical, Link2, Unlink, Calendar,
  User, Users, Building2, Wallet, TrendingDown, Calculator, Keyboard, FileText,
  Database, CheckCircle2, XCircle, Plus, Scissors, Globe, MessageCircle, TrendingUp, Wifi, WifiOff, Smartphone, RefreshCw, Camera, Image as ImageIcon, ListChecks, Sparkles, MapPin, BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip,
  CartesianGrid, LineChart, Line,
} from 'recharts';
import { initializeApp } from 'firebase/app';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, writeBatch, getDoc, getDocs, setDoc, deleteDoc,
} from 'firebase/firestore';

// =============================================================================
// 1. الثوابت والقاموس
// =============================================================================

/* ---- اللغة (عربي / English) ----
 * النصوص في الكود بالعربي، و tr() يترجمها للإنجليزي وقت العرض لو اللغة en.
 * البيانات المخزّنة (الأصناف، الوحدات، الملاحظات) تفضل كما هي — الترجمة للعرض فقط.
 * المحلّل الذكي يفهم العامية المصرية في اللغتين. */
let LANG = 'ar';
const isEN = () => LANG === 'en';
const AR_RE = /[؀-ۿ]/;
// جمل فيها أرقام أو أسماء متغيرة — تُترجم بنمط
const EN_PATTERNS = [
  [/^القيد (\d+): (.+)$/, (m) => `Entry ${m[1]}: ${tr(m[2])}`],
  [/^الطرف (\d+): (.+)$/, (m) => `Party ${m[1]}: ${tr(m[2])}`],
  [/^الدفعة (\d+): (.+)$/, (m) => `Payment ${m[1]}: ${tr(m[2])}`],
  [/^نسخة الملف \((.+)\) أحدث من التطبيق \((.+)\)$/, (m) => `File version (${m[1]}) is newer than the app (${m[2]})`],
  [/^الكمية أكبر من كل الأرصدة المتاحة \(ينقص (\S+) (.+)\)$/, (m) => `The quantity exceeds all available balances (short by ${m[1]} ${tr(m[2])})`],
  [/^الكمية أكبر من رصيد هذا القيد \((\S+) (.+)\)$/, (m) => `The quantity exceeds this entry's balance (${m[1]} ${tr(m[2])})`],
  [/^القيمة \((.+)\) تتجاوز الرصيد المتبقي للقيد \((.+)\)$/, (m) => `The value (${tr(m[1])}) exceeds the entry's remaining balance (${tr(m[2])})`],
  [/^كمية المرتجع \((.+)\) تتجاوز الكمية المتاحة \((\S+) (.+)\)$/, (m) => `Return quantity (${m[1]}) exceeds the available quantity (${m[2]} ${tr(m[3])})`],
  [/^خصم فوري على: (.+)$/, (m) => `Instant discount on: ${m[1]}`],
  [/^جزء (\d+) من (\d+)$/, (m) => `Part ${m[1]} of ${m[2]}`],
  [/^(.*\d) ج\.م$/, (m) => `${m[1]} EGP`],
];
function tr(s) {
  if (LANG !== 'en' || typeof s !== 'string' || !AR_RE.test(s)) return s;
  const hit = EN[s];
  if (hit !== undefined) return hit;
  for (const [re, fn] of EN_PATTERNS) { const m = s.match(re); if (m) return fn(m); }
  // قوائم مجمّعة ("أ · ب" أو "أ — ب") تُترجم جزءاً جزءاً
  if (/ · | — /.test(s)) return s.split(/( · | — )/).map((x) => (/^ [·—] $/.test(x) ? x : tr(x))).join('');
  return s;
}
function setLanguage(lang) {
  LANG = lang === 'en' ? 'en' : 'ar';
  UNASSIGNED_LABEL = tr('غير مُخصَّص');
  if (typeof document !== 'undefined') {
    document.documentElement.lang = LANG === 'en' ? 'en' : 'ar';
    document.documentElement.dir = LANG === 'en' ? 'ltr' : 'rtl';
  }
}

const EN = {
  "نص المبلغ": "Half",
  "كاش": "Cash",
  "تحويل": "Transfer",
  "شيك": "Cheque",
  "محفظة": "Wallet",
  "مدفوع": "Paid",
  "جزئي": "Partial",
  "آجل": "On credit",
  "استرداد نقدي": "Cash refund",
  "رصيد عند المورد": "Credit with supplier",
  "مستحق له": "We owe",
  "مقدم عنده": "Advance with them",
  "خالص": "Settled",
  "المبلغ (ج.م)": "Amount (EGP)",
  "تاريخ الدفع": "Payment date",
  "حالة الدفع": "Payment status",
  "المدفوع (ج.م)": "Paid (EGP)",
  "المتبقي": "Remaining",
  "طريقة الدفع": "Payment method",
  "القيد بلا طرف بيتسجّل مدفوع بالكامل كاش": "An entry with no party is recorded as fully paid in cash",
  "القيد مدفوع — الفلوس دي": "The entry was paid — this money is",
  "القيد لسه مش مدفوع — المرتجع بيقلّل المستحق للطرف": "The entry isn't paid yet — the return reduces what we owe the party",
  "قيد بلا طرف — بيتسجّل استرداد نقدي": "Entry with no party — recorded as a cash refund",
  "الآجل والدفع الجزئي محتاجين طرف": "Credit and partial payment need a party",
  "حدّد المبلغ المدفوع": "Set the paid amount",
  "اختر: استرداد نقدي أو رصيد عند المورد": "Choose: cash refund or credit with supplier",
  "المستحقات": "Payables",
  "التكلفة المتوقعة": "Projected cost",
  "صباح الخير": "Good morning",
  "مساء الخير": "Good evening",
  "علينا": "We owe",
  "الإنجاز": "Progress",
  "سجّل مصروف": "Add expense",
  "عليك": "You owe",
  "لـ": "to",
  "طرف": "parties",
  "أكبرهم": "largest",
  "عدّت الميزانية بـ": "over budget by",
  "صرفت": "You spent",
  "في آخر 7 أيام": "in the last 7 days",
  "أكبر صرف في": "Biggest spend in",
  "من الإجمالي": "of total",
  "ملاحظات ذكية": "Smart insights",
  "آخر القيود": "Latest entries",
  "إخفاء التفاصيل والتحليلات": "Hide details & analytics",
  "التفاصيل والتحليلات": "Details & analytics",
  "ليل · واجهة": "Night · front",
  "ليل · ناصية": "Night · corner",
  "نهار": "Day",
  "صور العمارة": "Building photos",
  "تبديل تلقائي": "Rotate",
  "صورة من جهازك": "Photo from your device",
  "الرجوع لصور العمارة": "Back to building photos",
  "اختار صورة من صور العمارة، أو خليها تتبدّل لوحدها. ولو اخترت صورة من جهازك بتتحفظ على الجهاز ده بس": "Pick one of the building photos or let them rotate. A photo from your device is saved on this device only",
  "جاري تجهيز النسخة الاحتياطية…": "Preparing backup…",
  "جاري استعادة الصور…": "Restoring photos…",
  "تمت استعادة الصور": "Photos restored",
  "تعذّرت استعادة بعض الصور": "Some photos could not be restored",
  "تشمل القيود والأطراف والدفعات والإعدادات وصور الموقع. احفظها على Google Drive أو واتساب بشكل دوري، أو ابعتها لحد يفتحها على حسابه من «استعادة من ملف»": "Includes entries, parties, payments, settings and site photos. Save it to Google Drive or WhatsApp regularly, or send it to someone to open on their account with “Restore from file”",
  "ضمّن صور الموقع (الملف هيبقى أكبر)": "Include site photos (bigger file)",
  "وهيتضاف": "and",
  "صورة للموقع.": "site photos will be added.",
  "المدفوع فعلياً": "Actually paid",
  "مجموع الدفعات ناقص الاستردادات": "Payments minus refunds",
  "المستحقات علينا": "Payables (we owe)",
  "مقدمات عند الموردين": "Advances with suppliers",
  "اضغط لكشف الحساب": "Tap for statements",
  "الميكروفون متوقف لأن مفيش إنترنت (التعرّف على الصوت محتاج نت). الكتابة شغالة عادي والقيود بتتحفظ.": "The microphone is off because there's no internet (speech recognition needs it). Typing works normally and entries are saved.",
  "كل حالات الدفع": "All payment statuses",
  "تشمل القيود والأطراف والدفعات والإعدادات. احفظها على Google Drive أو واتساب بشكل دوري": "Includes entries, parties, payments and settings. Save it to Google Drive or WhatsApp regularly",
  "ترحيل": "Migration",
  "الحاج سيد": "Hajj Sayed",
  "الحاج سيد عليه 1800": "Hajj Sayed owed 1800",
  "معادلة المستحقات": "Payables equation",
  "المقدمات": "Advances",
  "فرق في المعادلة": "Equation mismatch",
  "استرداد": "Refund",
  "دفعة": "Payment",
  "كشف حساب": "Statement",
  "إجمالي التعامل": "Total dealings",
  "المدفوع": "Paid",
  "البيان": "Description",
  "عليه": "Charged",
  "له/مدفوع": "Paid/credited",
  "سداد دفعة": "Record payment",
  "تسجيل الدفعة": "Save payment",
  "المستحق له": "Owed to them",
  "لو مفيش مستحق، الدفعة بتتسجّل مقدم عنده": "If nothing is owed, the payment is recorded as an advance",
  "الكل": "All",
  "ملاحظة (اختياري)": "Note (optional)",
  "الدفعة دي مش مربوطة بقيد — بتتخصم من رصيد الطرف": "This payment isn't tied to an entry — it reduces the party's balance",
  "واتساب": "WhatsApp",
  "طباعة": "Print",
  "لا توجد حركات بعد": "No transactions yet",
  "حذف الدفعة": "Delete payment",
  "الرصيد الموجب = مستحق له، والسالب = مقدم عنده": "Positive balance = we owe them; negative = advance with them",
  "هل تريد حذف الدفعة دي؟ الرصيد هيتغير.": "Delete this payment? The balance will change.",
  "الموردين والمستحقات": "Suppliers & payables",
  "رصيد كل طرف = قيوده − اللي اتدفعله": "Each party's balance = their entries − what was paid",
  "لا توجد أطراف بعد": "No parties yet",
  "الأطراف بتتضاف من بطاقة التأكيد لما تذكر اسم المورد أو المقاول.": "Parties are added from the confirmation card when you mention a supplier or contractor.",
  "آخر حركة": "Last activity",
  "السجل الكامل": "Full ledger",
  "الإجمالي التراكمي": "Cumulative total",
  "إعدادات الصفحة": "Page settings",
  "التكلفة-المتوقعة": "projected-cost",
  "تم": "Done",
  "متصل": "Online",
  "بدون نت": "Offline",
  "تثبيت التطبيق": "Install app",
  "تحديث متاح للتطبيق": "An app update is available",
  "تحديث الآن": "Update now",
  "لتثبيت التطبيق على iPhone: اضغط زر المشاركة ⎋ في Safari ثم «إضافة إلى الشاشة الرئيسية»": "To install on iPhone: tap the Share button ⎋ in Safari, then “Add to Home Screen”",
  "عدّى أسبوع من آخر نسخة احتياطية — خد نسخة JSON واحفظها على Drive أو واتساب": "It's been a week since your last backup — save a JSON copy to Drive or WhatsApp",
  "حفظ نسخة": "Save backup",
  "بعدين": "Later",
  "تم تسجيل الدفعة": "Payment recorded",
  "تم حذف الدفعة": "Payment deleted",
  "الميكروفون محتاج إنترنت — اكتب القيد": "The microphone needs internet — type the entry",
  "حدّد الطرف": "Choose the party",
  "المدفوع أكبر من الإجمالي": "Paid is more than the total",
  "دفعة مقدمة": "Advance payment",
  "سداد": "Settlement",
  "payments يجب أن تكون قائمة": "payments must be a list",
  "غير صالحة": "invalid",
  "كل مصروف قديم يتسجل مدفوع بالكامل": "Every old expense is recorded as fully paid",
  "دفعة مقدمة بلا مصروف — بتتخصم من حساب الطرف": "Advance with no expense — deducted from the party's account",
  "سداد مستحقات لطرف": "Settling a party's payables",
  "مستحق لكم": "Owed to you",
  "تقدم الأعمال": "Work progress",
  "صور الموقع": "Site photos",
  "فتح": "Open",
  "ابدأ": "Start",
  "أضف مهام كل مرحلة وتابع نسبة الإنجاز من هنا.": "Add tasks for each phase and track completion here.",
  "مهمة خلصت": "tasks done",
  "آخر صور الموقع": "Latest site photos",
  "كل الصور": "All photos",
  "تصوير": "Take photo",
  "صورة من الموقع": "Site photo",
  "صوّر الشغل من الموقع وتابع التقدم بالصور.": "Photograph the work on site and track progress with photos.",
  "تعذّر حفظ الصورة — تأكد من الإنترنت أو مساحة الجهاز": "Couldn't save the photo — check your internet or device storage",
  "صوّر الشغل في الموقع، وكل صورة تتحفظ بتاريخها ومرحلتها": "Photograph the work on site; each photo is saved with its date and phase",
  "من المعرض": "From gallery",
  "جاري تجهيز الصور…": "Preparing photos…",
  "الترتيب": "Sort",
  "الأحدث الأول": "Newest first",
  "الأقدم الأول": "Oldest first",
  "الوصف…": "Description…",
  "صورة": "photos",
  "جاري التحميل…": "Loading…",
  "لا توجد صور بعد": "No photos yet",
  "اضغط «تصوير» وصوّر الشغل في الموقع، والصور هتتجمّع هنا بالتاريخ والمرحلة.": "Tap “Take photo” to capture the work on site; photos are grouped here by date and phase.",
  "حفظ الصور": "Save photos",
  "جاري الحفظ…": "Saving…",
  "الوصف (اختياري)": "Description (optional)",
  "مثال: عزل السطح بعد الطبقة التانية": "e.g. roof insulation after the second layer",
  "عرض الصورة": "Photo viewer",
  "تنزيل": "Download",
  "جاري تحميل الصورة الكاملة…": "Loading full photo…",
  "السابقة": "Previous",
  "التالية": "Next",
  "تعديل الصورة": "Edit photo",
  "حذف الصورة": "Delete photo",
  "الصورة هتتمسح من كل الأجهزة ومفيش تراجع.": "The photo will be deleted from all devices and can't be undone.",
  "لسه": "To do",
  "شغّال": "In progress",
  "خلص": "Done",
  "تم حفظ المهمة": "Task saved",
  "تمت إضافة المهمة": "Task added",
  "تمت إضافة المهام المقترحة": "Suggested tasks added",
  "الحالة": "Status",
  "اضغط للتغيير": "tap to change",
  "متأخر": "Late",
  "خلص في": "Done on",
  "لفوق": "Move up",
  "لتحت": "Move down",
  "مهام كل مرحلة وحالتها — اضغط الدائرة لتغيير الحالة": "Each phase's tasks and status — tap the circle to change status",
  "مهمة": "Task",
  "نسبة الإنجاز الكلية": "Overall completion",
  "حسب الحالة": "By status",
  "إخفاء اللي خلص": "Hide done",
  "لا توجد مهام بعد": "No tasks yet",
  "أضف مهام كل مرحلة وتابع اللي خلص واللي شغّال. ممكن تبدأ بالمهام المقترحة من كل مرحلة تحت.": "Add tasks for each phase and track what's done and in progress. You can start with each phase's suggested tasks below.",
  "إضافة مهمة": "Add task",
  "لا توجد مهام": "No tasks",
  "المصروف": "Spent",
  "مهام مقترحة": "Suggested tasks",
  "الصور": "Photos",
  "تعديل المهمة": "Edit task",
  "مهمة جديدة": "New task",
  "المهمة": "Task",
  "مثال: عزل السطح": "e.g. roof insulation",
  "الميعاد المطلوب (اختياري)": "Due date (optional)",
  "حذف المهمة": "Delete task",
  "هل تريد حذف المهمة دي؟": "Delete this task?",
  "تم حذف المهمة": "Task deleted",
  "رفع المخلفات من الموقع": "Remove debris from site",
  "تنظيف الأدوار والسطح": "Clean floors and roof",
  "تسوية الأرض حول المبنى": "Level the ground around the building",
  "عزل الحمامات والمطابخ": "Waterproof bathrooms and kitchens",
  "عزل السطح (مائي)": "Roof waterproofing",
  "العزل الحراري للسطح": "Roof thermal insulation",
  "اختبار غمر بالمياه": "Flood test",
  "بناء البلوك للأدوار": "Blockwork for floors",
  "أعمدة السور": "Boundary wall columns",
  "بناء السور": "Build boundary wall",
  "تركيب الأعتاب": "Install lintels",
  "طرطشة الواجهات": "Facade spatter coat",
  "بؤج وأوتار": "Plaster dots and screeds",
  "محارة الواجهات": "Facade plastering",
  "محارة السور": "Boundary wall plastering",
  "اختيار خامة الواجهة": "Choose facade material",
  "تشطيب الواجهة الأمامية": "Finish front facade",
  "تشطيب الواجهة الجانبية": "Finish side facade",
  "رسمة العمارة": "Building illustration",
  "الصورة كبيرة على مساحة التخزين — جرّب صورة تانية": "The image is too big for this device's storage — try another one",
  "تعذّرت قراءة الصورة": "Couldn't read the image",
  "خلفية التطبيق (صورة عمارتك)": "App background (photo of your building)",
  "الصورة بتتحفظ على الجهاز ده بس، وبتظهر في الرئيسية وخلف كل الصفحات": "The photo is saved on this device only and shows on the dashboard and behind every page",
  "صورة الخلفية الحالية": "Current background photo",
  "تغيير الصورة": "Change photo",
  "اختيار صورة": "Choose photo",
  "الرجوع للتصميم الافتراضي": "Back to default design",
  "الكمية أكبر من كل الأرصدة المتاحة (ينقص": "The quantity exceeds all available balances (short by",
  "الكمية أكبر من رصيد هذا القيد": "The quantity exceeds this entry's balance",
  "نسخة الملف": "File version",
  "أحدث من التطبيق": "is newer than the app",
  "القيد": "Entry",
  "غير صالح": "invalid",
  "بلا معرّف": "missing id",
  "معرّف مكرر": "duplicate id",
  "نوع غير معروف": "unknown type",
  "فئة غير معروفة": "unknown category",
  "مرحلة غير معروفة": "unknown phase",
  "الإجمالي يجب أن يكون عدداً صحيحاً بالقروش": "total must be an integer in piastres",
  "تاريخ غير صالح": "invalid date",
  "مرتبط بقيد غير موجود": "linked to a missing entry",
  "الطرف": "Party",
  "بيانات ناقصة": "incomplete data",
  "القيمة": "Value",
  "تتجاوز الرصيد المتبقي للقيد": "exceeds the entry's remaining balance",
  "كمية المرتجع": "Return quantity",
  "تتجاوز الكمية المتاحة": "exceeds the available quantity",
  "خصم فوري على": "Instant discount on",
  "جزء": "Part",
  "من": "of",
  "أضف أول قيد": "Add first entry",
  "إغلاق": "Close",
  "تأكيد": "Confirm",
  "إلغاء": "Cancel",
  "غير مؤكد": "Unconfirmed",
  "بدون": "None",
  "؟": "?",
  "اقتراح": "Suggestion",
  "القيد سيظهر في بند \"غير مُخصَّص\"": "The entry will appear under \"Unassigned\"",
  "تراجع": "Undo",
  "تم رفض إذن الميكروفون. افتح إعدادات المتصفح واسمح للموقع باستخدام الميكروفون.": "Microphone permission was denied. Open browser settings and allow this site to use the microphone.",
  "خدمة التعرّف على الصوت غير مسموحة في هذا المتصفح. استخدم ميكروفون لوحة مفاتيح الموبايل.": "Speech recognition isn't allowed in this browser. Use your phone keyboard's microphone.",
  "لم نسمع أي صوت. قرّب الموبايل من فمك واضغط الميكروفون مرة أخرى.": "We didn't hear anything. Hold the phone closer and tap the microphone again.",
  "التعرّف على الصوت يحتاج اتصال إنترنت. اكتب القيد يدوياً أو استخدم ميكروفون لوحة المفاتيح.": "Speech recognition needs an internet connection. Type the entry or use the keyboard microphone.",
  "لا يوجد ميكروفون متاح على هذا الجهاز.": "No microphone is available on this device.",
  "اللغة العربية (مصر) غير مدعومة في هذا المتصفح.": "Egyptian Arabic isn't supported in this browser.",
  "حدث خطأ في التعرّف على الصوت. حاول مرة أخرى.": "Speech recognition failed. Please try again.",
  "تعذّر تشغيل الميكروفون. حاول مرة أخرى.": "Couldn't start the microphone. Please try again.",
  "بدون طرف": "No party",
  "طرف جديد…": "New party…",
  "اسم الطرف": "Party name",
  "إضافة": "Add",
  "اختيار تلقائي": "Auto-selected",
  "الرصيد": "Balance",
  "بدون مورد": "No supplier",
  "الكمية أكبر من مجموع الأرصدة المتاحة": "The quantity exceeds the total available balances",
  "الكمية تتجاوز رصيد أي فاتورة منفردة — يمكن تقسيم المرتجع": "The quantity exceeds any single invoice's balance — you can split the return",
  "سطر": "Line",
  "مصروف": "Expense",
  "تجاهل هذا السطر": "Discard this line",
  "صنف غير محدد": "Unspecified item",
  "ج.م": "EGP",
  "ملاحظة": "Note",
  "المبلغ المذكور يعني": "The amount means",
  "الإجمالي": "Total",
  "سعر الوحدة ← إجمالي": "Unit price → total",
  "القيد المرتبط (يرث الفئة والمرحلة": "Linked entry (inherits category and phase",
  "مرتجع": "Return",
  "خصم": "Discount",
  "الكمية المرتجعة": "Returned quantity",
  "القيمة (ج.م)": "Value (EGP)",
  "فواتير مرشحة — المعلَّمة اختيار تلقائي ويمكن تغييرها بلمسة": "Candidate invoices — the marked one is auto-selected; tap to change",
  "تقسيم المرتجع على أكثر من فاتورة": "Split the return across several invoices",
  "من فاتورة": "from invoice",
  "ينقص": "Short by",
  "لا يوجد رصيد كافٍ": "not enough balance",
  "التقسيم مُفعَّل": "Split enabled",
  "تقسيم المرتجع": "Split the return",
  "اختيار القيد يدوياً": "Choose the entry manually",
  "اختر قيد مصروف": "Choose an expense entry",
  "اختيار قيد آخر من كل القيود": "Pick another entry from all entries",
  "الفئة": "Category",
  "المرحلة": "Phase",
  "موروث من القيد": "Inherited from the entry",
  "تاريخ الصرف": "Payment date",
  "طرف جديد": "New party",
  "إنشاء": "Create",
  "تجاهل": "Ignore",
  "جديد": "New",
  "طرف جديد — يحتاج تأكيد": "New party — needs confirmation",
  "تغيير": "Change",
  "خصم فوري على الفاتورة (اختياري)": "Instant discount on the invoice (optional)",
  "الصافي بعد الخصم": "Net after discount",
  "يُسجَّل كقيد خصم مرتبط بهذا القيد": "Saved as a discount entry linked to this entry",
  "الصنف": "Item",
  "الكمية": "Quantity",
  "الوحدة": "Unit",
  "عامل": "Worker",
  "سعر الوحدة": "Unit price",
  "ملاحظات": "Notes",
  "قبل الاعتماد": "Before approving",
  "اعتماد": "Approve",
  "إخفاء": "Hide",
  "تعديل": "Edit",
  "حفظ القيد": "Save entry",
  "اكتب الصنف": "Enter the item",
  "حدّد التاريخ": "Set the date",
  "المبلغ يجب أن يكون أكبر من صفر": "The amount must be greater than zero",
  "اختر القيد المرتبط": "Choose the linked entry",
  "لا يمكن أن يقل الإجمالي عن مجموع المرتجعات والخصومات": "The total can't be less than the returns and discounts on it",
  "لا يمكن أن تقل الكمية عن المرتجع منها": "The quantity can't be less than what was returned",
  "نوع القيد": "Entry type",
  "القيد المرتبط": "Linked entry",
  "الرصيد المتاح": "Available balance",
  "المرتجع والخصم يرثان فئة ومرحلة القيد": "Returns and discounts inherit the entry's category and phase",
  "الصنف / البيان": "Item / description",
  "مثال: طوب أحمر": "e.g. red brick",
  "سعر الوحدة (ج.م)": "Unit price (EGP)",
  "الإجمالي (ج.م)": "Total (EGP)",
  "قيمة الخصم (ج.م)": "Discount amount (EGP)",
  "الطرف (مورد / مقاول / عامل)": "Party (supplier / contractor / worker)",
  "خصم فوري (اختياري)": "Instant discount (optional)",
  "تجريبي": "Demo",
  "مرتبط بـ": "Linked to",
  "عليه مرتجعات/خصومات": "Has returns/discounts",
  "الصافي": "Net",
  "مرتجع/خصم": "Return/discount",
  "حذف": "Delete",
  "الرئيسية": "Home",
  "إدخال": "Entry",
  "السجل": "Ledger",
  "المراحل": "Phases",
  "المواد": "Materials",
  "العمالة": "Labor",
  "النثريات": "Misc",
  "التصدير والنسخ الاحتياطي": "Export & backup",
  "الإعدادات": "Settings",
  "المزيد": "More",
  "م": "M",
  "ألف": "K",
  "غير مُخصَّص": "Unassigned",
  "لوحة التحكم": "Dashboard",
  "بيانات المشروع": "Project details",
  "صافي تكلفة الاستكمال": "Net completion cost",
  "إجمالي المصروفات ناقص المرتجعات والخصومات": "Total expenses minus returns and discounts",
  "إجمالي مصروفات الاستكمال": "Total completion expenses",
  "المرتجعات والخصومات": "Returns & discounts",
  "القيمة التأسيسية": "Baseline value",
  "الأرض + الهيكل الخرساني": "Land + concrete structure",
  "القيمة التراكمية للعمارة": "Cumulative building value",
  "التأسيسية + صافي الاستكمال": "Baseline + net completion",
  "تكلفة الاستكمال لكل م²": "Completion cost per m²",
  "الصافي ÷ مسطح الأدوار": "Net ÷ floor area",
  "م²": "m²",
  "المعادلة متطابقة": "Equation balances",
  "لا توجد قيود بعد": "No entries yet",
  "ابدأ بتسجيل أول مصروف بالصوت أو بالكتابة، وستظهر الأرقام والرسوم هنا فوراً.": "Record your first expense by voice or text, and the numbers and charts will appear here right away.",
  "الصافي حسب الفئة": "Net by category",
  "الصافي حسب المرحلة": "Net by phase",
  "P5 تشطيب الواجهة: جنبين فقط": "P5 facade finishing: two sides only",
  "الصرف التراكمي عبر الزمن": "Cumulative spending over time",
  "الصافي التراكمي": "Cumulative net",
  "آخر 5 قيود": "Last 5 entries",
  "إدخال قيد": "Add entry",
  "اكتب أو تكلّم بالعامية — كل سطر قيد مستقل": "Type or speak in Egyptian Arabic — one entry per line",
  "إدخال ذكي": "Smart entry",
  "إدخال يدوي": "Manual entry",
  "النص": "Text",
  "بنسمعك…": "Listening…",
  "متصفحك لا يدعم التعرّف على الصوت داخل الصفحة. اضغط زر الميكروفون في لوحة مفاتيح الموبايل واتكلّم داخل خانة النص": "Your browser doesn't support in-page speech recognition. Tap the microphone on your phone keyboard and speak into the text box",
  "تحليل": "Analyze",
  "إيقاف التسجيل": "Stop recording",
  "تسجيل بالصوت": "Record by voice",
  "إيقاف": "Stop",
  "تكلّم": "Speak",
  "مسح النص": "Clear text",
  "اعتماد الجاهز": "Approve ready",
  "السجل العام": "General ledger",
  "قيد": "entries",
  "ابحث: طوب، الحاج سيد، 2100…": "Search: brick, Hajj Sayed, 2100…",
  "بحث": "Search",
  "فلاتر": "Filters",
  "كل الفئات": "All categories",
  "كل المراحل": "All phases",
  "النوع": "Type",
  "كل الأنواع": "All types",
  "كل الأطراف": "All parties",
  "من تاريخ": "From date",
  "إلى تاريخ": "To date",
  "مسح الفلاتر": "Clear filters",
  "نتيجة": "results",
  "السجل فارغ": "The ledger is empty",
  "كل قيد تعتمده يظهر هنا مع إمكانية التعديل والحذف والمرتجع.": "Every entry you approve appears here, where you can edit, delete or return it.",
  "لا توجد نتائج": "No results",
  "جرّب كلمة بحث أخرى أو امسح الفلاتر.": "Try another search term or clear the filters.",
  "مسح البحث والفلاتر": "Clear search and filters",
  "التاريخ": "Date",
  "صافي": "Net",
  "مرتجع أو خصم": "Return or discount",
  "المراحل والميزانية": "Phases & budget",
  "الميزانية تقديرية وقابلة للتعديل": "Budgets are estimates and can be edited",
  "إجمالي الميزانية": "Total budget",
  "إجمالي الصافي": "Total net",
  "واجهتين) — لا تشمل باقي الجوانب": "two facades) — other sides not included",
  "لا توجد ميزانية": "No budget",
  "من الميزانية": "of budget",
  "اقتربت من الحد": "Close to the limit",
  "تجاوز بـ": "Over by",
  "الميزانية (ج.م)": "Budget (EGP)",
  "حفظ": "Save",
  "الميزانية": "Budget",
  "تعديل الميزانية": "Edit budget",
  "لا توجد مصروفات على المراحل": "No expenses on phases",
  "سجّل أول قيد وحدّد مرحلته لتتابع الميزانية.": "Record your first entry and set its phase to track the budget.",
  "لا توجد مواد مسجّلة": "No materials recorded",
  "سجّل مشتريات الطوب والأسمنت والرمل وستُجمَّع هنا حسب الصنف.": "Record purchases of bricks, cement and sand and they'll be grouped here by item.",
  "مجمّعة حسب الصنف مع متوسط السعر المرجّح": "Grouped by item with weighted average price",
  "اشترينا": "Bought",
  "متوسط سعر الوحدة": "Average unit price",
  "الخصم والمرتجع": "Discounts & returns",
  "متوسط سعر الوحدة (مرجّح)": "Average unit price (weighted)",
  "رجّعنا": "Returned",
  "المجموع": "Total",
  "لا توجد مصنعيات أو يوميات": "No labor or daily wages",
  "سجّل دفعات المقاولين ويوميات العمال وستُجمَّع هنا.": "Record contractor payments and daily wages and they'll be grouped here.",
  "حسب المرحلة": "By phase",
  "حسب المقاول / العامل": "By contractor / worker",
  "، ": ", ",
  "قائمة يومية مجمّعة بالتاريخ": "Daily list grouped by date",
  "هذا الأسبوع": "This week",
  "من السبت": "from Saturday",
  "هذا الشهر": "This month",
  "الإجمالي الكلي": "Grand total",
  "لا توجد نثريات": "No misc expenses",
  "الشاي والإكراميات والمواصلات والعدّة تظهر هنا يوماً بيوم.": "Tea, tips, transport and tools show up here day by day.",
  "الأثر على الصافي (ج.م)": "Effect on net (EGP)",
  "النص الأصلي": "Original text",
  "نعم": "Yes",
  "الملخص": "Summary",
  "إجمالي المصروفات": "Total expenses",
  "صافي الاستكمال": "Net completion",
  "القيمة التراكمية": "Cumulative value",
  "الملف ليس JSON صالحاً": "The file isn't valid JSON",
  "تعذّرت قراءة الملف": "Couldn't read the file",
  "ملف Excel (CSV": "Excel file (CSV",
  "كل القيود بترميز UTF-8 مع BOM حتى يظهر العربي سليماً عند فتحه في Excel مباشرة": "All entries as UTF-8 with BOM so Arabic shows correctly when opened directly in Excel",
  "حسابات-العمارة": "building-ledger",
  "تم تصدير ملف CSV": "CSV file exported",
  "تصدير CSV": "Export CSV",
  "نسخة احتياطية كاملة (JSON": "Full backup (JSON",
  "تشمل القيود والأطراف والإعدادات. احفظها على Google Drive أو واتساب بشكل دوري": "Includes entries, parties and settings. Save it to Google Drive or WhatsApp regularly",
  "نسخة-احتياطية-العمارة": "building-backup",
  "تم حفظ النسخة الاحتياطية": "Backup saved",
  "حفظ نسخة احتياطية": "Save backup",
  "استعادة من ملف": "Restore from file",
  "لم تتم الاستعادة — الملف غير صالح": "Restore failed — the file is invalid",
  "تقرير PDF": "PDF report",
  "اطبع التقرير أو اختر \"حفظ كـ PDF\" من نافذة الطباعة: ترويسة المشروع، الملخص المالي، وجدول لكل مرحلة": "Print the report or choose \"Save as PDF\" in the print dialog: project header, financial summary, and a table per phase",
  "طباعة التقرير": "Print report",
  "استعادة النسخة الاحتياطية": "Restore backup",
  "استبدال البيانات": "Replace data",
  "سيتم استبدال كل البيانات الحالية": "All current data",
  "قيد) بالنسخة المختارة": "entries) will be replaced by the selected backup",
  "طرف). يُنصح بحفظ نسخة من البيانات الحالية أولاً": "parties). Saving a backup of the current data first is recommended",
  "اختبار المحلل": "Parser tests",
  "نجحت": "passed",
  "فشلت": "failed",
  "مع قيود": "with entries",
  "فاتورتَي طوب": "two brick invoices",
  "طوب + أسمنت": "bricks + cement",
  "قيمة الأرض والهيكل الخرساني فقط — منفصلة محاسبياً عن مصروفات الاستكمال": "Land and concrete structure value only — kept separate from completion expenses",
  "العرض": "Display",
  "نوع الأرقام": "Numerals",
  "وضع الإضاءة العالية (للشمس)": "High-contrast mode (for sunlight)",
  "عادي": "Normal",
  "إضاءة عالية": "High contrast",
  "فحص سلامة الحسابات": "Accounts integrity check",
  "التأسيسية + الصافي = التراكمية": "Baseline + net = cumulative",
  "مجموع المراحل = الصافي": "Sum of phases = net",
  "مجموع الفئات = الصافي": "Sum of categories = net",
  "كل المبالغ أعداد صحيحة بالقروش": "All amounts are integer piastres",
  "الأطراف": "Parties",
  "لا توجد أطراف بعد — تُضاف من بطاقة التأكيد أو الإدخال اليدوي": "No parties yet — they're added from the confirmation card or manual entry",
  "نوع الطرف": "Party type",
  "الموبايل": "Mobile",
  "رقم الموبايل": "Mobile number",
  "مرتبط بقيود": "Linked to entries",
  "البيانات": "Data",
  "التخزين": "Storage",
  "على هذا الجهاز (localStorage)": "On this device (localStorage)",
  "في الذاكرة فقط — صدّر نسخة احتياطية": "In memory only — export a backup",
  "مسح البيانات التجريبية": "Clear demo data",
  "مسح الكل": "Clear all",
  "أرض": "Plot",
  "م² · الدور": "m² · Floor",
  "تعديل القيمة التأسيسية": "Edit baseline value",
  "تأكيد التعديل": "Confirm change",
  "سيتم تغيير القيمة التأسيسية من": "The baseline value will change from",
  "إلى": "to",
  "هذا يغيّر القيمة التراكمية للعمارة ولا يمسّ مصروفات الاستكمال": "This changes the building's cumulative value and doesn't touch completion expenses",
  "مسح التجريبي": "Clear demo",
  "سيتم حذف القيود والأطراف التجريبية فقط. قيودك أنت لن تتأثر.": "Only demo entries and parties will be deleted. Your own entries won't be affected.",
  "مسح كل البيانات؟": "Clear all data?",
  "متابعة": "Continue",
  "سيتم حذف كل القيود والأطراف وإعادة الإعدادات للوضع الافتراضي. لا يمكن التراجع بعد ذلك إلا من نسخة احتياطية.": "All entries and parties will be deleted and settings reset. This can only be undone from a backup.",
  "تأكيد نهائي": "Final confirmation",
  "مسح الكل نهائياً": "Clear everything permanently",
  "اكتب \"مسح الكل\" للتأكيد": "Type \"مسح الكل\" to confirm",
  "اكتب اسم المشروع": "Enter the project name",
  "مساحة الدور يجب أن تكون أكبر من صفر": "Floor area must be greater than zero",
  "عدد الأدوار يجب أن يكون أكبر من صفر": "Number of floors must be greater than zero",
  "أضف مرحلة واحدة على الأقل": "Add at least one phase",
  "اكتب اسم كل مرحلة": "Name every phase",
  "تم حفظ بيانات المشروع": "Project details saved",
  "مراحل": "phases",
  "كل حساب له بيانات مشروعه. المساحة وعدد الأدوار يدخلان في حساب تكلفة المتر، والمراحل وكلماتها يستخدمها المحلّل الذكي لتحديد مرحلة كل قيد": "Each account has its own project. Floor area and floor count feed the cost per m², and the phases and their keywords help the smart parser pick each entry's phase",
  "اسم المشروع": "Project name",
  "العنوان": "Address",
  "وصف المبنى": "Building description",
  "مثال: أرضي + 3 أدوار": "e.g. ground + 3 floors",
  "تفاصيل أخرى (اختياري)": "Other details (optional)",
  "مساحة الدور (م²)": "Floor area (m²)",
  "عدد الأدوار": "Number of floors",
  "مساحة الأرض (م²)": "Plot area (m²)",
  "إجمالي المسطح": "Total floor area",
  "عليها قيود": "has entries",
  "اسم المرحلة": "Phase name",
  "اسم مختصر": "Short name",
  "ملاحظة ظاهرة (اختياري)": "Visible note (optional)",
  "مثال: جنبين فقط": "e.g. two sides only",
  "كلمات تدل على المرحلة (مفصولة بفاصلة)": "Words that indicate this phase (comma-separated)",
  "القاموس الافتراضي مُفعَّل — عدّله لتخصيصه": "Built-in dictionary active — edit to customize",
  "مثال: سباكة، مواسير، خلاطات": "e.g. plumbing, pipes, mixers",
  "إضافة مرحلة": "Add phase",
  "حفظ بيانات المشروع": "Save project details",
  "إلغاء التعديل": "Discard changes",
  "تقرير حسابات": "Accounts report",
  "الدور": "Floor",
  "م² · أرض": "m² · Plot",
  "تاريخ الطباعة": "Printed on",
  "الملخص المالي": "Financial summary",
  "القيمة التأسيسية (الأرض + الهيكل)": "Baseline value (land + structure)",
  "من ميزانية": "of budget",
  "هذا الموقع غير مضاف في Firebase ← Authentication ← Settings ← Authorized domains.": "This site isn't added in Firebase → Authentication → Settings → Authorized domains.",
  "تم إغلاق نافذة الدخول قبل الإكمال.": "The sign-in window was closed before finishing.",
  "لا يوجد اتصال بالإنترنت. أول تسجيل دخول يحتاج إنترنت.": "No internet connection. The first sign-in needs internet.",
  "تسجيل الدخول بـ Google غير مفعّل في Firebase ← Authentication ← Sign-in method.": "Google sign-in isn't enabled in Firebase → Authentication → Sign-in method.",
  "Firestore رفض الوصول — راجع قواعد الأمان (Rules).": "Firestore denied access — check the security rules.",
  "حدث خطأ": "An error occurred",
  "حاول مرة أخرى": "Please try again",
  "على الجهاز فقط": "This device only",
  "خطأ مزامنة": "Sync error",
  "بانتظار النت": "Waiting for internet",
  "متزامن": "Synced",
  "حسابات استكمال العمارة": "Building Completion Accounts",
  "سجّل الدخول بنفس حساب Google على الموبايل والكمبيوتر، وكل قيد تسجّله يظهر على الجهازين. التطبيق يشتغل من غير نت ويزامن أول ما النت يرجع": "Sign in with the same Google account on your phone and computer, and every entry shows up on both. The app works offline and syncs as soon as you're back online",
  "الدخول بحساب Google": "Sign in with Google",
  "استخدام بدون حساب (على هذا الجهاز فقط": "Use without an account (this device only",
  "جاري تحميل بياناتك…": "Loading your data…",
  "التحميل بياخد وقت أطول من المعتاد. أول فتح على أي جهاز محتاج إنترنت؛ بعد كده يشتغل أوفلاين": "Loading is taking longer than usual. The first open on any device needs internet; after that it works offline",
  "متابعة بدون مزامنة": "Continue without sync",
  "المزامنة بين الأجهزة": "Sync across devices",
  "مسجّل باسم": "Signed in as",
  "افتح الموقع على أي جهاز وسجّل بنفس الحساب لتظهر نفس البيانات. القيود المسجّلة بدون نت تُرفع تلقائياً عند رجوع الاتصال": "Open the site on any device and sign in with the same account to see the same data. Entries recorded offline upload automatically when you reconnect",
  "تسجيل الخروج": "Sign out",
  "البيانات الآن على هذا الجهاز فقط. سجّل الدخول بحساب Google لربط الموبايل والكمبيوتر؛ أول دخول يرفع بيانات هذا الجهاز للحساب": "Data is on this device only. Sign in with Google to link your phone and computer; the first sign-in uploads this device's data to your account",
  "التخزين غير متاح في هذا المتصفح — البيانات في الذاكرة فقط وستضيع عند إغلاق الصفحة. صدّر نسخة احتياطية.": "Storage isn't available in this browser — data is in memory only and will be lost when you close the page. Export a backup.",
  "تعذّر الحفظ على الجهاز (المساحة ممتلئة أو التخزين معطّل) — البيانات في الذاكرة فقط. صدّر نسخة احتياطية.": "Couldn't save on this device (storage full or disabled) — data is in memory only. Export a backup.",
  "تم اعتماد القيود": "Entries approved",
  "تم اعتماد": "Approved",
  "خصم فوري": "Instant discount",
  "تم حفظ": "Saved",
  "تم حفظ التعديل": "Changes saved",
  "فُكّ ربطه بعد حذف القيد الأصلي": "Unlinked after the original entry was deleted",
  "تم الحذف وفك الربط": "Deleted and unlinked",
  "تم تعديل القيمة التأسيسية": "Baseline value updated",
  "تم حفظ الميزانية": "Budget saved",
  "تم مسح البيانات التجريبية": "Demo data cleared",
  "تم مسح كل البيانات": "All data cleared",
  "تمت استعادة النسخة الاحتياطية": "Backup restored",
  "تم حذف الطرف": "Party deleted",
  "حسابات العمارة": "Building Accounts",
  "القائمة الرئيسية": "Main menu",
  "الوضع العادي": "Normal mode",
  "وضع الإضاءة العالية": "High-contrast mode",
  "شمس": "Sun",
  "إخفاء التنبيه": "Dismiss alert",
  "تسجيل قيد بالصوت": "Record entry by voice",
  "التنقل": "Navigation",
  "تعديل القيد": "Edit entry",
  "حفظ التعديل": "Save changes",
  "مرتجع / خصم": "Return / discount",
  "حذف القيد": "Delete entry",
  "هل تريد حذف": "Delete",
  "بقيمة": "worth",
  "؟ يمكنك التراجع خلال 5 ثوانٍ": "? You can undo within 5 seconds",
  "تم حذف القيد": "Entry deleted",
  "القيد عليه مرتجعات أو خصومات": "This entry has returns or discounts",
  "لا يمكن حذف": "Can't delete",
  "مباشرة لأن عليه": "directly because it has",
  "قيد مرتجع/خصم. اختر": "return/discount entries. Choose",
  "تم حذف القيد ومرتجعاته": "Entry and its returns deleted",
  "حذف القيد مع مرتجعاته وخصوماته": "Delete the entry with its returns and discounts",
  "فك الربط ثم حذف القيد فقط": "Unlink, then delete only the entry",
  "مواد": "Materials",
  "عمالة": "Labor",
  "نثريات": "Misc",
  "مورد": "Supplier",
  "مقاول": "Contractor",
  "ألف طوبة": "thousand bricks",
  "طوبة": "brick",
  "شكارة": "bag",
  "طن": "ton",
  "كيلو": "kg",
  "م³": "m³",
  "نقلة": "load",
  "لفة": "roll",
  "متر": "m",
  "يومية": "day",
  "مقطوعية": "lump sum",
  "استكمال عمارة سكنية": "Residential building completion",
  "مدينة العاشر من رمضان — الحي 28": "10th of Ramadan City — District 28",
  "بدروم + 4 أدوار": "Basement + 4 floors",
  "الدور 15.5 × 8.75 م · الأرض 23 × 13.5 م · السور على 3 جهات": "Floor 15.5 × 8.75 m · plot 23 × 13.5 m · wall on 3 sides",
  "النظافة وتمهيد الموقع": "Cleaning & site preparation",
  "النظافة": "Cleaning",
  "العزل (مائي / حراري)": "Insulation (water / thermal)",
  "العزل": "Insulation",
  "البلوك للمبنى والسور + أعمدة السور": "Blockwork for building & wall + wall columns",
  "البلوك والسور": "Blockwork & wall",
  "المحارة الخارجية للمبنى والسور": "External plastering for building & wall",
  "المحارة": "Plastering",
  "تشطيب الواجهة": "Facade finishing",
  "الواجهة": "Facade",
  "جنبين فقط": "two sides only",
  "الكمية غير مذكورة": "Quantity not mentioned",
  "هل المبلغ إجمالي أم سعر الوحدة؟": "Is the amount a total or a unit price?",
  "تأكد: المبلغ إجمالي": "Check: the amount is a total",
  "أكثر من مبلغ — اختر الإجمالي": "More than one amount — choose the total",
  "المبلغ غير مذكور": "Amount not mentioned",
  "الصنف غير واضح": "Item unclear",
  "الفئة مستنتجة من الطرف": "Category inferred from the party",
  "المرحلة غير مؤكدة": "Phase uncertain",
  "المرحلة غير معروفة": "Phase unknown",
  "لا يوجد قيد مطابق — اختر القيد يدوياً قبل الاعتماد": "No matching entry — choose one manually before approving",
  "المبلغ أكبر من رصيد أي فاتورة": "The amount exceeds every invoice's balance",
  "المبلغ أكبر من رصيد هذا القيد": "The amount exceeds this entry's balance",
  "حدّد المبلغ": "Set the amount",
  "حدّد الكمية": "Set the quantity",
  "اختر الإجمالي": "Choose the total",
  "الكمية تتجاوز الرصيد — قسّم المرتجع أو عدّل الكمية": "The quantity exceeds the balance — split the return or change the quantity",
  "القيمة تتجاوز رصيد القيد المختار": "The value exceeds the chosen entry's balance",
  "الكمية أكبر من مجموع الأرصدة": "The quantity exceeds the total balances",
  "حدّد قيمة المرتجع/الخصم": "Set the return/discount value",
  "الملف ليس كائن JSON صالحاً": "The file isn't a valid JSON object",
  "schemaVersion مفقود": "schemaVersion missing",
  "entries يجب أن تكون قائمة": "entries must be a list",
  "parties يجب أن تكون قائمة": "parties must be a list",
  "settings غير صالحة": "settings are invalid",
  "البيانات المحفوظة تالفة — يعمل التطبيق مؤقتاً من الذاكرة دون الكتابة فوقها": "Saved data is corrupted — the app is running from memory for now without overwriting it",
  "تعذّرت قراءة البيانات المحفوظة — يعمل التطبيق مؤقتاً من الذاكرة": "Couldn't read saved data — the app is running from memory for now",
  "بدون طرف محدد": "No party set",
  "يجب ربط المرتجع/الخصم بقيد مصروف": "A return/discount must be linked to an expense entry",
  "القيد المرتبط ليس مصروفاً": "The linked entry isn't an expense",
  "وحدة المرتجع لا تتوافق مع وحدة القيد": "The return's unit doesn't match the entry's unit",
  "استثناء": "Exception",
};

const STORAGE_KEY = 'building-ledger-v1';
const LANG_KEY = 'building-ledger-lang';

/* إعدادات Firebase (من Project settings ← Your apps ← SDK setup and configuration).
 * هذه القيم ليست سرية؛ الحماية تتم بقواعد Firestore (كل مستخدم يقرأ ويكتب بياناته فقط):
 *   match /users/{uid}/{document=**} { allow read, write: if request.auth != null && request.auth.uid == uid; } */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDrhmpQtuo5JesmF5OK2QE9hJPV8LCTL8Q',
  authDomain: 'building-ledger-db681.firebaseapp.com',
  projectId: 'building-ledger-db681',
  storageBucket: 'building-ledger-db681.firebasestorage.app',
  messagingSenderId: '756591541157',
  appId: '1:756591541157:web:1cca3ce2effdefe755c64c',
};
const SCHEMA_VERSION = 2; // 2: الدفعات (payments)

/* بيانات المشروع الافتراضية — كل مستخدم يعدّلها من الإعدادات ← بيانات المشروع (تُحفظ في settings.project) */
const DEFAULT_PROJECT = {
  name: 'استكمال عمارة سكنية',
  location: 'مدينة العاشر من رمضان — الحي 28',
  building: 'بدروم + 4 أدوار',
  details: 'الدور 15.5 × 8.75 م · الأرض 23 × 13.5 م · السور على 3 جهات',
  floorArea: 136, // م² للدور الواحد
  floors: 5, // بدروم + 4 أدوار
  plotArea: 310.5, // م²
  phases: [
    { id: 'P1', name: 'النظافة وتمهيد الموقع', short: 'النظافة' },
    { id: 'P2', name: 'العزل (مائي / حراري)', short: 'العزل' },
    { id: 'P3', name: 'البلوك للمبنى والسور + أعمدة السور', short: 'البلوك والسور' },
    { id: 'P4', name: 'المحارة الخارجية للمبنى والسور', short: 'المحارة' },
    { id: 'P5', name: 'تشطيب الواجهة', short: 'الواجهة', restriction: 'جنبين فقط' },
  ],
};
// القيم النشطة — تُضبط من settings.project عبر applyProject() قبل كل رسم
let PROJECT = DEFAULT_PROJECT;
let PROJECT_RAW = DEFAULT_PROJECT;
let FLOOR_AREA_M2 = DEFAULT_PROJECT.floorArea;
let FLOORS_COUNT = DEFAULT_PROJECT.floors;
let TOTAL_FLOOR_AREA_M2 = FLOOR_AREA_M2 * FLOORS_COUNT; // 680 م²

// القيمة التأسيسية (الأرض + الهيكل الخرساني) — مخزّنة بالقروش
const DEFAULT_BASELINE = 7000000 * 100;

// ميزانيات تقديرية افتراضية لكل مرحلة (بالقروش) — قابلة للتعديل من صفحة المراحل
const DEFAULT_PHASE_BUDGETS = {
  P1: 25000 * 100,
  P2: 90000 * 100,
  P3: 400000 * 100,
  P4: 250000 * 100,
  P5: 300000 * 100,
};

// مراحل المشروع — المعرّفات (P1، P2…) ثابتة لكل مرحلة؛ الأسماء قابلة للتعديل
let PHASES = DEFAULT_PROJECT.phases;
let PHASE_IDS = PHASES.map((p) => p.id);
let PHASE_BY_ID = Object.fromEntries(PHASES.map((p) => [p.id, p]));
// مرحلة غير موجودة (مثلاً من نسخة احتياطية قديمة) لا تكسر العرض
const getPhase = (id) => PHASE_BY_ID[id] || { id, name: id, short: id };
const UNASSIGNED = 'unassigned';
let UNASSIGNED_LABEL = 'غير مُخصَّص';

const CATEGORIES = [
  { id: 'materials', get label() { return tr('مواد'); } },
  { id: 'labor', get label() { return tr('عمالة'); } },
  { id: 'misc', get label() { return tr('نثريات'); } },
];
const CATEGORY_LABEL = new Proxy({}, { get: (_, k) => CATEGORIES.find((c) => c.id === k)?.label });

const ENTRY_TYPES = [
  { id: 'expense', get label() { return tr('مصروف'); } },
  { id: 'return', get label() { return tr('مرتجع'); } },
  { id: 'discount', get label() { return tr('خصم'); } },
];
const TYPE_LABEL = new Proxy({}, { get: (_, k) => ENTRY_TYPES.find((t) => t.id === k)?.label });

const PARTY_KINDS = [
  { id: 'supplier', get label() { return tr('مورد'); } },
  { id: 'contractor', get label() { return tr('مقاول'); } },
  { id: 'worker', get label() { return tr('عامل'); } },
];
const PARTY_KIND_LABEL = new Proxy({}, { get: (_, k) => PARTY_KINDS.find((x) => x.id === k)?.label });

/* الوحدات:
 * id = الاسم المعروض. words = صيغ مطبَّعة (أ/إ/آ←ا، ة←ه، ى←ي).
 * dim + factor للتحويل بين وحدات نفس البُعد (طوبة ↔ ألف طوبة).
 * leading = يجوز أن تأتي الوحدة قبل الرقم أو بدونه ("نقلة رمل 1800" = 1 نقلة).
 * dual = صيغة المثنى تعني كمية 2. itemHint = اسم الصنف إن لم يُذكر غيره. */
const UNITS = [
  { id: 'ألف طوبة', words: [], dim: 'brick', factor: 1000, itemHint: 'طوب' },
  { id: 'طوبة', words: ['طوبه', 'طوب', 'طوبات'], dim: 'brick', factor: 1, itemHint: 'طوب' },
  { id: 'شكارة', words: ['شكاره', 'شيكاره', 'شكاير', 'شيكاير', 'شكائر', 'شكارات'], dual: ['شكارتين', 'شيكارتين'], dim: 'bag', factor: 1, leading: true },
  { id: 'طن', words: ['طن', 'اطنان', 'طنان'], dual: ['طنين'], dim: 'mass', factor: 1000, leading: true },
  { id: 'كيلو', words: ['كيلو', 'كيلوجرام', 'كجم', 'كيلوات', 'كغ'], dim: 'mass', factor: 1 },
  { id: 'م²', words: ['م²'], dim: 'area', factor: 1 },
  { id: 'م³', words: ['م³', 'مكعب'], dim: 'volume', factor: 1 },
  { id: 'نقلة', words: ['نقله', 'نقلات'], dual: ['نقلتين'], dim: 'load', factor: 1, leading: true },
  { id: 'لفة', words: ['لفه', 'لفات'], dual: ['لفتين'], dim: 'roll', factor: 1, leading: true },
  { id: 'متر', words: ['متر', 'امتار', 'م', 'مترات'], dual: ['مترين'], dim: 'length', factor: 1 },
  { id: 'يومية', words: ['يوميه', 'يوميات'], dim: 'day', factor: 1 },
  { id: 'مقطوعية', words: ['مقطوعيه'], dim: 'lump', factor: 1 },
];
const UNIT_BY_ID = Object.fromEntries(UNITS.map((u) => [u.id, u]));
const UNIT_IDS = UNITS.map((u) => u.id);

// كلمات تعني عدد أفراد (3 عمال) — تُحسب كمية بوحدة "يومية" أو "عامل"
const COUNTED_NOUNS = ['عمال', 'عامل', 'انفار', 'نفر', 'صنايعيه', 'صنايعي', 'افراد', 'فرد'];

// مؤشرات "سعر الوحدة": الألف، الشكارة، للواحد، للطن...
const PER_WORDS = ['الف', 'واحد', 'وحده', 'فرد', 'نفر', 'عامل', 'قطعه', 'يوم'];

const CURRENCY_WORDS = ['جنيه', 'جنيها', 'جنيهات', 'ج', 'جم', 'ج.م', 'ج.م.', 'ج.م،', 'جنية'];
const PRICE_WORDS = ['سعر', 'بسعر', 'ثمن', 'بثمن', 'السعر'];
const FILLER_WORDS = ['ب', 'في', 'على', 'علي', 'عن', 'و', 'فاتوره', 'الفاتوره', 'فاتورة', 'حساب', 'عدد', 'دفعنا', 'اشترينا', 'جبنا', 'دفعت', 'اشتريت'];
const PARTY_PREPS = ['من', 'ل', 'عند', 'مع', 'للمورد'];

// القاموس: الفئة
const CATEGORY_DICT = {
  explicitMisc: ['نثريات', 'نثريه', 'متفرقات'],
  labor: ['مصنعيه', 'مصنعيات', 'يوميه', 'يوميات', 'اجره', 'اجر', 'اجور', 'مقاول', 'المقاول', 'مقطوعيه', 'صنايعي', 'صنايعيه', 'عماله', 'اسطي'],
  laborPhrases: ['دفعه مصنعيه'],
  misc: ['اكراميه', 'اكراميات', 'نقل', 'مواصلات', 'عده', 'شاي', 'بوفيه', 'مشاريب', 'فطار', 'غدا', 'مياه شرب'],
};

// القاموس: المرحلة — weight 2 = كلمة حاسمة، 1 = كلمة عامة تُغلَب
const PHASE_DICT = {
  P1: { strong: ['نظافه', 'تنظيف', 'مخلفات', 'تمهيد', 'تسويه', 'كسح', 'رتش', 'ردش'], phrases: ['رفع مخلفات'], weak: [] },
  P2: { strong: ['عزل', 'بيتومين', 'ممبرين', 'انسومات', 'بولي', 'فوم', 'سيكا'], phrases: ['عزل مائي', 'عزل حراري'], weak: [] },
  P3: { strong: ['بلوك', 'طوب', 'طوبه', 'مباني', 'بنا', 'بناء'], phrases: ['اعمده السور', 'عمدان السور'], weak: ['سور'] },
  P4: { strong: ['محاره', 'لياسه', 'بؤج', 'بوج', 'طرطشه', 'بياض', 'ملو'], phrases: ['محاره خارجيه'], weak: [] },
  P5: { strong: ['حجر', 'كلادينج', 'جرانيت', 'رخام'], phrases: ['دهان خارجي', 'دهانات خارجيه', 'تشطيب الواجهه'], weak: ['واجهه', 'واجهات'] },
};
const BUILTIN_PHASE_DICT = JSON.parse(JSON.stringify(PHASE_DICT));

/* يضبط بيانات المشروع النشطة (المساحة، المراحل، كلمات القاموس).
 * مرحلة لها keywords مكتوبة من المستخدم تستخدمها بدل القاموس المدمج. */
function applyProject(project) {
  const p = { ...DEFAULT_PROJECT, ...(project || {}) };
  if (!Array.isArray(p.phases) || !p.phases.length) p.phases = DEFAULT_PROJECT.phases;
  PROJECT_RAW = p;
  // نسخة العرض: الأسماء الافتراضية تُترجم لو اللغة إنجليزي، وأسماء المستخدم تفضل كما هي
  PROJECT = { ...p, name: tr(p.name), location: tr(p.location), building: tr(p.building), details: tr(p.details) };
  FLOOR_AREA_M2 = Number(p.floorArea) > 0 ? Number(p.floorArea) : DEFAULT_PROJECT.floorArea;
  FLOORS_COUNT = Number(p.floors) > 0 ? Number(p.floors) : DEFAULT_PROJECT.floors;
  TOTAL_FLOOR_AREA_M2 = FLOOR_AREA_M2 * FLOORS_COUNT;
  PHASES = p.phases.map((ph) => ({ ...ph, name: tr(ph.name), short: tr(ph.short), restriction: ph.restriction ? tr(ph.restriction) : ph.restriction }));
  PHASE_IDS = PHASES.map((x) => x.id);
  PHASE_BY_ID = Object.fromEntries(PHASES.map((x) => [x.id, x]));
  Object.keys(PHASE_DICT).forEach((k) => { delete PHASE_DICT[k]; });
  PHASES.forEach((ph) => {
    if (typeof ph.keywords === 'string') {
      const words = ph.keywords.split(/[،,\n]+/).map((w) => foldArabic(w).trim()).filter(Boolean);
      PHASE_DICT[ph.id] = { strong: words.filter((w) => !w.includes(' ')), phrases: words.filter((w) => w.includes(' ')), weak: [] };
    } else {
      PHASE_DICT[ph.id] = BUILTIN_PHASE_DICT[ph.id] || { strong: [], phrases: [], weak: [] };
    }
  });
  MATERIAL_PHASE_HINTS_ACTIVE = MATERIAL_PHASE_HINTS.map((h) => ({ ...h, phases: h.phases.filter((x) => PHASE_IDS.includes(x)) }));
}
// القاموس الافتراضي كنص قابل للتعديل (يظهر في الإعدادات)
const builtinKeywordsText = (id) => {
  const d = BUILTIN_PHASE_DICT[id];
  return d ? [...d.phrases, ...d.strong, ...d.weak].join('، ') : '';
};

let MATERIAL_PHASE_HINTS_ACTIVE = null;
// مواد عامة تُستخدم في أكثر من مرحلة — تُقترح مراحلها دون اختيار صامت
const MATERIAL_PHASE_HINTS = [
  { words: ['اسمنت', 'اسمنتي', 'سمنت'], phases: ['P3', 'P4'] },
  { words: ['رمل', 'رمله'], phases: ['P3', 'P4'] },
  { words: ['جير'], phases: ['P4'] },
  { words: ['زلط', 'سن'], phases: ['P3'] },
  { words: ['خرسانه', 'حديد'], phases: ['P3'] },
  { words: ['سلك', 'شبك', 'شبكه'], phases: ['P4'] },
  { words: ['دهان', 'بويه'], phases: ['P5'] },
];

const RETURN_WORDS = ['مرتجع', 'مرتجعات', 'رجعنا', 'ارجعنا', 'رجعت', 'رجع', 'ارتجاع', 'ارجاع', 'مردود', 'استرجاع'];
const RETURN_PHRASES = ['هالك مسترد'];
const DISCOUNT_WORDS = ['خصم', 'خصومات', 'تخفيض', 'خصمنا'];

// ألقاب تسبق اسم الطرف
const PARTY_TITLES = {
  حاج: 'الحاج', الحاج: 'الحاج', الحج: 'الحاج', معلم: 'المعلم', المعلم: 'المعلم',
  اسطي: 'الأسطى', الاسطي: 'الأسطى', مقاول: 'مقاول', المقاول: 'المقاول',
  استاذ: 'الأستاذ', الاستاذ: 'الأستاذ', مهندس: 'المهندس', المهندس: 'المهندس',
  باشمهندس: 'الباشمهندس', الباشمهندس: 'الباشمهندس', شركه: 'شركة', الشركه: 'شركة',
  مؤسسه: 'مؤسسة', مصنع: 'مصنع', محل: 'محل', معرض: 'معرض',
};

// كلمات التاريخ النسبي
const DATE_WORDS = { امبارح: -1, امس: -1, النهارده: 0, النهاردة: 0, انهارده: 0 };

// الأرقام المكتوبة بالكلمات (مطبَّعة). kind: small = يُجمع، scale = مضاعِف، fixed = قيمة ثابتة بمقياسها، frac = كسر
const NUMBER_WORDS = (() => {
  const m = {};
  const add = (words, v, kind, scale) => words.forEach((w) => { m[w] = { v, kind, scale: scale ?? (v >= 100 ? 100 : 1) }; });
  add(['واحد', 'واحده'], 1, 'small');
  add(['اتنين', 'اثنين', 'اتنان', 'اثنان'], 2, 'small');
  add(['تلاته', 'ثلاثه', 'تلات', 'ثلاث'], 3, 'small');
  add(['اربعه', 'اربع'], 4, 'small');
  add(['خمسه', 'خمس'], 5, 'small');
  add(['سته', 'ست'], 6, 'small');
  add(['سبعه', 'سبع'], 7, 'small');
  add(['تمانيه', 'ثمانيه', 'تمان', 'ثمان', 'تمن'], 8, 'small');
  add(['تسعه', 'تسع'], 9, 'small');
  add(['عشره', 'عشر'], 10, 'small');
  add(['حداشر', 'احداشر', 'احدعشر'], 11, 'small');
  add(['اتناشر', 'اثناشر', 'اثنعشر'], 12, 'small');
  add(['تلتاشر', 'ثلاثطاشر', 'تلطاشر'], 13, 'small');
  add(['اربعتاشر', 'اربعطاشر'], 14, 'small');
  add(['خمستاشر', 'خمسطاشر'], 15, 'small');
  add(['ستاشر', 'سطاشر'], 16, 'small');
  add(['سبعتاشر', 'سبعطاشر'], 17, 'small');
  add(['تمنتاشر', 'طمنطاشر', 'تمنطاشر'], 18, 'small');
  add(['تسعتاشر', 'تسعطاشر'], 19, 'small');
  add(['عشرين', 'عشرون'], 20, 'small');
  add(['تلاتين', 'ثلاثين'], 30, 'small');
  add(['اربعين'], 40, 'small');
  add(['خمسين'], 50, 'small');
  add(['ستين'], 60, 'small');
  add(['سبعين'], 70, 'small');
  add(['تمانين', 'ثمانين'], 80, 'small');
  add(['تسعين'], 90, 'small');
  add(['ميه', 'مائه', 'مايه', 'مئه', 'ميت'], 100, 'small');
  add(['ميتين', 'مئتين', 'مائتين', 'متين'], 200, 'small');
  add(['تلتميه', 'ثلاثمائه', 'تلاتميه', 'ثلاثميه'], 300, 'small');
  add(['ربعميه', 'اربعمائه', 'اربعميه'], 400, 'small');
  add(['خمسميه', 'خمسمائه'], 500, 'small');
  add(['ستميه', 'ستمائه'], 600, 'small');
  add(['سبعميه', 'سبعمائه'], 700, 'small');
  add(['تمنميه', 'ثمانمائه', 'تمانميه'], 800, 'small');
  add(['تسعميه', 'تسعمائه'], 900, 'small');
  add(['الف', 'الاف', 'الوف', 'تلاف'], 1000, 'scale', 1000);
  add(['الفين', 'الفان'], 2000, 'fixed', 1000);
  add(['مليون', 'ملايين'], 1000000, 'scale', 1000000);
  add(['مليونين'], 2000000, 'fixed', 1000000);
  add(['نص', 'نصف'], 0.5, 'frac');
  add(['ربع'], 0.25, 'frac');
  return m;
})();

// =============================================================================
// 2. أدوات المال والتنسيق
// =============================================================================

// كل المبالغ أعداد صحيحة بالقروش. 1 ج.م = 100 قرش.
const toKurush = (egp) => {
  const n = Number(egp);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
const fromKurush = (k) => (Number(k) || 0) / 100;
const sumKurush = (arr, fn = (x) => x) => arr.reduce((s, x) => s + Math.round(fn(x) || 0), 0);

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toArabicNumerals = (s) => String(s)
  .replace(/[0-9]/g, (d) => AR_DIGITS[+d])
  .replace(/,/g, '٬')
  .replace(/\./g, '٫');

const roundTo = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

function formatNumber(n, numerals = 'latin', maxDecimals = 2) {
  if (n === null || n === undefined || n === '' || !Number.isFinite(Number(n))) return '—';
  const s = new Intl.NumberFormat('en-US', { maximumFractionDigits: maxDecimals }).format(Number(n));
  return numerals === 'arabic' ? toArabicNumerals(s) : s;
}

// يعرض القروش بالجنيه: 6300000 ← "63,000 ج.م"
function formatMoney(kurush, numerals = 'latin', { currency = true, signed = false } = {}) {
  if (kurush === null || kurush === undefined || !Number.isFinite(Number(kurush))) return '—';
  const k = Math.round(Number(kurush));
  const abs = Math.abs(k);
  const decimals = abs % 100 === 0 ? 0 : 2;
  const s = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(abs / 100);
  let out = numerals === 'arabic' ? toArabicNumerals(s) : s;
  if (k < 0) out = `−${out}`;
  else if (signed && k > 0) out = `+${out}`;
  return currency ? `${out} ${tr('ج.م')}` : out;
}

// القيم المحسوبة (مثل تكلفة م²) قد لا تكون أعداداً صحيحة — تُقرَّب للعرض فقط
const formatMoneyApprox = (kurushFloat, numerals) => formatMoney(Math.round(kurushFloat), numerals);

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const shiftDateISO = (iso, days) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const AR_WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function formatDate(iso, numerals = 'latin', { weekday = false } = {}) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  let s = isEN() ? `${d} ${EN_MONTHS[m - 1]} ${y}` : `${d} ${AR_MONTHS[m - 1]} ${y}`;
  if (weekday) s = isEN() ? `${EN_WEEKDAYS[dt.getDay()]}, ${s}` : `${AR_WEEKDAYS[dt.getDay()]} ${s}`;
  return numerals === 'arabic' ? toArabicNumerals(s) : s;
}
const formatDateShort = (iso, numerals) => {
  if (!iso) return '—';
  const [, m, d] = iso.split('-').map(Number);
  const s = `${d}/${m}`;
  return numerals === 'arabic' ? toArabicNumerals(s) : s;
};

let __idCounter = 0;
const uid = (prefix = 'e') => {
  __idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${__idCounter.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
};

// صيغة الحساب المكتوبة: "30 × 2,100 = 63,000"
function formatCalc(quantity, unitPriceK, totalK, numerals) {
  if (totalK === null || totalK === undefined) return '';
  if (quantity && unitPriceK !== null && unitPriceK !== undefined && Number(quantity) !== 1) {
    return `${formatNumber(quantity, numerals, 3)} × ${formatMoney(unitPriceK, numerals, { currency: false })} = ${formatMoney(totalK, numerals, { currency: false })}`;
  }
  return formatMoney(totalK, numerals, { currency: false });
}

// =============================================================================
// 3. المحلّل (Rule-Based + Regex — بدون أي API خارجي)
// =============================================================================

// توحيد للمطابقة فقط (لا يُعرض للمستخدم)
function foldArabic(s) {
  return String(s || '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'ؤ')
    .toLowerCase();
}

// الخطوة 1: التطبيع — يحافظ على شكل الحروف للعرض، ويوحّد الأرقام والفواصل
function normalizeText(text) {
  let s = String(text || '');
  s = s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  s = s.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  s = s.replace(/[ً-ْٰ]/g, ''); // التشكيل
  s = s.replace(/ـ/g, ''); // التطويل: "بـ" ← "ب"
  // فواصل الآلاف: 30,000 و 30٬000 و 1,250,000
  for (let i = 0; i < 3; i += 1) s = s.replace(/(\d)[,٬](\d{3})(?!\d)/g, '$1$2');
  s = s.replace(/(\d)٫(\d)/g, '$1.$2');
  // م² و م³
  s = s.replace(/متر\s+مربع|م\s*[2²](?!\d)/g, ' م² ');
  s = s.replace(/متر\s+مكعب|م\s*[3³](?!\d)/g, ' م³ ');
  // فصل "ب" الملتصقة بالأرقام، وفصل الأرقام الملتصقة بالحروف
  s = s.replace(/(^|[\s(])ب(?=\d)/g, '$1ب ');
  s = s.replace(/(\d)([ء-ي])/g, '$1 $2');
  s = s.replace(/([ء-ي])(\d)/g, '$1 $2');
  s = s.replace(/[×x*]/g, ' × ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

function tokenize(normText) {
  return normText
    .split(/[\s،؛;:()!?«»"=\-–—+]+/)
    .filter(Boolean)
    .map((raw) => ({ raw, key: foldArabic(raw).replace(/[.،,]+$/, ''), kind: /^\d+(\.\d+)?$/.test(raw) ? 'num' : 'word', value: /^\d+(\.\d+)?$/.test(raw) ? parseFloat(raw) : undefined }));
}

// مشتقات الكلمة للمطابقة في القاموس (و/ال/لل/بال)
function keyVariants(key) {
  const v = new Set([key]);
  if (key.length > 2 && key.startsWith('و')) v.add(key.slice(1));
  const stripped = key.replace(/^(وال|بال|فال|كال|لل|ال)/, '');
  if (stripped.length >= 2) v.add(stripped);
  if (key.startsWith('و')) {
    const s2 = key.slice(1).replace(/^(بال|لل|ال)/, '');
    if (s2.length >= 2) v.add(s2);
  }
  return [...v];
}
const inList = (key, list) => keyVariants(key).some((k) => list.includes(k));
const stem = (key) => keyVariants(key).sort((a, b) => a.length - b.length)[0].replace(/(ات|ه)$/, (m, g, off, str) => (str.length > 3 ? '' : m));

const UNIT_WORD_MAP = (() => {
  const m = {};
  UNITS.forEach((u) => {
    u.words.forEach((w) => { m[w] = { unit: u.id, qty: null }; });
    (u.dual || []).forEach((w) => { m[w] = { unit: u.id, qty: 2 }; });
  });
  return m;
})();
const unitOfKey = (key) => UNIT_WORD_MAP[key] || null;
const isCurrency = (key) => CURRENCY_WORDS.includes(key) || CURRENCY_WORDS.includes(key.replace(/^و/, ''));
function perMarkerUnit(key) {
  // "الالف" / "للشكاره" / "للواحد" → علامة سعر وحدة. تُعيد الوحدة إن وُجدت أو ''.
  const m = key.match(/^(لل|ال|ل)(.+)$/);
  if (!m) return null;
  const rest = m[2];
  if (rest === 'الف') return 'ألف طوبة*';
  if (PER_WORDS.includes(rest)) return '';
  const u = UNIT_WORD_MAP[rest] || UNIT_WORD_MAP[`ا${rest}`];
  if (u) return u.unit;
  if (rest === 'متر' || rest === 'م²' || rest === 'م³') return rest === 'متر' ? 'متر' : rest;
  return null;
}

// الخطوة 2: دمج الأرقام المكتوبة بالكلمات في رمز رقمي واحد
function numberWordOf(key, allowWaw) {
  if (NUMBER_WORDS[key]) return { w: NUMBER_WORDS[key], viaWaw: false };
  if (allowWaw && key.length > 2 && key.startsWith('و') && NUMBER_WORDS[key.slice(1)]) return { w: NUMBER_WORDS[key.slice(1)], viaWaw: true };
  return null;
}

function mergeNumberWords(tokens) {
  // "الف" قبل "طوب/طوبة" = وحدة "ألف طوبة" وليست رقماً
  tokens.forEach((t, i) => {
    const next = tokens[i + 1];
    if (t.kind === 'word' && ['الف', 'الاف'].includes(t.key) && next && /^(ال)?طوب/.test(next.key)) t.kind = 'kbrick';
    // "سعر الف 2100" (من غير ال) = "سعر الألف 2100": علامة سعر وحدة مش رقم
    const prev = tokens[i - 1];
    if (t.kind === 'word' && t.key === 'الف' && prev && prev.kind === 'word' && [...PRICE_WORDS, 'كل'].includes(prev.key)) t.key = 'الالف';
  });
  // "بالفين" / "بمية" → ب + رقم
  const expanded = [];
  tokens.forEach((t) => {
    if (t.kind === 'word' && t.key.length > 2 && t.key.startsWith('ب') && NUMBER_WORDS[t.key.slice(1)]) {
      expanded.push({ raw: 'ب', key: 'ب', kind: 'word' });
      expanded.push({ raw: t.raw.slice(1), key: t.key.slice(1), kind: 'word' });
    } else expanded.push(t);
  });

  const out = [];
  let i = 0;
  while (i < expanded.length) {
    const t = expanded[i];
    const startsNum = t.kind === 'num' || (t.kind === 'word' && numberWordOf(t.key, false));
    if (!startsNum) { out.push(t); i += 1; continue; }

    let total = 0; let cur = 0; let lastScale = 1; let j = i; let any = false;
    let lastKind = null; let fromWords = false;
    const raws = [];
    while (j < expanded.length) {
      const tk = expanded[j];
      if (tk.kind === 'kbrick') break;
      if (tk.kind === 'num') {
        if (any) break; // رقمان متتاليان = رقمان منفصلان
        cur = tk.value; any = true; lastKind = 'digit'; lastScale = 1; raws.push(tk.raw); j += 1;
        continue;
      }
      if (tk.key === 'و' && any && expanded[j + 1] && numberWordOf(expanded[j + 1].key, false)) { raws.push(tk.raw); j += 1; continue; }
      const nw = numberWordOf(tk.key, any);
      if (!nw) break;
      const { w, viaWaw } = nw;
      const prevRawIsWaw = raws.length && raws[raws.length - 1] === 'و';
      const joined = viaWaw || prevRawIsWaw;
      if (lastKind === 'digit' && !['scale', 'frac'].includes(w.kind)) break;
      if (w.kind === 'small') {
        if (any && !joined) {
          // "تلتمية خمسين" مسموح، "خمسين عشرين" لا
          const okAfterHundreds = lastKind === 'small' && lastScale === 100 && w.v < 100;
          const okAfterScale = lastKind === 'scale' || lastKind === 'fixed';
          if (!okAfterHundreds && !okAfterScale) break;
        }
        cur += w.v; lastScale = w.scale;
      } else if (w.kind === 'scale') {
        if (lastKind === 'scale' || lastKind === 'fixed') break;
        if (w.v >= 1000000) { total = (total + (cur || 1)) * w.v; cur = 0; } else { total += (cur || 1) * w.v; cur = 0; }
        lastScale = w.v;
      } else if (w.kind === 'fixed') {
        if (any && !joined) break;
        total += w.v; lastScale = w.scale;
      } else if (w.kind === 'frac') {
        if (any && !joined && lastKind !== 'scale' && lastKind !== 'fixed') break;
        cur += w.v * lastScale;
      }
      lastKind = w.kind; any = true; fromWords = true; raws.push(tk.raw); j += 1;
    }
    if (j === i) { out.push(t); i += 1; continue; }
    out.push({ raw: raws.join(' '), key: raws.join(' '), kind: 'num', value: roundTo(total + cur, 4), fromWords });
    i = j;
  }
  return out;
}

// مطابقة تقريبية للأصناف
function itemTokens(item) {
  return foldArabic(item)
    .split(/\s+/)
    .filter(Boolean)
    .map((k) => stem(k))
    .filter((k) => k.length >= 2 && !['من', 'في', 'و', 'ب', 'فاتوره', 'حساب', 'احمر', 'ابيض', 'اسود', 'عادي'].includes(k));
}
function levenshtein(a, b) {
  if (a === b) return 0;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}
const tokenClose = (a, b) => a === b
  || (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a)))
  || (a.length >= 4 && b.length >= 4 && levenshtein(a, b) <= 1);
// درجة التشابه 0..1 بين صنف مُدخل وصنف مسجّل
function itemSimilarity(query, target) {
  const q = itemTokens(query);
  const t = itemTokens(target);
  if (!q.length || !t.length) return 0;
  const hits = q.filter((a) => t.some((b) => tokenClose(a, b))).length;
  return hits / q.length;
}
const itemKey = (item) => itemTokens(item).join(' ') || foldArabic(item).trim();

// تحويل الكمية بين وحدات نفس البُعد (2000 طوبة = 2 ألف طوبة)
function convertQty(qty, fromUnit, toUnit) {
  if (qty === null || qty === undefined) return null;
  if (!fromUnit || !toUnit || fromUnit === toUnit) return qty;
  const a = UNIT_BY_ID[fromUnit]; const b = UNIT_BY_ID[toUnit];
  if (!a || !b || a.dim !== b.dim) return null;
  return roundTo((qty * a.factor) / b.factor, 6);
}

// تقريب اسم الطرف
function partyNameTokens(name) {
  return foldArabic(name).split(/\s+/).filter(Boolean).map((k) => k.replace(/^(لل|ال)/, '')).filter((k) => !Object.keys(PARTY_TITLES).map((x) => x.replace(/^ال/, '')).includes(k));
}
function matchParty(nameOrTokens, parties) {
  const q = Array.isArray(nameOrTokens) ? nameOrTokens : partyNameTokens(nameOrTokens);
  if (!q.length) return null;
  let best = null;
  parties.forEach((p) => {
    const t = partyNameTokens(p.name);
    if (!t.length) return;
    const hits = q.filter((a) => t.some((b) => a === b || (a.length >= 4 && b.length >= 4 && levenshtein(a, b) <= 1))).length;
    const score = hits / Math.max(q.length, 1);
    if (hits && (!best || score > best.score)) best = { party: p, score };
  });
  return best && best.score >= 0.5 ? best.party : null;
}

// يكتشف الفئة والمرحلة من الكلمات
function detectCategory(keys, foldedText) {
  if (keys.some((k) => inList(k, CATEGORY_DICT.explicitMisc))) return 'misc';
  if (CATEGORY_DICT.laborPhrases.some((p) => foldedText.includes(p))) return 'labor';
  if (keys.some((k) => inList(k, CATEGORY_DICT.labor))) return 'labor';
  if (keys.some((k) => inList(k, CATEGORY_DICT.misc)) || CATEGORY_DICT.misc.some((p) => p.includes(' ') && foldedText.includes(p))) return 'misc';
  return 'materials';
}
function detectPhase(keys, foldedText) {
  const scores = {};
  PHASE_IDS.forEach((pid) => {
    const d = PHASE_DICT[pid];
    let s = 0;
    d.phrases.forEach((p) => { if (` ${foldedText} `.includes(` ${p} `) || foldedText.includes(p)) s += 3; });
    keys.forEach((k) => {
      if (inList(k, d.strong)) s += 2;
      else if (inList(k, d.weak)) s += 1;
    });
    if (s) scores[pid] = s;
  });
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (ranked.length && (ranked.length === 1 || ranked[0][1] > ranked[1][1])) return { phase: ranked[0][0], suggestions: [] };
  if (ranked.length > 1) {
    const top = ranked[0][1];
    return { phase: null, suggestions: ranked.filter(([, s]) => s === top).map(([p]) => p) };
  }
  const hints = new Set();
  keys.forEach((k) => (MATERIAL_PHASE_HINTS_ACTIVE || MATERIAL_PHASE_HINTS).forEach((h) => { if (inList(k, h.words)) h.phases.forEach((p) => hints.add(p)); }));
  return { phase: null, suggestions: PHASE_IDS.filter((p) => hints.has(p)) };
}

/* المحلّل الرئيسي: يحوّل سطراً واحداً إلى مسودة قيد مع درجات الثقة.
 * ctx = { entries, parties, today }
 * المخرجات: draft = { type, item, quantity, unit, unitPrice, total (قروش), category, phase,
 *   partyId, partyName, partyIsNew, notes, date, rawText,
 *   flags: { field: 'سبب' },  suggestions: { phase: [], total: [] ... },
 *   amountAlt: { unitPrice, total } — تفسير بديل للمبلغ إن كان ملتبساً,
 *   link: نتيجة ربط المرتجع/الخصم } */
function parseLine(rawText, ctx = {}) {
  const entries = ctx.entries || [];
  const parties = ctx.parties || [];
  const today = ctx.today || todayISO();
  const norm = normalizeText(rawText);
  const folded = foldArabic(norm);
  let tokens = mergeNumberWords(tokenize(norm));
  tokens.forEach((t, i) => { t.i = i; t.used = false; });
  const pay = parsePaymentTokens(tokens); // 3.1 — قبل الطرف والأرقام
  const flags = {};
  const suggestions = {};
  const notes = [];

  // --- النوع: مرتجع / خصم ---
  let type = 'expense';
  tokens.forEach((t) => {
    if (t.kind !== 'word') return;
    if (inList(t.key, RETURN_WORDS)) { type = 'return'; t.used = true; }
    else if (inList(t.key, DISCOUNT_WORDS)) { type = type === 'return' ? 'return' : 'discount'; t.used = true; }
  });
  RETURN_PHRASES.forEach((p) => {
    if (folded.includes(p)) {
      type = 'return';
      tokens.forEach((t, i) => { if (t.key === 'هالك' && tokens[i + 1]?.key === 'مسترد') { t.used = true; tokens[i + 1].used = true; } });
    }
  });

  // --- التاريخ النسبي ---
  let date = today;
  tokens.forEach((t, i) => {
    if (t.kind !== 'word') return;
    if (t.key === 'اول' && ['امبارح', 'امس'].includes(tokens[i + 1]?.key)) { date = shiftDateISO(today, -2); t.used = true; tokens[i + 1].used = true; tokens[i + 1].dateDone = true; return; }
    if (t.key in DATE_WORDS && !t.dateDone) { date = shiftDateISO(today, DATE_WORDS[t.key]); t.used = true; }
  });

  // --- الطرف ---
  let partyName = null; let partyId = null; let partyIsNew = false;
  for (let i = 0; i < tokens.length && !partyName; i += 1) {
    const t = tokens[i];
    if (t.kind !== 'word' || t.used) continue;
    const bare = t.key.replace(/^(لل|ل|من|و)(?=.{3,})/, '');
    const titleKey = PARTY_TITLES[t.key] ? t.key : (PARTY_TITLES[bare] ? bare : (PARTY_TITLES[`ال${bare}`] ? `ال${bare}` : null));
    if (!titleKey) continue;
    const nameToks = [];
    for (let j = i + 1; j < tokens.length && nameToks.length < 2; j += 1) {
      const n = tokens[j];
      if (n.kind !== 'word' || n.used) break;
      const k = n.key;
      const isKeyword = isCurrency(k) || unitOfKey(k) || perMarkerUnit(k) !== null || PRICE_WORDS.includes(k) || FILLER_WORDS.includes(k)
        || PARTY_PREPS.includes(k) || inList(k, CATEGORY_DICT.labor) || inList(k, CATEGORY_DICT.misc) || inList(k, CATEGORY_DICT.explicitMisc)
        || PHASE_IDS.some((p) => inList(k, PHASE_DICT[p].strong) || inList(k, PHASE_DICT[p].weak))
        || MATERIAL_PHASE_HINTS.some((h) => inList(k, h.words)) || PARTY_TITLES[k] || k in DATE_WORDS;
      if (isKeyword) break;
      nameToks.push(n);
    }
    if (!nameToks.length) continue;
    const titleDisplay = PARTY_TITLES[titleKey];
    partyName = [titleDisplay, ...nameToks.map((n) => n.raw)].join(' ');
    t.used = true; nameToks.forEach((n) => { n.used = true; n.party = true; });
    t.party = true;
    const prev = tokens[i - 1];
    if (prev && prev.kind === 'word' && PARTY_PREPS.includes(prev.key)) prev.used = true;
  }
  if (!partyName) {
    // "من سيد" / "لرضا": مطابقة مع طرف مسجّل
    for (let i = 0; i < tokens.length - 1 && !partyName; i += 1) {
      const t = tokens[i];
      if (t.kind !== 'word' || !PARTY_PREPS.includes(t.key)) continue;
      const n = tokens[i + 1];
      if (!n || n.kind !== 'word' || n.used) continue;
      const p = matchParty([n.key.replace(/^(لل|ال)/, '')], parties);
      if (p) { partyName = p.name; partyId = p.id; t.used = true; n.used = true; }
    }
  }
  if (partyName && !partyId) {
    const p = matchParty(partyName, parties);
    if (p) { partyId = p.id; partyName = p.name; } else { partyIsNew = true; flags.party = 'طرف جديد — يحتاج تأكيد'; }
  }

  // --- الأرقام والوحدات ---
  const nums = [];
  let leadUnit = null; // وحدة قبل الرقم: "نقلة رمل" / "لفة سلك"
  tokens.forEach((t, i) => {
    if (t.kind === 'num' && !t.payAmount) {
      const next = tokens[i + 1]; const prev = tokens[i - 1]; const prev2 = tokens[i - 2];
      const n = { tok: t, value: t.value, i, role: 'money', unit: null, byPrefix: false };
      if (next && next.kind === 'kbrick') {
        n.role = 'qty'; n.unit = 'ألف طوبة'; next.used = true;
      } else if (next && next.kind === 'word' && unitOfKey(next.key) && !next.used) {
        n.role = 'qty'; n.unit = unitOfKey(next.key).unit; n.unitTok = next;
        if (!UNIT_BY_ID[n.unit].itemHint) next.used = true; else next.unitHint = true;
      } else if (next && next.kind === 'word' && inList(next.key, COUNTED_NOUNS)) {
        n.role = 'qty'; n.unit = '__count'; next.counted = true;
      } else if (next && next.kind === 'word' && perMarkerUnit(next.key) !== null) {
        n.role = 'price'; n.perUnit = perMarkerUnit(next.key); next.used = true;
      } else if (prev && prev.kind === 'word' && perMarkerUnit(prev.key) !== null) {
        n.role = 'price'; n.perUnit = perMarkerUnit(prev.key); prev.used = true;
      } else if (prev && prev.kind === 'word' && ['ب', ...PRICE_WORDS].includes(prev.key) && prev2 && prev2.kind === 'word' && perMarkerUnit(prev2.key) !== null) {
        n.role = 'price'; n.perUnit = perMarkerUnit(prev2.key); prev2.used = true;
      }
      if (n.role === 'money' && next && next.kind === 'word' && isCurrency(next.key)) next.used = true;
      if (prev && prev.kind === 'word' && ['ب', ...PRICE_WORDS].includes(prev.key)) { n.byPrefix = true; prev.used = true; }
      t.used = true;
      nums.push(n);
    } else if (t.kind === 'kbrick' && !t.used) {
      // "ألف طوبة" بلا رقم قبلها = 1 ألف طوبة
      const prev = tokens[i - 1];
      if (!prev || prev.kind !== 'num') { t.used = true; nums.push({ tok: t, value: t.key === 'الف' ? 1 : null, i, role: 'qty', unit: 'ألف طوبة', implicit: true }); }
    } else if (t.kind === 'word' && !t.used) {
      const u = unitOfKey(t.key);
      const prev = tokens[i - 1];
      if (u && (!prev || prev.kind !== 'num')) {
        const def = UNIT_BY_ID[u.unit];
        if (u.qty === 2) { nums.push({ tok: t, value: 2, i, role: 'qty', unit: u.unit, implicit: true }); t.used = !def.itemHint; }
        else if (def.leading && !leadUnit) { leadUnit = { unit: u.unit, i }; t.used = true; }
      }
    }
  });
  // "سعر الألف 2100" — كلمة "سعر" تُستهلك
  tokens.forEach((t) => { if (t.kind === 'word' && PRICE_WORDS.includes(t.key)) t.used = true; });
  tokens.forEach((t) => { if (t.kind === 'word' && isCurrency(t.key)) t.used = true; });

  const hasDaily = tokens.some((t) => t.kind === 'word' && inList(t.key, ['يوميه', 'يوميات']));
  nums.forEach((n) => { if (n.unit === '__count') n.unit = hasDaily ? 'يومية' : 'عامل'; });

  let quantity = null; let unit = ''; let unitPrice = null; let total = null; let amountAlt = null;
  const qtyNums = nums.filter((n) => n.role === 'qty');
  const priceNums = nums.filter((n) => n.role === 'price');
  const moneyNums = nums.filter((n) => n.role === 'money');

  if (leadUnit && (!qtyNums.length || leadUnit.i < qtyNums[0].i)) {
    quantity = 1; unit = leadUnit.unit;
    qtyNums.forEach((n) => { if (n.unit !== unit) notes.push(`${formatNumber(n.value)} ${n.unitTok ? n.unitTok.raw : n.unit}`); });
  } else if (qtyNums.length) {
    quantity = qtyNums[0].value; unit = qtyNums[0].unit;
    qtyNums.slice(1).forEach((n) => notes.push(`${formatNumber(n.value)} ${n.unitTok ? n.unitTok.raw : n.unit}`));
  }
  if (!unit && priceNums.length && priceNums[0].perUnit && !priceNums[0].perUnit.endsWith('*')) unit = priceNums[0].perUnit;
  if (!unit && priceNums.length && priceNums[0].perUnit === 'ألف طوبة*') unit = 'ألف طوبة';

  // "30,000 طوبة سعر الألف 2100" ← الكمية بالطوبة والسعر بالألف: نحوّل الكمية لآلاف (30 ألف طوبة)
  if (priceNums.length && priceNums[0].perUnit === 'ألف طوبة*' && unit === 'طوبة' && quantity !== null) {
    quantity = roundTo(quantity / 1000, 3); unit = 'ألف طوبة';
  }
  if (priceNums.length) {
    unitPrice = toKurush(priceNums[0].value);
    if (quantity !== null) {
      total = Math.round(quantity * unitPrice);
      const stray = moneyNums.filter((m) => toKurush(m.value) !== total);
      stray.forEach((m) => notes.push(formatNumber(m.value)));
    } else if (moneyNums.length === 1) {
      total = toKurush(moneyNums[0].value);
      quantity = roundTo(total / unitPrice, 3);
    } else {
      flags.quantity = 'الكمية غير مذكورة';
    }
  } else if (moneyNums.length === 1) {
    const m = moneyNums[0];
    total = toKurush(m.value);
    if (quantity === null) quantity = 1;
    unitPrice = Math.round(total / quantity);
    if (quantity !== 1) {
      // ملتبس: "10 شكاير ب 2600" — إجمالي أم سعر وحدة؟ الافتراض: إجمالي، مع بديل ظاهر
      flags.amount = m.byPrefix ? 'هل المبلغ إجمالي أم سعر الوحدة؟' : 'تأكد: المبلغ إجمالي';
      amountAlt = { unitPrice: toKurush(m.value), total: Math.round(quantity * toKurush(m.value)) };
    }
  } else if (moneyNums.length >= 2) {
    const [a, b] = moneyNums;
    if (quantity !== null && toKurush(b.value) === Math.round(quantity * toKurush(a.value))) {
      unitPrice = toKurush(a.value); total = toKurush(b.value);
    } else {
      flags.total = 'أكثر من مبلغ — اختر الإجمالي';
      suggestions.total = moneyNums.map((m) => toKurush(m.value));
      if (quantity === null) quantity = 1;
    }
  } else if (type === 'expense') {
    flags.total = 'المبلغ غير مذكور';
  }

  // --- الصنف ---
  const itemToks = tokens.filter((t) => t.kind === 'word' && !t.used && !t.party
    && !inList(t.key, CATEGORY_DICT.explicitMisc) && !FILLER_WORDS.includes(t.key) && !PARTY_PREPS.includes(t.key)
    && !(t.unitHint && false));
  let item = itemToks.map((t) => t.raw).join(' ').replace(/^و\s+|\s+و$/g, '').trim();
  if (!item) {
    const hintTok = tokens.find((t) => t.unitHint);
    if (hintTok) item = hintTok.raw;
    else if (unit && UNIT_BY_ID[unit]?.itemHint) item = UNIT_BY_ID[unit].itemHint;
  }
  if (!item && type === 'expense') flags.item = 'الصنف غير واضح';

  // --- الفئة والمرحلة ---
  const keys = tokens.filter((t) => t.kind === 'word').map((t) => t.key);
  let category = detectCategory(keys, folded);
  if (category === 'materials') {
    // دفعة لمقاول/معلم/أسطى بلا ذكر مادة ← عمالة، مع تعليمها كغير مؤكدة
    const knownParty = partyId ? parties.find((p) => p.id === partyId) : null;
    const laborTitle = partyName && /^(المعلم|الأسطى|مقاول|المقاول)/.test(partyName);
    const laborParty = knownParty && knownParty.kind !== 'supplier';
    const hasMaterialHint = keys.some((k) => MATERIAL_PHASE_HINTS.some((h) => inList(k, h.words))) || qtyNums.some((n) => n.unit && !['يومية', 'عامل', 'مقطوعية'].includes(n.unit));
    if ((laborTitle || laborParty) && !hasMaterialHint) { category = 'labor'; flags.category = 'الفئة مستنتجة من الطرف'; suggestions.category = ['labor', 'materials']; }
  }
  const ph = detectPhase(keys, folded);
  let phase = ph.phase;
  if (!phase) {
    if (ph.suggestions.length) { suggestions.phase = ph.suggestions; if (category !== 'misc') flags.phase = 'المرحلة غير مؤكدة'; }
    else if (category !== 'misc') { flags.phase = 'المرحلة غير معروفة'; suggestions.phase = []; }
  }

  if (unit && !UNIT_IDS.includes(unit) && unit !== 'عامل') unit = '';

  const draft = {
    rawText: String(rawText || '').trim(), type, item, quantity, unit, unitPrice, total,
    category, phase, partyId, partyName, partyIsNew, notes: notes.join('، '), date,
    flags, suggestions, amountAlt, link: null,
  };

  // --- الدفع (3.1) ---
  if (type === 'expense' && (pay.mode === 'advance' || pay.mode === 'settle')) {
    // دفعة فقط بلا مصروف
    const amount = moneyNums.length ? toKurush(moneyNums[0].value) : (nums.length ? toKurush(nums[0].value) : null);
    Object.assign(draft, { type: 'payment', payKind: pay.mode, total: amount, item: '', quantity: null, unit: '', unitPrice: null, phase: null, method: 'cash', amountAlt: null, notes: '' });
    draft.flags = {};
    if (flags.party) draft.flags.party = flags.party;
    if (!amount) draft.flags.total = 'المبلغ غير مذكور';
    if (!partyName) draft.flags.party = 'حدّد الطرف';
    draft.suggestions = {};
    return draft;
  }
  if (type === 'expense') {
    draft.method = 'cash';
    if (pay.mode === 'credit') { draft.payStatus = 'credit'; draft.paid = 0; }
    else if (pay.mode === 'partial') { draft.payStatus = 'partial'; draft.paid = toKurush(pay.paidValue); }
    else { draft.payStatus = 'paid'; draft.paid = total; }
    if (draft.payStatus !== 'paid' && !partyName) flags.payment = 'الآجل والدفع الجزئي محتاجين طرف';
  }
  if (type !== 'expense') { draft.refundMode = null; resolveReduction(draft, entries); }
  return draft;
}

// =============================================================================
// 3.1 محلّل الدفع — آجل / دفع جزئي / دفعة مقدمة / سداد
// =============================================================================
/* يعلّم كلمات الدفع كمستخدمة، ويشيل رقم "المدفوع" من حسابات الإجمالي.
 * mode: null = مصروف عادي مدفوع بالكامل، 'credit' = آجل، 'partial' = دفع جزئي (paidValue)،
 *       'advance' = دفعة مقدمة (دفعة بلا مصروف)، 'settle' = سداد لطرف موجود.
 * "دفعة مصنعية…" تفضل مصروف عمالة مدفوع — "دفعة" وحدها لا تعني دفعة مقدمة. */
const CREDIT_WORDS = ['اجل', 'بالاجل', 'شكك', 'بالشكك'];
const NOT_PAID_WORDS = ['مدفعتش', 'مادفعتش', 'مدفعناش', 'مادفعناش', 'مدفوعش', 'مدفعش'];
const PAID_VERBS = ['دفعت', 'دفعنا', 'دافع', 'دافعين', 'مدفوع', 'دفعتله', 'دفعناله', 'ادفعت'];
const PAID_FROM = ['منهم', 'منها', 'منه', 'منهما'];
const TOOK_WORDS = ['واخد', 'واخدين'];
const ADVANCE_WORDS = ['عربون', 'مقدم', 'كمقدم', 'مقدما'];
const SETTLE_WORDS = ['سددت', 'سددنا', 'سداد', 'سدد', 'سددناله', 'سددتله'];
function parsePaymentTokens(tokens) {
  let mode = null; let paidValue = null;
  const nextNum = (i) => {
    for (let j = i + 1; j < Math.min(tokens.length, i + 4); j += 1) { if (tokens[j].kind === 'num') return tokens[j]; }
    return null;
  };
  tokens.forEach((t, i) => {
    if (t.kind !== 'word' || t.used) return;
    const k = t.key; const n1 = tokens[i + 1];
    if (CREDIT_WORDS.includes(k)) { mode = 'credit'; t.used = true; return; }
    if ((k === 'علي' || k === 'ع') && n1 && n1.kind === 'word' && ['الحساب', 'حساب', 'النوته', 'الدفتر'].includes(n1.key)) { mode = 'credit'; t.used = true; n1.used = true; return; }
    if (NOT_PAID_WORDS.includes(k)) { mode = 'credit'; t.used = true; if (tokens[i - 1] && ['لسه', 'لسا', 'لسة'].includes(tokens[i - 1].key)) tokens[i - 1].used = true; return; }
    if (k === 'مش' && n1 && n1.key === 'مدفوع') { mode = 'credit'; t.used = true; n1.used = true; return; }
    if ((PAID_VERBS.includes(k) && n1 && PAID_FROM.includes(n1.key)) || TOOK_WORDS.includes(k)) {
      const num = nextNum(i);
      if (num) {
        mode = 'partial'; paidValue = num.value; t.used = true; num.used = true; num.payAmount = true;
        if (n1 && PAID_FROM.includes(n1.key)) n1.used = true;
        const after = tokens[num.i + 1];
        if (after && after.kind === 'word' && isCurrency(after.key)) after.used = true;
      }
      return;
    }
    if (k === 'دفعه' && n1 && ['مقدمه', 'مقدم'].includes(n1.key)) { mode = 'advance'; t.used = true; n1.used = true; return; }
    if (ADVANCE_WORDS.includes(k)) { if (mode !== 'settle') mode = 'advance'; t.used = true; return; }
    if (SETTLE_WORDS.includes(k)) { mode = 'settle'; t.used = true; }
  });
  return { mode, paidValue };
}

// --- المرتجعات والخصومات: حساب الرصيد القابل للإرجاع لكل قيد ---
function reductionsFor(entries, entryId, excludeIds = []) {
  let qty = 0; let value = 0;
  entries.forEach((e) => {
    if (e.linkedEntryId !== entryId || excludeIds.includes(e.id)) return;
    if (e.type === 'return' || e.type === 'discount') value += e.total;
    if (e.type === 'return' && e.quantity) qty += e.quantity;
  });
  return { qty: roundTo(qty, 6), value };
}
function entryBalance(entries, entry, excludeIds = []) {
  const r = reductionsFor(entries, entry.id, excludeIds);
  return {
    qty: roundTo((entry.quantity || 0) - r.qty, 6),
    value: entry.total - r.value,
    returnedQty: r.qty,
    reducedValue: r.value,
  };
}
const sortNewestFirst = (a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0);

/* يربط مسودة مرتجع/خصم بقيد مصروف:
 *   - يبحث عن مصروفات لنفس الصنف (مطابقة تقريبية) ولها رصيد
 *   - يختار أحدث قيد يكفي رصيده
 *   - إن لم يكفِ أي قيد منفرد: overflow + اقتراح تقسيم من الأحدث للأقدم
 *   - إن لم يوجد قيد: blocked حتى يُختار يدوياً */
function resolveReduction(draft, entries) {
  const req = { quantity: draft.quantity, unit: draft.unit, amount: draft.total };
  const expenses = entries.filter((e) => e.type === 'expense').sort(sortNewestFirst);
  let pool = draft.item ? expenses.filter((e) => itemSimilarity(draft.item, e.item) >= 0.5) : [];
  if (draft.partyId) {
    const sameParty = pool.filter((e) => e.partyId === draft.partyId);
    if (sameParty.length) pool = sameParty;
  }
  const candidates = [];
  pool.forEach((e) => {
    const bal = entryBalance(entries, e);
    if (bal.value <= 0) return;
    let qtyInEntryUnit = null;
    if (draft.type === 'return' && req.quantity !== null && req.quantity !== undefined && !(draft.quantity === 1 && !draft.unit && draft.total)) {
      qtyInEntryUnit = convertQty(req.quantity, req.unit || e.unit, e.unit);
      if (qtyInEntryUnit === null) return; // وحدة غير متوافقة
      if (bal.qty <= 0) return;
    }
    candidates.push({ entryId: e.id, date: e.date, quantity: e.quantity, unit: e.unit, unitPrice: e.unitPrice, total: e.total, partyId: e.partyId, item: e.item, balanceQty: bal.qty, balanceValue: bal.value, qtyInEntryUnit });
  });

  const link = { request: req, candidates, selectedId: null, overflow: false, split: null, blocked: false, error: null };
  draft.link = link;
  if (!candidates.length) {
    link.blocked = true;
    link.error = 'لا يوجد قيد مطابق — اختر القيد يدوياً قبل الاعتماد';
    draft.flags.link = link.error;
    return draft;
  }

  const byQty = draft.type === 'return' && candidates[0].qtyInEntryUnit !== null;
  if (byQty) {
    const need = candidates[0].qtyInEntryUnit;
    const fit = candidates.find((c) => c.balanceQty + 1e-9 >= need);
    if (fit) {
      link.selectedId = fit.entryId;
    } else {
      link.overflow = true;
      link.selectedId = candidates[0].entryId;
      // تقسيم: من الأحدث للأقدم
      let remaining = need; const split = [];
      candidates.forEach((c) => {
        if (remaining <= 1e-9) return;
        const take = Math.min(c.balanceQty, remaining);
        if (take > 0) { split.push({ entryId: c.entryId, quantity: roundTo(take, 6), value: Math.min(Math.round(take * c.unitPrice), c.balanceValue) }); remaining = roundTo(remaining - take, 6); }
      });
      link.split = split;
      link.splitShort = remaining > 1e-9 ? remaining : 0;
      draft.flags.link = remaining > 1e-9
        ? `الكمية أكبر من كل الأرصدة المتاحة (ينقص ${formatNumber(remaining)} ${candidates[0].unit})`
        : 'الكمية تتجاوز رصيد أي فاتورة منفردة — يمكن تقسيم المرتجع';
    }
  } else {
    const amount = draft.total;
    const fit = amount ? candidates.find((c) => c.balanceValue >= amount) : candidates[0];
    if (fit) link.selectedId = fit.entryId;
    else { link.selectedId = candidates[0].entryId; link.overflow = true; draft.flags.link = 'المبلغ أكبر من رصيد أي فاتورة'; }
  }
  link.autoId = link.selectedId;
  applyLinkSelection(draft, link.selectedId, entries);
  return draft;
}

// يطبّق اختيار قيد مرتبط: يرث الفئة والمرحلة، ويحسب القيمة بسعر وحدة القيد
function applyLinkSelection(draft, entryId, entries) {
  const e = entries.find((x) => x.id === entryId);
  const link = draft.link || { candidates: [], request: { quantity: draft.quantity, unit: draft.unit, amount: draft.total } };
  draft.link = link;
  link.selectedId = entryId || null;
  if (!e) { link.blocked = true; return draft; }
  link.blocked = false;
  draft.category = e.category;
  draft.phase = e.phase;
  delete draft.flags.phase; delete draft.flags.item; delete draft.flags.total; delete draft.flags.amount;
  if (draft.suggestions) delete draft.suggestions.phase;
  draft.amountAlt = null;
  if (!draft.item) draft.item = e.item;
  if (!draft.partyId && e.partyId && !draft.partyIsNew) { draft.partyId = e.partyId; draft.partyName = null; }
  const bal = entryBalance(entries, e);
  const req = link.request || {};
  if (draft.type === 'return' && req.quantity !== null && req.quantity !== undefined && !(req.quantity === 1 && !req.unit && req.amount)) {
    const q = convertQty(req.quantity, req.unit || e.unit, e.unit);
    draft.quantity = q; draft.unit = e.unit; draft.unitPrice = e.unitPrice;
    draft.total = q === null ? null : Math.round(q * e.unitPrice);
    if (q !== null && q > bal.qty + 1e-9) {
      link.exceedsSelected = true;
      if (!link.overflow) draft.flags.link = `الكمية أكبر من رصيد هذا القيد (${formatNumber(bal.qty)} ${e.unit})`;
    } else {
      link.exceedsSelected = false;
      if (!link.overflow) delete draft.flags.link;
    }
  } else {
    draft.quantity = draft.type === 'return' ? (req.quantity ?? null) : null;
    draft.unit = draft.type === 'return' ? e.unit : '';
    draft.unitPrice = null;
    draft.total = req.amount ?? draft.total;
    link.exceedsSelected = draft.total > bal.value;
    if (!link.overflow) { if (link.exceedsSelected) draft.flags.link = 'المبلغ أكبر من رصيد هذا القيد'; else delete draft.flags.link; }
  }
  return draft;
}

// يحلّل نصاً متعدد الأسطر: كل سطر = مسودة مستقلة
function parseText(text, ctx) {
  return String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean).map((line) => parseLine(line, ctx));
}

// هل يمكن اعتماد المسودة؟ (ممنوع الاعتماد بحقول ناقصة)
function draftBlockers(draft) {
  const b = [];
  if (draft.type === 'payment') {
    if (!draft.total || draft.total <= 0) b.push('حدّد المبلغ');
    if (!draft.partyId && !(draft.partyName && draft.createParty)) b.push('حدّد الطرف');
    return b;
  }
  if (draft.type === 'expense') {
    const hasParty = draft.partyId || (draft.partyName && draft.createParty);
    if (draft.payStatus && draft.payStatus !== 'paid' && !hasParty) b.push('الآجل والدفع الجزئي محتاجين طرف');
    if (draft.payStatus === 'partial' && draft.total && (draft.paid || 0) > draft.total) b.push('المدفوع أكبر من الإجمالي');
    if (draft.total === null || draft.total === undefined || draft.total <= 0) b.push('حدّد المبلغ');
    if (!draft.item) b.push('اكتب الصنف');
    if (draft.flags.quantity) b.push('حدّد الكمية');
    if (draft.flags.total && draft.total === null) b.push('اختر الإجمالي');
  } else {
    if (!draft.link || !draft.link.selectedId) b.push('اختر القيد المرتبط');
    if (draft.link && draft.link.overflow && !draft.useSplit && draft.link.exceedsSelected) b.push('الكمية تتجاوز الرصيد — قسّم المرتجع أو عدّل الكمية');
    else if (draft.link && draft.link.exceedsSelected && !draft.useSplit) b.push('القيمة تتجاوز رصيد القيد المختار');
    if (draft.useSplit && draft.link && draft.link.splitShort) b.push('الكمية أكبر من مجموع الأرصدة');
    if (!draft.useSplit && (!draft.total || draft.total <= 0)) b.push('حدّد قيمة المرتجع/الخصم');
  }
  return b;
}

// =============================================================================
// 4. الاختبارات
// =============================================================================

const TEST_TODAY = '2026-12-15';
function buildTestFixture(kind) {
  const entries = []; const parties = [];
  if (!kind) return { entries, parties };
  const add = (text, date, createdAt) => {
    const d = parseLine(text, { entries, parties, today: date });
    entries.push({ id: `fx${entries.length + 1}`, createdAt, date, rawText: text, item: d.item, quantity: d.quantity, unit: d.unit, unitPrice: d.unitPrice, total: d.total, category: d.category, phase: d.phase || 'P3', type: 'expense', partyId: null });
  };
  if (kind.includes('bricks')) {
    add('20 ألف طوب بـ 2000 الألف', '2026-11-01', 1);
    add('30 ألف طوب بـ 2100 الألف', '2026-11-20', 2);
  }
  if (kind.startsWith('sayed')) {
    parties.push({ id: 'fxp_sayed', name: 'الحاج سيد', kind: 'supplier', phone: '' });
    if (kind === 'sayed-credit') {
      entries.push({ id: 'fx_s1', createdAt: 1, date: '2026-12-01', rawText: '', item: 'رمل', quantity: 1, unit: 'نقلة', unitPrice: 180000, total: 180000, category: 'materials', phase: 'P3', type: 'expense', partyId: 'fxp_sayed' });
    }
  }
  if (kind.includes('cement')) {
    add('20 شكارة أسمنت بـ 250 الشكارة', '2026-11-05', 3);
    add('١٠ شكاير أسمنت بـ ٢٦٠ الشكارة', '2026-11-25', 4);
  }
  return { entries, parties };
}

const PARSER_TESTS = [
  { name: 'طوب أحمر بسعر الألف', input: '30 ألف طوب أحمر سعر الألف 2100', expect: { quantity: 30, unit: 'ألف طوبة', unitPrice: 2100, total: 63000, category: 'materials', phase: 'P3' } },
  { name: 'سعر الف من غير ال وأرقام عربية', input: '٣٠ الف طوبة سعر الف ٢١٠٠', expect: { quantity: 30, unit: 'ألف طوبة', unitPrice: 2100, total: 63000 } },
  { name: 'كمية بالطوبة وسعر بالألف', input: '30,000 طوب احمر سعر الالف 2100', expect: { quantity: 30, unit: 'ألف طوبة', unitPrice: 2100, total: 63000 } },
  { name: 'لفة سلك بوصف طول', input: 'لفة سلك 50 متر بـ 500 جنيه نثريات', expect: { total: 500, category: 'misc', quantity: 1, unit: 'لفة', notes: '50 متر' } },
  { name: 'دفعة مصنعية بلوك', input: 'دفعة مصنعية بناء بلوك وأعمدة السور 15000 جنيه', expect: { total: 15000, category: 'labor', phase: 'P3' } },
  { name: 'أرقام عربية وشكاير', input: '١٠ شكاير أسمنت بـ ٢٦٠ الشكارة', expect: { quantity: 10, unit: 'شكارة', unitPrice: 260, total: 2600, category: 'materials', phase: null, phaseUncertain: true, phaseSuggestions: ['P3', 'P4'] } },
  { name: 'نقلة رمل من طرف', input: 'نقلة رمل 1800 من الحاج سيد', expect: { quantity: 1, unit: 'نقلة', total: 1800, category: 'materials', partyName: 'الحاج سيد' } },
  { name: 'رقم بالكلمات', input: 'اكرامية للعمال مية وخمسين', expect: { total: 150, category: 'misc' } },
  { name: 'يومية عمال للواحد', input: 'يومية 3 عمال نظافة 400 للواحد', expect: { quantity: 3, unitPrice: 400, total: 1200, category: 'labor', phase: 'P1' } },
  { name: 'عشرين ألف بألفين', input: 'عشرين ألف طوب بـ ألفين الألف', expect: { quantity: 20, unit: 'ألف طوبة', unitPrice: 2000, total: 40000 } },
  { name: 'مرتجع يُربط بالأحدث', input: 'مرتجع 2000 طوبة', fixture: 'bricks', expect: { type: 'return', linkedTo: 'fx2', total: 4200, quantity: 2, alternativesInclude: 'fx1', overflow: false } },
  { name: 'مرتجع يتجاوز فاتورة واحدة', input: 'مرتجع 40 ألف طوبة', fixture: 'bricks', expect: { type: 'return', overflow: true, split: [{ entryId: 'fx2', quantity: 30 }, { entryId: 'fx1', quantity: 10 }], splitTotal: 83000 } },
  { name: 'خصم بمبلغ من فاتورة', input: 'خصم 500 من فاتورة الأسمنت', fixture: 'bricks+cement', expect: { type: 'discount', total: 500, linkedTo: 'fx4' } },
  // حالات إضافية
  { name: 'ألف ونص', input: 'نقلة زلط ألف ونص', expect: { total: 1500, quantity: 1, unit: 'نقلة' } },
  { name: 'فاصل آلاف', input: 'ممبرين 30,000 جنيه', expect: { total: 30000, phase: 'P2' } },
];

function runParserTests() {
  // الاختبارات تعمل دائماً على المشروع الافتراضي ثم تُعيد مشروع المستخدم
  const saved = PROJECT_RAW;
  applyProject(DEFAULT_PROJECT);
  try { return runParserTestsInner(); } finally { applyProject(saved); }
}
function runParserTestsInner() {
  return PARSER_TESTS.map((tc) => {
    const fx = buildTestFixture(tc.fixture);
    let d;
    try {
      d = parseLine(tc.input, { ...fx, today: TEST_TODAY });
    } catch (err) {
      return { ...tc, pass: false, checks: [{ field: 'استثناء', expected: '—', actual: String(err && err.message), pass: false }] };
    }
    const checks = [];
    const chk = (field, expected, actual) => {
      const pass = JSON.stringify(expected) === JSON.stringify(actual);
      checks.push({ field, expected, actual, pass });
    };
    const ex = tc.expect;
    if ('type' in ex) chk('type', ex.type, d.type);
    if ('quantity' in ex) chk('quantity', ex.quantity, d.quantity);
    if ('unit' in ex) chk('unit', ex.unit, d.unit);
    if ('unitPrice' in ex) chk('unitPrice', ex.unitPrice, d.unitPrice === null ? null : fromKurush(d.unitPrice));
    if ('total' in ex) chk('total', ex.total, d.total === null ? null : fromKurush(d.total));
    if ('category' in ex) chk('category', ex.category, d.category);
    if ('phase' in ex) chk('phase', ex.phase, d.phase);
    if ('phaseUncertain' in ex) chk('phaseUncertain', ex.phaseUncertain, Boolean(d.flags.phase));
    if ('phaseSuggestions' in ex) chk('phaseSuggestions', ex.phaseSuggestions, d.suggestions.phase || []);
    if ('notes' in ex) chk('notes', ex.notes, d.notes);
    if ('partyName' in ex) chk('partyName', ex.partyName, d.partyName);
    if ('linkedTo' in ex) chk('linkedTo', ex.linkedTo, d.link && d.link.selectedId);
    if ('alternativesInclude' in ex) chk('alternativesInclude', true, Boolean(d.link && d.link.candidates.some((c) => c.entryId === ex.alternativesInclude)));
    if ('overflow' in ex) chk('overflow', ex.overflow, Boolean(d.link && d.link.overflow));
    if ('split' in ex) chk('split', ex.split, d.link && d.link.split ? d.link.split.map((s) => ({ entryId: s.entryId, quantity: s.quantity })) : null);
    if ('payKind' in ex) chk('payKind', ex.payKind, d.payKind || null);
    if ('paid' in ex) chk('paid', ex.paid, d.paid === undefined || d.paid === null ? null : fromKurush(d.paid));
    if ('remaining' in ex) chk('remaining', ex.remaining, d.total === null || d.paid === undefined ? null : fromKurush(d.total - d.paid));
    if ('balance' in ex) {
      const res = draftToEntries({ ...d, createParty: true }, { ...fx, payments: fx.payments || [] });
      const all = { entries: [...fx.entries, ...res.entries], parties: res.newParty ? [...fx.parties, res.newParty] : fx.parties, payments: [...(fx.payments || []), ...res.payments], settings: defaultSettings() };
      const party = all.parties.find((x) => x.name === ex.balance.party);
      const row = party && selectPartyBalances(all).find((r) => r.partyId === party.id);
      chk(`رصيد ${ex.balance.party}`, ex.balance.value, row ? fromKurush(row.balance) : null);
    }
    if ('splitTotal' in ex) chk('splitTotal', ex.splitTotal, d.link && d.link.split ? fromKurush(d.link.split.reduce((s, x) => s + x.value, 0)) : null);
    return { ...tc, pass: checks.every((c) => c.pass), checks, draft: d };
  });
}

// اختبارات الدفع (المرحلة الثانية) — تُضاف لنفس لوحة اختبار المحلل
PARSER_TESTS.push(
  { name: 'آجل على الحساب', input: 'نقلة رمل 1800 على الحساب من الحاج سيد', fixture: 'sayed', expect: { type: 'expense', total: 1800, paid: 0, balance: { party: 'الحاج سيد', value: 1800 } } },
  { name: 'دفع جزئي', input: '20 ألف طوب بـ 2100 الألف دفعت منهم 30000', expect: { type: 'expense', total: 42000, paid: 30000, remaining: 12000 } },
  { name: 'دفعة مقدمة لمقاول', input: 'دفعة مقدمة للمعلم حسن مقاول المحارة 10000', expect: { type: 'payment', payKind: 'advance', total: 10000, partyName: 'المعلم حسن', balance: { party: 'المعلم حسن', value: -10000 } } },
  { name: 'سداد لطرف', input: 'سددت للحاج سيد 1800', fixture: 'sayed-credit', expect: { type: 'payment', payKind: 'settle', total: 1800, balance: { party: 'الحاج سيد', value: 0 } } },
  { name: 'دفعة مصنعية تفضل مصروف', input: 'دفعة مصنعية بناء بلوك وأعمدة السور 15000 جنيه', expect: { type: 'expense', category: 'labor', total: 15000, paid: 15000 } },
);

/* اختبارات الترحيل: نسخة 1 ← 2 */
const MIGRATION_TESTS = [
  {
    name: 'كل مصروف قديم يتسجل مدفوع بالكامل',
    input: {
      schemaVersion: 1,
      parties: [{ id: 'p1', name: 'مصنع الطوب', kind: 'supplier' }],
      entries: [
        { id: 'a', type: 'expense', date: '2026-11-01', createdAt: 1, item: 'طوب', total: 4200000, unitPrice: 210000, quantity: 20, unit: 'ألف طوبة', category: 'materials', phase: 'P3', partyId: 'p1' },
        { id: 'b', type: 'expense', date: '2026-11-02', createdAt: 2, item: 'شاي', total: 5000, unitPrice: 5000, quantity: 1, unit: '', category: 'misc', phase: null, partyId: null },
        { id: 'c', type: 'return', date: '2026-11-03', createdAt: 3, item: 'طوب', total: 420000, unitPrice: 210000, quantity: 2, unit: 'ألف طوبة', category: 'materials', phase: 'P3', partyId: 'p1', linkedEntryId: 'a' },
      ],
      settings: { baseline: DEFAULT_BASELINE },
    },
  },
  {
    // قيد جديد اتسجّل ودفعته اتعملت، والإعدادات على السحابة لسه نسخة 1 ← مايتعملوش دفعة ترحيل
    name: 'قيد جديد ليه دفعة مايتكررش',
    input: {
      schemaVersion: 1,
      parties: [{ id: 'p1', name: 'مصنع الطوب', kind: 'supplier' }],
      entries: [{ id: 'a', type: 'expense', date: '2026-12-16', createdAt: 1, item: 'طوب', total: 6300000, unitPrice: 210000, quantity: 30, unit: 'ألف طوبة', category: 'materials', phase: 'P3', partyId: 'p1' }],
      payments: [{ id: 'pm_x', partyId: 'p1', date: '2026-12-16', amount: 6300000, method: 'cash', entryId: 'a', kind: 'payment' }],
      settings: { baseline: DEFAULT_BASELINE },
    },
  },
  {
    name: 'إصلاح دفعة ترحيل مكررة',
    input: {
      schemaVersion: 2,
      parties: [{ id: 'p1', name: 'مصنع الطوب', kind: 'supplier' }],
      entries: [{ id: 'a', type: 'expense', date: '2026-12-16', createdAt: 1, item: 'طوب', total: 6300000, unitPrice: 210000, quantity: 30, unit: 'ألف طوبة', category: 'materials', phase: 'P3', partyId: 'p1' }],
      payments: [
        { id: 'pm_x', partyId: 'p1', date: '2026-12-16', amount: 6300000, method: 'cash', entryId: 'a', kind: 'payment' },
        { id: 'pm_m_a', partyId: 'p1', date: '2026-12-16', amount: 6300000, method: 'cash', entryId: 'a', kind: 'payment' },
      ],
      settings: { baseline: DEFAULT_BASELINE },
    },
  },
];
function runMigrationTests() {
  return MIGRATION_TESTS.map((tc) => {
    const checks = [];
    const chk = (field, expected, actual) => checks.push({ field, expected, actual, pass: JSON.stringify(expected) === JSON.stringify(actual) });
    try {
      const d = migrate(tc.input);
      const again = migrate(d);
      const totals = selectTotals(d.entries, d.settings);
      const pay = selectPayables(d);
      chk('schemaVersion', SCHEMA_VERSION, d.schemaVersion);
      chk('دفعات المصروفات', tc.input.entries.filter((e) => e.type === 'expense').length, d.payments.filter((p) => p.kind === 'payment').length);
      chk('المدفوع = الصافي', fromKurush(totals.net), fromKurush(pay.paid));
      chk('المستحقات', 0, pay.payables);
      chk('المقدمات', 0, pay.advances);
      chk('القيود سليمة', tc.input.entries.map((e) => [e.id, e.total]), d.entries.map((e) => [e.id, e.total]));
      chk('الترحيل مرة تانية لا يكرر', d.payments.length, again.payments.length);
    } catch (err) {
      chk('استثناء', '—', String(err && err.message));
    }
    return { ...tc, pass: checks.every((c) => c.pass), checks };
  });
}

/* اختبارات التكلفة المتوقعة */
const PROJECTION_TESTS = [
  { name: '2100 بنسبة 30', entry: { type: 'expense', quantity: 30, unit: 'ألف طوبة', unitPrice: 210000, total: 6300000 }, rate: 30, expect: { unitPrice: 2730, total: 81900 } },
  { name: '2100 بنسبة 20', entry: { type: 'expense', quantity: 30, unit: 'ألف طوبة', unitPrice: 210000, total: 6300000 }, rate: 20, expect: { unitPrice: 2520, total: 75600 } },
  { name: '500 مقطوعية بنسبة 30', entry: { type: 'expense', quantity: 1, unit: 'لفة', unitPrice: null, total: 50000 }, rate: 30, expect: { total: 650 } },
  { name: 'النسبة 0 = الأصل', entry: { type: 'expense', quantity: 3, unit: 'شكارة', unitPrice: 33333, total: 100000 }, rate: 0, expect: { unitPrice: 333.33, total: 1000 } },
];
function runProjectionTests() {
  return PROJECTION_TESTS.map((tc) => {
    const p = projectEntry(tc.entry, tc.rate);
    const checks = [];
    if ('unitPrice' in tc.expect) checks.push({ field: 'unitPrice', expected: tc.expect.unitPrice, actual: fromKurush(p.unitPrice) });
    checks.push({ field: 'total', expected: tc.expect.total, actual: fromKurush(p.total) });
    checks.forEach((c) => { c.pass = c.expected === c.actual; });
    return { ...tc, pass: checks.every((c) => c.pass), checks };
  });
}

// =============================================================================
// 5. التخزين والترحيل
// =============================================================================

function defaultSettings() {
  return {
    baseline: DEFAULT_BASELINE, // بالقروش
    phaseBudgets: { ...DEFAULT_PHASE_BUDGETS }, // بالقروش
    numerals: 'latin',
    highContrast: false,
    project: JSON.parse(JSON.stringify(DEFAULT_PROJECT)),
    tasks: [],
    projectionRate: 30, // التكلفة المتوقعة — تؤثر على صفحتها فقط
    lastBackupAt: 0,
  };
}
function createEmptyData() {
  return { schemaVersion: SCHEMA_VERSION, entries: [], parties: [], payments: [], settings: defaultSettings() };
}

/* الترحيل: كل نسخة قديمة تُرفع خطوة بخطوة حتى SCHEMA_VERSION.
 * لإضافة نسخة 2 في المرحلة الثانية:
 *   if (d.schemaVersion === 1) { ...تحويل...; d.schemaVersion = 2; } */
function migrate(input) {
  const d = input && typeof input === 'object' ? JSON.parse(JSON.stringify(input)) : createEmptyData();
  if (!d.schemaVersion) d.schemaVersion = 1;
  d.entries = Array.isArray(d.entries) ? d.entries : [];
  d.parties = Array.isArray(d.parties) ? d.parties : [];
  d.payments = Array.isArray(d.payments) ? d.payments : [];
  if (d.schemaVersion === 1) {
    /* 1 ← 2: القيود القديمة تُعتبر مدفوعة بالكامل ومسوّاة:
     * دفعة لكل مصروف بقيمته، واسترداد نقدي لكل مرتجع/خصم، فكل الأرصدة صفر.
     * المعرّفات ثابتة (pm_m_/rf_m_) عشان الترحيل من جهازين ميكررش الدفعات. */
    const have = new Set(d.payments.map((x) => x.id));
    // قيد اتسجّل بالنسخة الجديدة وليه دفعاته فعلاً — مايترحّلش تاني
    const linked = new Set(d.payments.map((x) => `${x.kind || 'payment'}:${x.entryId}`));
    const byId = new Map(d.entries.map((e) => [e.id, e]));
    d.entries.forEach((e) => {
      if (!e || !e.id) return;
      const isExp = e.type === 'expense';
      const id = `${isExp ? 'pm_m_' : 'rf_m_'}${e.id}`;
      if (have.has(id) || linked.has(`${isExp ? 'payment' : 'refund'}:${e.id}`)) return;
      d.payments.push({ id, partyId: entryPartyId(e, byId), date: e.date, createdAt: e.createdAt || 0, amount: Math.round(Number(e.total) || 0), method: 'cash', entryId: e.id, kind: isExp ? 'payment' : 'refund', note: '', isDemo: !!e.isDemo });
    });
    d.schemaVersion = 2;
  }
  const def = defaultSettings();
  d.settings = { ...def, ...(d.settings || {}) };
  d.settings.phaseBudgets = { ...def.phaseBudgets, ...((d.settings && d.settings.phaseBudgets) || {}) };
  d.settings.project = { ...def.project, ...((d.settings && d.settings.project) || {}) };
  if (!Array.isArray(d.settings.tasks)) d.settings.tasks = [];
  delete d.settings.schemaVersion;
  if (!Number.isFinite(Number(d.settings.projectionRate))) d.settings.projectionRate = 30;
  // إصلاح: دفعة ترحيل (pm_m_/rf_m_) اتعملت بالغلط لقيد ليه دفعة عادية من نفس النوع ← تتشال
  const own = new Set(d.payments.filter((x) => x && x.id && !/^(pm|rf)_m_/.test(x.id) && x.entryId).map((x) => `${x.kind || 'payment'}:${x.entryId}`));
  d.payments = d.payments.filter((x) => !(x && /^(pm|rf)_m_/.test(x.id) && own.has(`${x.kind || 'payment'}:${x.entryId}`)));
  d.payments = d.payments.filter((x) => x && x.id).map((x) => ({ partyId: null, entryId: null, method: 'cash', kind: 'payment', note: '', isDemo: false, createdAt: 0, ...x, amount: Math.round(Number(x.amount) || 0) }));
  if (!Number.isInteger(d.settings.baseline)) d.settings.baseline = Math.round(Number(d.settings.baseline) || DEFAULT_BASELINE);
  d.entries = d.entries.map((e) => ({
    notes: '', partyId: null, linkedEntryId: null, phase: null, isDemo: false, ...e,
    total: Math.round(Number(e.total) || 0),
    unitPrice: e.unitPrice === null || e.unitPrice === undefined ? null : Math.round(Number(e.unitPrice)),
  }));
  return d;
}

// تحقق صارم من بنية البيانات قبل الاستعادة (لا يُكتب فوق البيانات إلا إذا نجح)
function validateData(d) {
  const errors = [];
  if (!d || typeof d !== 'object') return { ok: false, errors: ['الملف ليس كائن JSON صالحاً'] };
  if (typeof d.schemaVersion !== 'number') errors.push('schemaVersion مفقود');
  else if (d.schemaVersion > SCHEMA_VERSION) errors.push(`نسخة الملف (${d.schemaVersion}) أحدث من التطبيق (${SCHEMA_VERSION})`);
  if (!Array.isArray(d.entries)) errors.push('entries يجب أن تكون قائمة');
  if (!Array.isArray(d.parties)) errors.push('parties يجب أن تكون قائمة');
  if (d.payments !== undefined && !Array.isArray(d.payments)) errors.push('payments يجب أن تكون قائمة');
  if (d.settings && typeof d.settings !== 'object') errors.push('settings غير صالحة');
  if (errors.length) return { ok: false, errors };
  const ids = new Set();
  d.entries.forEach((e, i) => {
    const n = i + 1;
    if (!e || typeof e !== 'object') { errors.push(`القيد ${n}: غير صالح`); return; }
    if (!e.id) errors.push(`القيد ${n}: بلا معرّف`);
    if (ids.has(e.id)) errors.push(`القيد ${n}: معرّف مكرر`);
    ids.add(e.id);
    if (!['expense', 'return', 'discount'].includes(e.type)) errors.push(`القيد ${n}: نوع غير معروف`);
    if (!['materials', 'labor', 'misc'].includes(e.category)) errors.push(`القيد ${n}: فئة غير معروفة`);
    if (e.phase !== null && e.phase !== undefined && !/^P\d+$/.test(e.phase)) errors.push(`القيد ${n}: مرحلة غير معروفة`);
    if (!Number.isInteger(e.total) || e.total < 0) errors.push(`القيد ${n}: الإجمالي يجب أن يكون عدداً صحيحاً بالقروش`);
    if (!e.date || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) errors.push(`القيد ${n}: تاريخ غير صالح`);
  });
  d.entries.forEach((e, i) => {
    if (e && e.linkedEntryId && !ids.has(e.linkedEntryId)) errors.push(`القيد ${i + 1}: مرتبط بقيد غير موجود`);
  });
  d.parties.forEach((p, i) => {
    if (!p || !p.id || !p.name) errors.push(`الطرف ${i + 1}: بيانات ناقصة`);
  });
  (d.payments || []).forEach((p, i) => {
    if (!p || !p.id || !Number.isInteger(p.amount) || p.amount < 0 || !['payment', 'refund'].includes(p.kind) || !/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) errors.push(`الدفعة ${i + 1}: غير صالحة`);
  });
  return { ok: errors.length === 0, errors: errors.slice(0, 12) };
}

function storageAvailable() {
  try {
    const k = '__bl_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch (e) {
    return false;
  }
}

function loadData() {
  if (!storageAvailable()) return { data: withDemo(createEmptyData()), mode: 'memory', firstRun: true, error: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: withDemo(createEmptyData()), mode: 'storage', firstRun: true, error: null };
    const parsed = JSON.parse(raw);
    const v = validateData(parsed);
    if (!v.ok) return { data: createEmptyData(), mode: 'memory', firstRun: false, error: 'البيانات المحفوظة تالفة — يعمل التطبيق مؤقتاً من الذاكرة دون الكتابة فوقها' };
    return { data: migrate(parsed), mode: 'storage', firstRun: false, error: null };
  } catch (e) {
    return { data: createEmptyData(), mode: 'memory', firstRun: false, error: 'تعذّرت قراءة البيانات المحفوظة — يعمل التطبيق مؤقتاً من الذاكرة' };
  }
}

function saveData(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    return false;
  }
}

// البيانات التجريبية: تُحمَّل عند أول فتح فقط، وكلها isDemo
function buildDemoData() {
  const parties = [
    { id: 'demo_p_brick', name: 'مصنع النور للطوب', kind: 'supplier', phone: '', isDemo: true },
    { id: 'demo_p_block', name: 'المعلم رضا', kind: 'contractor', phone: '', isDemo: true },
    { id: 'demo_p_sand', name: 'الحاج سيد', kind: 'supplier', phone: '', isDemo: true },
  ];
  const entries = [];
  let t = Date.parse('2026-11-01T08:00:00');
  const add = (text, date, extra = {}) => {
    const d = parseLine(text, { entries, parties, today: date });
    t += 3600000;
    const e = {
      id: `demo_e${entries.length + 1}`, createdAt: t, date, rawText: text,
      item: d.item, quantity: d.quantity, unit: d.unit, unitPrice: d.unitPrice, total: d.total,
      category: d.category, phase: d.phase, partyId: d.partyId || null, notes: d.notes || '',
      isDemo: true, type: d.type, linkedEntryId: null, ...extra,
    };
    if (d.type !== 'expense' && d.link && d.link.selectedId) {
      const linked = entries.find((x) => x.id === d.link.selectedId);
      e.linkedEntryId = linked.id; e.category = linked.category; e.phase = linked.phase;
    }
    entries.push(e);
    return e;
  };
  add('يومية 3 عمال نظافة 400 للواحد', '2026-11-02');
  add('رفع مخلفات نقلتين بـ 750 النقلة', '2026-11-03', { category: 'misc' });
  add('20 لفة ممبرين بـ 1450 اللفة', '2026-11-08');
  add('مصنعية عزل ممبرين مقطوعية 8000 جنيه', '2026-11-10');
  add('20 ألف طوب أحمر بـ 2000 الألف', '2026-11-14', { partyId: 'demo_p_brick' });
  add('دفعة مصنعية بناء بلوك وأعمدة السور 15000 جنيه', '2026-11-18', { partyId: 'demo_p_block' });
  add('نقلة رمل 1800 من الحاج سيد', '2026-11-20', { phase: 'P3' });
  add('30 ألف طوب أحمر سعر الألف 2100', '2026-11-24', { partyId: 'demo_p_brick' });
  add('مرتجع 2000 طوبة', '2026-11-27', { partyId: 'demo_p_brick' });
  add('لفة سلك 50 متر بـ 500 جنيه نثريات', '2026-11-29');
  add('50 شكارة أسمنت بـ 260 الشكارة', '2026-12-02', { phase: 'P4' });
  add('دفعة مصنعية محارة خارجية 12000 جنيه', '2026-12-06', { partyId: 'demo_p_block' });
  add('اكرامية للعمال مية وخمسين', '2026-12-07');
  add('حجر هاشمي 25 م² بـ 450 المتر', '2026-12-10');
  // الدفعات التجريبية: الكل مدفوع، ما عدا رمل الحاج سيد (آجل) وفاتورة الطوب التانية (جزئي)
  const payments = [];
  entries.forEach((e) => {
    if (e.type !== 'expense') return;
    let amount = e.total;
    if (e.id === 'demo_e7') { e.partyId = 'demo_p_sand'; amount = 0; }
    if (e.id === 'demo_e8') amount = 5000000;
    if (amount > 0) payments.push({ id: `demo_pm_${e.id}`, partyId: e.partyId || null, date: e.date, createdAt: e.createdAt, amount, method: e.partyId ? 'transfer' : 'cash', entryId: e.id, kind: 'payment', note: '', isDemo: true });
  });
  payments.push({ id: 'demo_pm_adv', partyId: 'demo_p_block', date: '2026-12-12', createdAt: Date.parse('2026-12-12T09:00:00'), amount: 500000, method: 'cash', entryId: null, kind: 'payment', note: 'دفعة مقدمة', isDemo: true });
  return { entries, parties, payments };
}
function withDemo(data) {
  const demo = buildDemoData();
  return { ...data, entries: [...demo.entries, ...data.entries], parties: [...demo.parties, ...data.parties], payments: [...demo.payments, ...(data.payments || [])] };
}

// --- المزامنة السحابية (Firebase) ---
// المسار: users/{uid}/entries/{id} ، users/{uid}/parties/{id} ، users/{uid}/meta/settings
let __fb = null;
function getFirebase() {
  if (!FIREBASE_CONFIG) return null;
  if (__fb) return __fb;
  try {
    const app = initializeApp(FIREBASE_CONFIG);
    let db;
    try {
      db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    } catch (e) {
      db = initializeFirestore(app, {}); // متصفح بلا IndexedDB: يعمل أونلاين فقط
    }
    __fb = { app, auth: getAuth(app), db };
  } catch (e) {
    __fb = null;
  }
  return __fb;
}

async function cloudSignIn() {
  const fb = getFirebase();
  if (!fb) return;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(fb.auth, provider);
  } catch (e) {
    // بعض متصفحات الموبايل تمنع النوافذ المنبثقة ← تسجيل بإعادة التوجيه
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e && e.code)) {
      await signInWithRedirect(fb.auth, provider);
    } else throw e;
  }
}

// يكتب الفرق بين حالتين فقط (إضافة/تعديل/حذف) — يحافظ على التراجع ويقلل الكتابة
async function writeCloudDiff(uid, prev, next) {
  const fb = getFirebase();
  if (!fb || !uid) return;
  const ops = [];
  const diff = (kind, a, b) => {
    const pa = new Map(a.map((x) => [x.id, x]));
    const nb = new Map(b.map((x) => [x.id, x]));
    nb.forEach((v, id) => { const old = pa.get(id); if (!old || JSON.stringify(old) !== JSON.stringify(v)) ops.push(['set', `users/${uid}/${kind}/${id}`, v]); });
    pa.forEach((v, id) => { if (!nb.has(id)) ops.push(['del', `users/${uid}/${kind}/${id}`]); });
  };
  diff('entries', prev.entries, next.entries);
  diff('parties', prev.parties, next.parties);
  diff('payments', prev.payments || [], next.payments || []);
  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) ops.push(['set', `users/${uid}/meta/settings`, { ...next.settings, schemaVersion: SCHEMA_VERSION }]);
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(fb.db);
    ops.slice(i, i + 450).forEach(([op, path, v]) => {
      const ref = doc(fb.db, path);
      if (op === 'set') batch.set(ref, JSON.parse(JSON.stringify(v))); else batch.delete(ref);
    });
    await batch.commit();
  }
}

// يشترك في بيانات المستخدم ويستدعي onData عند كل تغيير (من أي جهاز)
function subscribeCloud(uid, onData, onStatus) {
  const fb = getFirebase();
  const state = { entries: null, parties: null, payments: null, settings: undefined, pending: {}, fromCache: {} };
  const emit = () => {
    if (state.entries === null || state.parties === null || state.payments === null || state.settings === undefined) return;
    onData({ entries: state.entries, parties: state.parties, payments: state.payments, settings: state.settings });
    onStatus({
      pending: Object.values(state.pending).some(Boolean),
      fromCache: Object.values(state.fromCache).some(Boolean),
    });
  };
  const opts = { includeMetadataChanges: true };
  const err = (e) => onStatus({ error: (e && e.code) || 'error' });
  const u1 = onSnapshot(collection(fb.db, `users/${uid}/entries`), opts, (s) => { state.entries = s.docs.map((d) => d.data()); state.pending.e = s.metadata.hasPendingWrites; state.fromCache.e = s.metadata.fromCache; emit(); }, err);
  const u2 = onSnapshot(collection(fb.db, `users/${uid}/parties`), opts, (s) => { state.parties = s.docs.map((d) => d.data()); state.pending.p = s.metadata.hasPendingWrites; state.fromCache.p = s.metadata.fromCache; emit(); }, err);
  const u3 = onSnapshot(doc(fb.db, `users/${uid}/meta/settings`), opts, (s) => { state.settings = s.exists() ? s.data() : null; state.pending.s = s.metadata.hasPendingWrites; state.fromCache.s = s.metadata.fromCache; emit(); }, err);
  const u4 = onSnapshot(collection(fb.db, `users/${uid}/payments`), opts, (s) => { state.payments = s.docs.map((d) => d.data()); state.pending.m = s.metadata.hasPendingWrites; state.fromCache.m = s.metadata.fromCache; emit(); }, err);
  return () => { u1(); u2(); u3(); u4(); };
}

// =============================================================================
// 6. الـ selectors (دوال نقية — مصدر الحقيقة الوحيد لكل الأرقام)
// =============================================================================

const isReduction = (e) => e.type === 'return' || e.type === 'discount';
// القيمة المؤثرة على الصافي: موجبة للمصروف، سالبة للمرتجع/الخصم
const signedTotal = (e) => (isReduction(e) ? -e.total : e.total);

function selectTotals(entries, settings) {
  const gross = sumKurush(entries.filter((e) => e.type === 'expense'), (e) => e.total);
  const reductions = sumKurush(entries.filter(isReduction), (e) => e.total);
  const net = gross - reductions;
  const baseline = settings.baseline;
  const cumulative = baseline + net; // الثابت: القيمة التأسيسية + Net = القيمة التراكمية
  const costPerM2 = net / TOTAL_FLOOR_AREA_M2; // قروش (قد تكون كسرية — تُقرَّب للعرض فقط)
  return { gross, reductions, net, baseline, cumulative, costPerM2 };
}

function selectByCategory(entries) {
  return CATEGORIES.map((c) => {
    const list = entries.filter((e) => e.category === c.id);
    return { id: c.id, label: c.label, net: sumKurush(list, signedTotal), gross: sumKurush(list.filter((e) => e.type === 'expense'), (e) => e.total) };
  });
}

function selectByPhase(entries, settings) {
  const rows = [...PHASE_IDS, UNASSIGNED].map((pid) => {
    const list = entries.filter((e) => (pid === UNASSIGNED ? !e.phase : e.phase === pid));
    const gross = sumKurush(list.filter((e) => e.type === 'expense'), (e) => e.total);
    const reductions = sumKurush(list.filter(isReduction), (e) => e.total);
    const net = gross - reductions;
    const budget = pid === UNASSIGNED ? 0 : (settings.phaseBudgets[pid] || 0);
    const pct = budget > 0 ? (net / budget) * 100 : null;
    return {
      id: pid,
      name: pid === UNASSIGNED ? UNASSIGNED_LABEL : getPhase(pid).name,
      short: pid === UNASSIGNED ? UNASSIGNED_LABEL : getPhase(pid).short,
      restriction: pid === UNASSIGNED ? null : getPhase(pid).restriction || null,
      gross, reductions, net, budget, pct,
      over: budget > 0 && net > budget ? net - budget : 0,
      status: pct === null ? 'none' : pct > 100 ? 'over' : pct >= 80 ? 'warn' : 'ok',
      count: list.length,
      byCategory: CATEGORIES.map((c) => ({ id: c.id, net: sumKurush(list.filter((e) => e.category === c.id), signedTotal) })),
    };
  });
  return rows;
}

// الصرف التراكمي عبر الزمن (صافي)
function selectCumulativeSeries(entries) {
  const byDate = new Map();
  entries.forEach((e) => byDate.set(e.date, (byDate.get(e.date) || 0) + signedTotal(e)));
  let run = 0;
  return [...byDate.keys()].sort().map((date) => {
    run += byDate.get(date);
    return { date, net: run, day: byDate.get(date) };
  });
}

const selectRecent = (entries, n = 5) => [...entries].sort(sortNewestFirst).slice(0, n);

// المواد مجمّعة حسب الصنف والوحدة — المرتجع/الخصم يتبع صنف القيد المرتبط
function selectMaterials(entries) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const groups = new Map();
  const groupOf = (e) => {
    const src = e.linkedEntryId && byId.get(e.linkedEntryId) ? byId.get(e.linkedEntryId) : e;
    const key = `${itemKey(src.item)}|${src.unit || ''}`;
    if (!groups.has(key)) {
      groups.set(key, { key, item: src.item, unit: src.unit || '', qty: 0, returnedQty: 0, gross: 0, returns: 0, discounts: 0, entries: [], phases: new Set() });
    }
    return groups.get(key);
  };
  entries.filter((e) => e.category === 'materials').forEach((e) => {
    const g = groupOf(e);
    g.entries.push(e);
    if (e.phase) g.phases.add(e.phase);
    if (e.type === 'expense') { g.qty = roundTo(g.qty + (e.quantity || 0), 6); g.gross += e.total; }
    if (e.type === 'return') { g.returns += e.total; const q = convertQty(e.quantity || 0, e.unit, g.unit); g.returnedQty = roundTo(g.returnedQty + (q ?? 0), 6); }
    if (e.type === 'discount') g.discounts += e.total;
  });
  return [...groups.values()].map((g) => ({
    ...g,
    phases: [...g.phases].sort(),
    netQty: roundTo(g.qty - g.returnedQty, 6),
    reductions: g.returns + g.discounts,
    net: g.gross - g.returns - g.discounts,
    // متوسط السعر المرجّح = إجمالي المشتريات ÷ إجمالي الكمية المشتراة
    avgPrice: g.qty > 0 ? g.gross / g.qty : null,
  })).sort((a, b) => b.net - a.net);
}

function selectLabor(entries, parties) {
  const labor = entries.filter((e) => e.category === 'labor');
  const partyById = new Map(parties.map((p) => [p.id, p]));
  const byPhase = [...PHASE_IDS, UNASSIGNED].map((pid) => {
    const list = labor.filter((e) => (pid === UNASSIGNED ? !e.phase : e.phase === pid));
    return { id: pid, name: pid === UNASSIGNED ? UNASSIGNED_LABEL : getPhase(pid).name, net: sumKurush(list, signedTotal), count: list.length, entries: list };
  }).filter((r) => r.count > 0);
  const partyMap = new Map();
  labor.forEach((e) => {
    const k = e.partyId && partyById.has(e.partyId) ? e.partyId : '__none';
    if (!partyMap.has(k)) {
      const p = partyById.get(k);
      partyMap.set(k, { id: k, name: p ? p.name : 'بدون طرف محدد', kind: p ? p.kind : null, net: 0, count: 0, phases: new Set(), entries: [] });
    }
    const r = partyMap.get(k);
    r.net += signedTotal(e); r.count += 1; r.entries.push(e); if (e.phase) r.phases.add(e.phase);
  });
  const byParty = [...partyMap.values()].map((r) => ({ ...r, phases: [...r.phases].sort() })).sort((a, b) => b.net - a.net);
  return { byPhase, byParty, total: sumKurush(labor, signedTotal) };
}

function weekStartISO(iso) {
  // بداية الأسبوع: السبت (المعتاد في مصر)
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const diff = (dt.getDay() + 1) % 7; // السبت=0
  return shiftDateISO(iso, -diff);
}
function selectMisc(entries, today = todayISO()) {
  const misc = entries.filter((e) => e.category === 'misc');
  const days = new Map();
  misc.forEach((e) => {
    if (!days.has(e.date)) days.set(e.date, { date: e.date, entries: [], net: 0 });
    const d = days.get(e.date); d.entries.push(e); d.net += signedTotal(e);
  });
  const ws = weekStartISO(today);
  const monthPrefix = today.slice(0, 7);
  return {
    days: [...days.values()].sort((a, b) => b.date.localeCompare(a.date)).map((d) => ({ ...d, entries: d.entries.sort(sortNewestFirst) })),
    weekTotal: sumKurush(misc.filter((e) => e.date >= ws && e.date <= today), signedTotal),
    monthTotal: sumKurush(misc.filter((e) => e.date.startsWith(monthPrefix)), signedTotal),
    total: sumKurush(misc, signedTotal),
    weekStart: ws,
  };
}

function filterEntries(entries, f, parties) {
  const q = foldArabic(f.search || '').trim();
  const partyById = new Map(parties.map((p) => [p.id, p]));
  return entries.filter((e) => {
    if (f.category && e.category !== f.category) return false;
    if (f.phase) { if (f.phase === UNASSIGNED ? e.phase : e.phase !== f.phase) return false; }
    if (f.type && e.type !== f.type) return false;
    if (f.partyId && e.partyId !== f.partyId) return false;
    if (f.from && e.date < f.from) return false;
    if (f.to && e.date > f.to) return false;
    if (q) {
      const hay = foldArabic([e.item, e.rawText, e.notes, partyById.get(e.partyId)?.name, fromKurush(e.total)].join(' '));
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  }).sort(sortNewestFirst);
}

// قواعد إلزامية للمرتجع/الخصم: لا يتجاوز مجموعها قيمة القيد، ولا تتجاوز الكمية الرصيد
function validateReduction(entries, candidate, excludeIds = []) {
  const errors = [];
  if (!isReduction(candidate)) return errors;
  const linked = entries.find((e) => e.id === candidate.linkedEntryId);
  if (!linked) { errors.push('يجب ربط المرتجع/الخصم بقيد مصروف'); return errors; }
  if (linked.type !== 'expense') errors.push('القيد المرتبط ليس مصروفاً');
  const bal = entryBalance(entries, linked, [candidate.id, ...excludeIds]);
  if (candidate.total > bal.value) errors.push(`القيمة (${formatMoney(candidate.total)}) تتجاوز الرصيد المتبقي للقيد (${formatMoney(bal.value)})`);
  if (candidate.type === 'return' && candidate.quantity) {
    const q = convertQty(candidate.quantity, candidate.unit || linked.unit, linked.unit);
    if (q === null) errors.push('وحدة المرتجع لا تتوافق مع وحدة القيد');
    else if (q > bal.qty + 1e-9) errors.push(`كمية المرتجع (${formatNumber(q)}) تتجاوز الكمية المتاحة (${formatNumber(bal.qty)} ${linked.unit})`);
  }
  return errors;
}

// يحوّل مسودة معتمدة إلى قيود (مع التقسيم والخصم الفوري) — دالة نقية
function draftToEntries(draft, data) {
  const now = Date.now();
  const out = [];
  let newParty = null;
  let partyId = draft.partyId || null;
  if (!partyId && draft.partyName && draft.partyIsNew && draft.createParty) {
    newParty = { id: uid('p'), name: draft.partyName.trim(), kind: draft.newPartyKind || (draft.category === 'labor' ? 'contractor' : 'supplier'), phone: '', isDemo: false };
    partyId = newParty.id;
  }
  const payments = [];
  if (draft.type === 'payment') {
    // دفعة مقدمة أو سداد — بلا قيد مصروف
    const errors = [];
    if (!partyId) errors.push('حدّد الطرف');
    if (!(draft.total > 0)) errors.push('حدّد المبلغ');
    payments.push({ id: uid('pm'), partyId, date: draft.date || todayISO(), createdAt: now, amount: Math.round(draft.total || 0), method: draft.method || 'cash', entryId: null, kind: 'payment', note: draft.payKind === 'advance' ? 'دفعة مقدمة' : 'سداد', isDemo: false });
    return { entries: [], payments, newParty, errors };
  }
  const base = {
    createdAt: now, date: draft.date || todayISO(), rawText: draft.rawText || '', item: (draft.item || '').trim(),
    category: draft.category, phase: draft.phase || null, partyId, notes: draft.notes || '', isDemo: false,
  };
  if (draft.type === 'expense') {
    const exp = {
      ...base, id: uid('e'), type: 'expense', linkedEntryId: null,
      quantity: draft.quantity === '' || draft.quantity === null ? 1 : Number(draft.quantity),
      unit: draft.unit || '', unitPrice: draft.unitPrice ?? draft.total, total: Math.round(draft.total),
    };
    out.push(exp);
    const instant = Math.round(draft.instantDiscount || 0);
    if (instant > 0) {
      out.push({ ...base, id: uid('e'), createdAt: now + 1, type: 'discount', linkedEntryId: exp.id, quantity: null, unit: '', unitPrice: null, total: instant, rawText: `خصم فوري على: ${draft.rawText || exp.item}`, notes: 'خصم فوري' });
    }
    // الدفع: بلا طرف = مدفوع بالكامل كاش دايماً؛ مع طرف حسب الحالة (مدفوع / جزئي / آجل)
    const due = exp.total - Math.max(0, instant);
    let paid = due;
    if (partyId && draft.payStatus === 'credit') paid = 0;
    else if (partyId && draft.payStatus === 'partial') paid = Math.min(Math.max(0, Math.round(draft.paid || 0)), due);
    if (paid > 0) payments.push({ id: uid('pm'), partyId, date: base.date, createdAt: now, amount: paid, method: partyId ? (draft.method || 'cash') : 'cash', entryId: exp.id, kind: 'payment', note: '', isDemo: false });
  } else if (draft.useSplit && draft.link && draft.link.split) {
    draft.link.split.forEach((s, idx) => {
      const linked = data.entries.find((e) => e.id === s.entryId);
      out.push({ ...base, id: uid('e'), createdAt: now + idx, type: 'return', linkedEntryId: linked.id, category: linked.category, phase: linked.phase, quantity: s.quantity, unit: linked.unit, unitPrice: linked.unitPrice, total: s.value, item: base.item || linked.item, notes: [base.notes, `جزء ${idx + 1} من ${draft.link.split.length}`].filter(Boolean).join(' — ') });
    });
  } else {
    const linked = data.entries.find((e) => e.id === draft.link?.selectedId);
    out.push({
      ...base, id: uid('e'), type: draft.type, linkedEntryId: linked ? linked.id : null,
      category: linked ? linked.category : base.category, phase: linked ? linked.phase : base.phase,
      quantity: draft.type === 'return' ? draft.quantity ?? null : null, unit: draft.type === 'return' ? (draft.unit || linked?.unit || '') : '',
      unitPrice: draft.type === 'return' ? (draft.unitPrice ?? null) : null, total: Math.round(draft.total || 0),
      item: base.item || linked?.item || '',
    });
  }
  // المرتجع/الخصم: استرداد نقدي (دفعة refund) أو رصيد عند المورد
  if (draft.type !== 'expense') {
    const byId = new Map(data.entries.map((e) => [e.id, e]));
    out.forEach((e) => {
      const linkedParty = entryPartyId(e, byId);
      const mode = draft.refundMode || (linkedParty ? 'credit' : 'cash');
      if (mode === 'cash' && e.total > 0) payments.push({ id: uid('rf'), partyId: linkedParty, date: e.date, createdAt: now, amount: e.total, method: draft.method || 'cash', entryId: e.id, kind: 'refund', note: '', isDemo: false });
    });
  }
  // تحقّق نهائي من قواعد الرصيد قبل الكتابة
  const errors = [];
  let pool = data.entries;
  out.forEach((e) => {
    errors.push(...validateReduction(pool, e));
    pool = [...pool, e];
  });
  return { entries: out, payments, newParty, errors };
}

// يتحقق من سلامة كل البيانات (يُستخدم في لوحة الاختبار كفحص إضافي)
function selectIntegrity(data) {
  const t = selectTotals(data.entries, data.settings);
  const phaseSum = selectByPhase(data.entries, data.settings).reduce((s, r) => s + r.net, 0);
  const catSum = selectByCategory(data.entries).reduce((s, r) => s + r.net, 0);
  return {
    equation: t.baseline + t.net === t.cumulative,
    phasesMatch: phaseSum === t.net,
    categoriesMatch: catSum === t.net,
    allInteger: data.entries.every((e) => Number.isInteger(e.total)),
  };
}

// =============================================================================
// 6.1 selectors المستحقات والتكلفة المتوقعة
// =============================================================================
const PAY_METHODS = [
  { id: 'cash', get label() { return tr('كاش'); } },
  { id: 'transfer', get label() { return tr('تحويل'); } },
  { id: 'cheque', get label() { return tr('شيك'); } },
  { id: 'wallet', get label() { return tr('محفظة'); } },
];
const PAY_STATUSES = [
  { id: 'paid', get label() { return tr('مدفوع'); } },
  { id: 'partial', get label() { return tr('جزئي'); } },
  { id: 'credit', get label() { return tr('آجل'); } },
];
const REFUND_MODES = [
  { id: 'cash', get label() { return tr('استرداد نقدي'); } },
  { id: 'credit', get label() { return tr('رصيد عند المورد'); } },
];
const PAY_METHOD_LABEL = new Proxy({}, { get: (_, k) => PAY_METHODS.find((m) => m.id === k)?.label });
const signedPayment = (p) => (p.kind === 'refund' ? -p.amount : p.amount);

// الطرف الفعلي للقيد: طرفه، أو طرف القيد المرتبط (للمرتجع/الخصم)
function entryPartyId(e, byId) {
  if (e.partyId) return e.partyId;
  if (e.linkedEntryId && byId) { const l = byId.get(e.linkedEntryId); if (l) return l.partyId || null; }
  return null;
}

// طرف الدفعة: لو مربوطة بقيد موجود ناخد طرف القيد (عشان تعديل طرف القيد يمشي على دفعاته)
function paymentPartyId(p, byId) {
  if (p.entryId && byId.has(p.entryId)) return entryPartyId(byId.get(p.entryId), byId);
  return p.partyId || null;
}

// المدفوع على قيد معيّن (دفعات − استردادات مربوطة بيه)
function paidForEntry(payments, entryId) {
  return sumKurush(payments.filter((p) => p.entryId === entryId), signedPayment);
}

// حالة الدفع للمصروف: paid / partial / credit — المرتجعات والخصومات بتقلل المطلوب
function entryPayStatus(e, data) {
  if (e.type !== 'expense') return null;
  const reds = data.entries.filter((x) => x.linkedEntryId === e.id);
  const due = e.total - sumKurush(reds, (x) => x.total);
  const paid = paidForEntry(data.payments || [], e.id) + sumKurush((data.payments || []).filter((p) => reds.some((r) => r.id === p.entryId)), signedPayment);
  if (paid <= 0 && due > 0) return 'credit';
  if (paid < due) return 'partial';
  return 'paid';
}

/* رصيد كل طرف = صافي قيوده − صافي دفعاته. موجب = مستحق له، سالب = مقدم عنده.
 * المفتاح null = بدون طرف (المفروض يفضل صفر لأنه بيتدفع كاش دايماً). */
function selectPartyBalances(data) {
  const byId = new Map(data.entries.map((e) => [e.id, e]));
  const rows = new Map();
  const row = (pid) => {
    const k = pid || null;
    if (!rows.has(k)) rows.set(k, { partyId: k, net: 0, gross: 0, paid: 0, lastDate: '' });
    return rows.get(k);
  };
  data.entries.forEach((e) => {
    const r = row(entryPartyId(e, byId));
    r.net += signedTotal(e);
    if (e.type === 'expense') r.gross += e.total;
    if (e.date > r.lastDate) r.lastDate = e.date;
  });
  (data.payments || []).forEach((p) => {
    const r = row(paymentPartyId(p, byId));
    r.paid += signedPayment(p);
    if (p.date > r.lastDate) r.lastDate = p.date;
  });
  return [...rows.values()].map((r) => ({ ...r, balance: r.net - r.paid }));
}

function selectPayables(data) {
  const rows = selectPartyBalances(data);
  const paid = sumKurush(data.payments || [], signedPayment);
  const payables = rows.reduce((s, r) => s + (r.balance > 0 ? r.balance : 0), 0);
  const advances = rows.reduce((s, r) => s + (r.balance < 0 ? -r.balance : 0), 0);
  const net = selectTotals(data.entries, data.settings).net;
  // معادلة التحقق: الصافي = المدفوع فعلياً + المستحقات − المقدمات
  const diff = net - (paid + payables - advances);
  return { rows, paid, payables, advances, net, diff, ok: diff === 0 };
}

// كشف حساب طرف: القيود والدفعات بالترتيب الزمني برصيد متحرك
function selectStatement(data, partyId) {
  const byId = new Map(data.entries.map((e) => [e.id, e]));
  const lines = [];
  data.entries.forEach((e) => {
    if (entryPartyId(e, byId) !== partyId) return;
    lines.push({ id: e.id, date: e.date, createdAt: e.createdAt || 0, kind: e.type, text: e.item, debit: e.type === 'expense' ? e.total : 0, credit: e.type === 'expense' ? 0 : e.total });
  });
  (data.payments || []).forEach((p) => {
    if (paymentPartyId(p, byId) !== partyId) return;
    lines.push({ id: p.id, date: p.date, createdAt: (p.createdAt || 0) + 0.5, kind: p.kind, method: p.method, text: p.note || '', debit: p.kind === 'refund' ? p.amount : 0, credit: p.kind === 'refund' ? 0 : p.amount, payment: true });
  });
  lines.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  let bal = 0;
  return lines.map((l) => { bal += l.debit - l.credit; return { ...l, balance: bal }; });
}

/* بعد تعديل قيد: القيد بلا طرف يفضل مدفوع بالكامل كاش؛ والقيد اللي كان مدفوع بالكامل يتعدّل مبلغ دفعته.
 * غير كده الدفعات متتغيرش (الجزئي والآجل يتسددوا من صفحة المستحقات). */
function syncEntryPayments(d, e) {
  const pays = d.payments || [];
  if (e.type !== 'expense') return pays;
  const old = d.entries.find((x) => x.id === e.id);
  const mine = pays.filter((p) => p.entryId === e.id && p.kind === 'payment');
  const reds = sumKurush(d.entries.filter((x) => x.linkedEntryId === e.id), (x) => x.total);
  const paidBefore = sumKurush(mine, (p) => p.amount);
  const wasFull = old && paidBefore >= old.total - reds;
  if (!e.partyId || (wasFull && mine.length <= 1)) {
    const amount = Math.max(0, e.total - reds);
    const rest = pays.filter((p) => !(p.entryId === e.id && p.kind === 'payment'));
    if (!amount) return rest;
    const keep = mine[0] || { id: uid('pm'), createdAt: e.createdAt || Date.now(), kind: 'payment', note: '', isDemo: false, method: 'cash' };
    return [...rest, { ...keep, entryId: e.id, partyId: e.partyId || null, date: keep.date || e.date, amount, method: e.partyId ? keep.method : 'cash' }];
  }
  return pays;
}

// --- التكلفة المتوقعة: دوال مشتقة لحظياً، مفيش حاجة منها بتتخزن ---
const roundPound = (k) => Math.round(k / 100) * 100;
function projectEntry(e, rate) {
  const r = Number(rate) || 0;
  if (r === 0) return { ...e };
  const f = 1 + r / 100;
  const hasUnit = e.unitPrice !== null && e.unitPrice !== undefined && e.quantity;
  if (hasUnit) {
    const unitPrice = roundPound(e.unitPrice * f);
    return { ...e, unitPrice, total: Math.round(Number(e.quantity) * unitPrice) };
  }
  return { ...e, total: roundPound(e.total * f) };
}
const projectEntries = (entries, rate) => entries.map((e) => projectEntry(e, rate));

// =============================================================================
// 7. المكوّنات المشتركة
// =============================================================================

/* Design Tokens — نسب التباين محسوبة بمعادلة WCAG 2.1 على ألوان Tailwind:
 * الوضع العادي:
 *   white على slate-900 (#0f172a)          = 17.85:1  (نص الصفحة)
 *   slate-300 على slate-900                = 12.02:1  (نص ثانوي على الخلفية الداكنة)
 *   amber-400 على slate-900                = 10.69:1  (نص عنبري فوق الداكن فقط)
 *   slate-900 على white                    = 17.85:1  (نص البطاقات)
 *   slate-600 على white                    =  7.58:1  (نص ثانوي داخل البطاقات)
 *   slate-900 على amber-500 (#f59e0b)      =  8.31:1  (الأزرار والشارات العنبرية)
 *   amber-800 على white                    =  7.09:1  (تنبيه عنبري داخل بطاقة بيضاء — بديل العنبري الفاتح الممنوع)
 *   amber-800 على amber-50                 =  6.84:1  (مربع الحقل غير المؤكد)
 *   emerald-700 على white                  =  5.48:1  (نجاح)
 *   red-700 على white / white على red-700  =  6.47:1  (خطر/تجاوز)
 *   slate-900 على slate-100                = 16.30:1  (أسطح داخلية)
 *   slate-300 على slate-950                = 13.59:1  (الشريط السفلي والقائمة الجانبية)
 * وضع الإضاءة العالية:
 *   slate-950 على white                    = 20.17:1
 *   slate-800 على white                    = 14.63:1  (نص ثانوي)
 *   slate-950 على amber-500                =  9.39:1
 *   حدود slate-900 على white               = 17.85:1  (≥ 3:1 للعناصر غير النصية)
 * ألوان الرسوم البيانية (على البطاقة البيضاء، كلها ≥ 3:1 ومُتحقَّق من تمييزها لعمى الألوان):
 *   #1d6fc9 مواد = 4.98:1، #c2410c عمالة = 5.18:1، #047857 نثريات = 5.48:1 */
const TOKENS = {
  normal: {
    page: 'bg-slate-900 text-white',
    pageMuted: 'text-slate-300',
    pageAccent: 'text-amber-400',
    card: 'bg-white text-slate-900 rounded-2xl shadow-lg',
    cardMuted: 'text-slate-600',
    divider: 'border-slate-200',
    inset: 'bg-slate-100 text-slate-900 rounded-xl',
    input: 'bg-white text-slate-900 border-2 border-slate-300 focus:border-slate-900 focus:outline-none rounded-xl',
    btnPrimary: 'bg-amber-500 text-slate-900 hover:bg-amber-400 active:bg-amber-600 shadow',
    btnSecondary: 'bg-slate-100 text-slate-900 border border-slate-300 hover:bg-slate-200',
    btnDark: 'bg-slate-900 text-white hover:bg-slate-800',
    btnDanger: 'bg-red-700 text-white hover:bg-red-800',
    btnGhostOnDark: 'text-slate-300 hover:bg-slate-800',
    chipOff: 'bg-white text-slate-900 border-2 border-slate-300',
    chipOn: 'bg-slate-900 text-white border-2 border-slate-900',
    warnText: 'text-amber-800',
    warnBox: 'bg-amber-50 text-amber-900 border-2 border-amber-500',
    okText: 'text-emerald-700',
    dangerText: 'text-red-700',
    dangerBox: 'bg-red-50 text-red-800 border-2 border-red-700',
    nav: 'bg-slate-950 text-slate-300',
    navBorder: 'border-slate-800',
    navActive: 'bg-amber-500 text-slate-900',
    badge: 'bg-slate-100 text-slate-900 border border-slate-300',
    accentBadge: 'bg-amber-500 text-slate-900',
    bigNum: 'font-bold',
    hero: 'bg-amber-500 text-slate-900 rounded-2xl shadow-lg',
    overlay: 'bg-slate-950/70',
  },
  hc: {
    page: 'bg-white text-slate-950',
    pageMuted: 'text-slate-800',
    pageAccent: 'text-slate-950',
    card: 'bg-white text-slate-950 rounded-2xl border-2 border-slate-900',
    cardMuted: 'text-slate-800',
    divider: 'border-slate-900',
    inset: 'bg-white text-slate-950 rounded-xl border-2 border-slate-900',
    input: 'bg-white text-slate-950 border-2 border-slate-900 focus:outline-none focus:ring-4 focus:ring-slate-950 rounded-xl',
    btnPrimary: 'bg-amber-500 text-slate-950 border-2 border-slate-900',
    btnSecondary: 'bg-white text-slate-950 border-2 border-slate-900',
    btnDark: 'bg-slate-950 text-white border-2 border-slate-950',
    btnDanger: 'bg-red-700 text-white border-2 border-slate-900',
    btnGhostOnDark: 'text-slate-950 border-2 border-slate-900',
    chipOff: 'bg-white text-slate-950 border-2 border-slate-900',
    chipOn: 'bg-slate-950 text-white border-2 border-slate-950',
    warnText: 'text-amber-900',
    warnBox: 'bg-white text-slate-950 border-4 border-amber-500',
    okText: 'text-emerald-800',
    dangerText: 'text-red-800',
    dangerBox: 'bg-white text-red-800 border-4 border-red-700',
    nav: 'bg-white text-slate-950',
    navBorder: 'border-slate-900 border-2',
    navActive: 'bg-amber-500 text-slate-950 border-2 border-slate-900',
    badge: 'bg-white text-slate-950 border-2 border-slate-900',
    accentBadge: 'bg-amber-500 text-slate-950 border-2 border-slate-900',
    bigNum: 'font-black',
    hero: 'bg-amber-500 text-slate-950 rounded-2xl border-2 border-slate-900',
    overlay: 'bg-slate-950',
  },
};
const CATEGORY_COLORS = { materials: '#1d6fc9', labor: '#c2410c', misc: '#047857' };
const NUM_SIZES = {
  // الإضاءة العالية: الأرقام الرئيسية أكبر بدرجة وأثقل
  normal: { hero: 'text-4xl', lg: 'text-2xl', md: 'text-xl', sm: 'text-lg' },
  hc: { hero: 'text-5xl', lg: 'text-3xl', md: 'text-2xl', sm: 'text-xl' },
};

const ThemeCtx = createContext(null);
const useTheme = () => useContext(ThemeCtx);
const cx = (...a) => a.filter(Boolean).join(' ');

function Card({ children, className = '', as: As = 'div', ...rest }) {
  const { t } = useTheme();
  return <As className={cx(t.card, 'p-4 min-w-0', className)} {...rest}>{children}</As>;
}

function Btn({ variant = 'secondary', size = 'md', icon: Icon, children, className = '', ...rest }) {
  const { t } = useTheme();
  const v = { primary: t.btnPrimary, secondary: t.btnSecondary, dark: t.btnDark, danger: t.btnDanger, ghost: t.btnGhostOnDark }[variant];
  const s = { sm: 'min-h-11 px-3 text-sm', md: 'min-h-11 px-4 text-base', lg: 'min-h-14 px-5 text-lg' }[size];
  return (
    <button type="button" className={cx('inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-colors disabled:opacity-60 disabled:cursor-not-allowed select-none', v, s, className)} {...rest}>
      {Icon && <Icon size={size === 'lg' ? 22 : 18} aria-hidden="true" />}
      {children}
    </button>
  );
}

function Chip({ active, children, className = '', flagged, ...rest }) {
  const { t } = useTheme();
  return (
    <button type="button" aria-pressed={!!active} className={cx('min-h-11 min-w-11 px-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1', active ? t.chipOn : t.chipOff, flagged && !active ? 'ring-2 ring-amber-500 ring-offset-1' : '', className)} {...rest}>
      {children}
    </button>
  );
}

function Badge({ children, accent, className = '' }) {
  const { t } = useTheme();
  return <span className={cx('inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold whitespace-nowrap', accent ? t.accentBadge : t.badge, className)}>{children}</span>;
}

function PhaseBadge({ phase, withName }) {
  if (!phase) return <Badge>{UNASSIGNED_LABEL}</Badge>;
  const p = getPhase(phase);
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge>{phase}{withName ? ` · ${p.short}` : ''}</Badge>
      {p.restriction && withName && <Badge accent>{p.restriction}</Badge>}
    </span>
  );
}
function CategoryBadge({ category }) {
  return (
    <Badge>
      <span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: CATEGORY_COLORS[category] }} />
      {CATEGORY_LABEL[category]}
    </Badge>
  );
}
// شارات الدفع والرصيد — ألوان بتباين ≥ 4.5:1 مع النص الأبيض
function PayStatusBadge({ status }) {
  if (!status) return null;
  const cls = status === 'paid' ? 'bg-emerald-700 text-white border-emerald-700' : status === 'partial' ? 'bg-amber-500 text-slate-900 border-amber-600' : 'bg-red-700 text-white border-red-700';
  return <span className={cx('inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold whitespace-nowrap border', cls)}>{PAY_STATUSES.find((x) => x.id === status)?.label}</span>;
}
function BalanceBadge({ balance, className = '' }) {
  const { fmt } = useTheme();
  const st = balance > 0 ? ['bg-red-700', tr('مستحق له')] : balance < 0 ? ['bg-blue-800', tr('مقدم عنده')] : ['bg-emerald-700', tr('خالص')];
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold whitespace-nowrap text-white', st[0], className)}>
      {st[1]}{balance !== 0 ? <span className="tabular-nums" dir="ltr">{fmt.money(Math.abs(balance))}</span> : null}
    </span>
  );
}
function TypeBadge({ type }) {
  if (type === 'expense') return null;
  return <Badge accent>{type === 'return' ? <RotateCcw size={12} aria-hidden="true" /> : <TrendingDown size={12} aria-hidden="true" />}{TYPE_LABEL[type]}</Badge>;
}

function Money({ k, className = '', signed }) {
  const { fmt } = useTheme();
  return <span className={cx('tabular-nums whitespace-nowrap', className)} dir="ltr">{fmt.money(k, { signed })}</span>;
}

function SectionTitle({ children, icon: Icon, action }) {
  const { t } = useTheme();
  return (
    <div className="flex items-center justify-between gap-2 mb-3 mt-1">
      <h2 className={cx('text-lg font-extrabold flex items-center gap-2', t.pageAccent === 'text-amber-400' ? 'text-white' : '')}>
        {Icon && <Icon size={20} className={t.pageAccent} aria-hidden="true" />}{children}
      </h2>
      {action}
    </div>
  );
}

function StatCard({ label, k, hint, hero, icon: Icon, sub }) {
  const { t, sizes } = useTheme();
  if (hero) {
    return (
      <div className={cx(t.hero, 'p-5 min-w-0')}>
        <div className="flex items-center gap-2 text-base font-bold">{Icon && <Icon size={22} aria-hidden="true" />}{label}</div>
        <div className={cx(sizes.hero, t.bigNum, 'mt-2 tabular-nums break-words')} dir="ltr" style={{ textAlign: isEN() ? 'left' : 'right' }}><Money k={k} /></div>
        {hint && <div className="mt-1 text-sm font-semibold">{hint}</div>}
        {sub}
      </div>
    );
  }
  return (
    <Card>
      <div className={cx('flex items-center gap-2 text-sm font-bold', t.cardMuted)}>{Icon && <Icon size={18} aria-hidden="true" />}{label}</div>
      <div className={cx(sizes.md, t.bigNum, 'mt-1 tabular-nums')} style={{ textAlign: 'start' }}><Money k={k} /></div>
      {hint && <div className={cx('mt-1 text-xs font-semibold', t.cardMuted)}>{hint}</div>}
    </Card>
  );
}

function EmptyState({ icon: Icon = FileText, title, text, actionLabel = tr("أضف أول قيد"), onAction }) {
  const { t } = useTheme();
  return (
    <Card className="text-center py-10">
      <div className={cx('mx-auto w-16 h-16 rounded-full flex items-center justify-center mb-3', t.inset)}><Icon size={30} aria-hidden="true" /></div>
      <div className="text-lg font-extrabold">{title}</div>
      {text && <p className={cx('mt-1 text-sm', t.cardMuted)}>{text}</p>}
      {onAction && <Btn variant="primary" icon={Plus} className="mt-4" onClick={onAction}>{actionLabel}</Btn>}
    </Card>
  );
}

function Modal({ open, onClose, title, children, footer, wide }) {
  const { t } = useTheme();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose && onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className={cx('fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden', t.overlay)} role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={cx(t.card, 'w-full max-h-screen overflow-y-auto rounded-b-none sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')} onClick={(e) => e.stopPropagation()}>
        <div className={cx('sticky top-0 z-10 flex items-center justify-between gap-2 p-4 border-b', t.divider, 'bg-white')}>
          <h3 className="text-lg font-extrabold">{title}</h3>
          <button type="button" onClick={onClose} className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center', t.btnSecondary)} aria-label={tr("إغلاق")}><X size={20} /></button>
        </div>
        <div className="p-4">{children}</div>
        {footer && <div className={cx('sticky bottom-0 p-4 border-t flex flex-wrap gap-2 justify-end bg-white', t.divider)}>{footer}</div>}
      </div>
    </div>
  );
}

function ConfirmDialog({ open, title, message, confirmLabel = tr("تأكيد"), danger, onConfirm, onCancel, children, confirmDisabled }) {
  return (
    <Modal open={open} onClose={onCancel} title={title} footer={(
      <>
        <Btn onClick={onCancel}>{tr("إلغاء")}</Btn>
        <Btn variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={confirmDisabled} icon={danger ? Trash2 : Check}>{confirmLabel}</Btn>
      </>
    )}>
      {message && <p className="text-base leading-relaxed">{message}</p>}
      {children}
    </Modal>
  );
}

function Field({ label, children, flag, hint, className = '' }) {
  const { t } = useTheme();
  return (
    <label className={cx('block min-w-0', className)}>
      <span className="flex items-center gap-2 text-sm font-bold mb-1">
        {label}
        {flag && <Badge accent><AlertTriangle size={12} aria-hidden="true" />{tr("غير مؤكد")}</Badge>}
      </span>
      {children}
      {hint && <span className={cx('block text-xs mt-1', flag ? t.warnText : t.cardMuted)}>{hint}</span>}
    </label>
  );
}

function TextInput({ className = '', flag, ...rest }) {
  const { t } = useTheme();
  return <input className={cx(t.input, 'w-full min-h-11 px-3 text-base', flag ? 'border-amber-500 bg-amber-50' : '', className)} {...rest} />;
}
function Select({ className = '', children, flag, ...rest }) {
  const { t } = useTheme();
  return <select className={cx(t.input, 'w-full min-h-11 px-3 text-base', flag ? 'border-amber-500 bg-amber-50' : '', className)} {...rest}>{children}</select>;
}

// إدخال مبلغ بالجنيه وتخزينه بالقروش
function MoneyInput({ k, onChange, flag, placeholder = '0', ...rest }) {
  const [text, setText] = useState(k === null || k === undefined ? '' : String(fromKurush(k)));
  const lastK = useRef(k);
  useEffect(() => {
    if (k !== lastK.current) { setText(k === null || k === undefined ? '' : String(fromKurush(k))); lastK.current = k; }
  }, [k]);
  return (
    <TextInput
      inputMode="decimal" dir="ltr" flag={flag} placeholder={placeholder} value={text}
      onChange={(e) => {
        const raw = normalizeText(e.target.value).replace(/[^\d.]/g, '');
        setText(raw);
        const v = raw === '' ? null : toKurush(raw);
        lastK.current = v; onChange(v);
      }}
      {...rest}
    />
  );
}
function NumberInput({ value, onChange, flag, ...rest }) {
  const [text, setText] = useState(value === null || value === undefined ? '' : String(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) { setText(value === null || value === undefined ? '' : String(value)); last.current = value; }
  }, [value]);
  return (
    <TextInput
      inputMode="decimal" dir="ltr" flag={flag} value={text}
      onChange={(e) => {
        const raw = normalizeText(e.target.value).replace(/[^\d.]/g, '');
        setText(raw);
        const v = raw === '' ? null : parseFloat(raw);
        last.current = v; onChange(Number.isFinite(v) ? v : null);
      }}
      {...rest}
    />
  );
}

function Segmented({ options, value, onChange, flagged, suggestions = [], allowNone, noneLabel = tr("بدون") }) {
  return (
    <div className="flex flex-wrap gap-2" role="group">
      {options.map((o) => (
        <Chip key={o.id} active={value === o.id} flagged={flagged} onClick={() => onChange(o.id)} title={o.title || o.label}>
          {o.label}
          {suggestions.includes(o.id) && value !== o.id && <span className="text-xs font-black">{tr("؟")}</span>}
        </Chip>
      ))}
      {allowNone && <Chip active={!value} onClick={() => onChange(null)}>{noneLabel}</Chip>}
    </div>
  );
}

function PhaseButtons({ value, onChange, flagged, suggestions = [] }) {
  const opts = PHASES.map((p) => ({ id: p.id, label: p.id, title: `${p.name}${p.restriction ? ` — ${p.restriction}` : ''}` }));
  return (
    <div>
      <Segmented options={opts} value={value} onChange={onChange} flagged={flagged} suggestions={suggestions} allowNone noneLabel={UNASSIGNED_LABEL} />
      <PhaseHint value={value} suggestions={suggestions} />
    </div>
  );
}
function PhaseHint({ value, suggestions }) {
  const { t } = useTheme();
  const p = value ? getPhase(value) : null;
  return (
    <div className={cx('text-xs mt-1 font-semibold', t.cardMuted)}>
      {p ? <>{p.name}{p.restriction && <> — <span className="font-black">{p.restriction}</span></>}</> : (suggestions.length ? `${tr("اقتراح")}: ${suggestions.map((s) => `${s} ${getPhase(s).short}`).join(isEN() ? ' or ' : ' أو ')}` : tr("القيد سيظهر في بند \"غير مُخصَّص\""))}
    </div>
  );
}

function ProgressBar({ pct, status }) {
  // أخضر حتى 80%، عنبري 80–100%، أحمر عند التجاوز
  const color = status === 'over' ? 'bg-red-700' : status === 'warn' ? 'bg-amber-500' : 'bg-emerald-700';
  const w = Math.max(0, Math.min(100, pct || 0));
  return (
    <div className="w-full h-4 rounded-full bg-slate-200 border border-slate-400 overflow-hidden" role="progressbar" aria-valuenow={Math.round(pct || 0)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full', color)} style={{ width: `${w}%` }} />
    </div>
  );
}

// زرار تبديل اللغة — يعرض اسم اللغة التانية
function LangToggle({ wide, compact }) {
  const { t, lang, setLang } = useTheme();
  const next = lang === 'en' ? 'ar' : 'en';
  return (
    <button type="button" onClick={() => setLang(next)} lang={next}
      className={cx('min-h-11 min-w-11 px-3 rounded-xl flex items-center justify-center gap-1 font-bold text-sm shrink-0 border-2 border-current', wide ? 'w-full' : '')}
      aria-label={next === 'en' ? 'Switch to English' : 'التحويل للعربية'}>
      {!compact && <Globe size={16} aria-hidden="true" />}{compact ? (next === 'en' ? 'EN' : 'ع') : (next === 'en' ? 'English' : 'عربي')}
    </button>
  );
}

function FlagList({ flags }) {
  const { t } = useTheme();
  const list = Object.entries(flags || {});
  if (!list.length) return null;
  return (
    <ul className={cx('rounded-xl p-3 text-sm font-bold space-y-1', t.warnBox)}>
      {list.map(([k, v]) => <li key={k} className="flex items-start gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />{tr(v)}</li>)}
    </ul>
  );
}

function UndoToast({ toast, onUndo, onClose }) {
  const { t } = useTheme();
  const [left, setLeft] = useState(5);
  useEffect(() => {
    if (!toast) return undefined;
    setLeft(5);
    const iv = setInterval(() => setLeft((s) => s - 1), 1000);
    const to = setTimeout(onClose, 5000);
    return () => { clearInterval(iv); clearTimeout(to); };
  }, [toast]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!toast) return null;
  return (
    <div className="fixed inset-x-0 bottom-24 lg:bottom-6 z-40 flex justify-center px-3 print:hidden" role="status" aria-live="polite">
      <div className={cx('flex items-center gap-3 rounded-2xl px-4 py-2 max-w-md w-full', t.btnDark, 'shadow-xl')}>
        <CheckCircle2 size={20} className="text-emerald-400 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-sm font-bold min-w-0">{tr(toast.message)}</span>
        {toast.undo && <button type="button" onClick={onUndo} className="min-h-11 px-3 rounded-xl bg-amber-500 text-slate-900 font-black flex items-center gap-1"><Undo2 size={18} aria-hidden="true" />{tr("تراجع")} ({left})</button>}
      </div>
    </div>
  );
}

// --- التعرّف على الصوت (Web Speech API, ar-EG) ---
const SPEECH_ERRORS = {
  'not-allowed': 'تم رفض إذن الميكروفون. افتح إعدادات المتصفح واسمح للموقع باستخدام الميكروفون.',
  'service-not-allowed': 'خدمة التعرّف على الصوت غير مسموحة في هذا المتصفح. استخدم ميكروفون لوحة مفاتيح الموبايل.',
  'no-speech': 'لم نسمع أي صوت. قرّب الموبايل من فمك واضغط الميكروفون مرة أخرى.',
  network: 'التعرّف على الصوت يحتاج اتصال إنترنت. اكتب القيد يدوياً أو استخدم ميكروفون لوحة المفاتيح.',
  'audio-capture': 'لا يوجد ميكروفون متاح على هذا الجهاز.',
  'language-not-supported': 'اللغة العربية (مصر) غير مدعومة في هذا المتصفح.',
};
function useSpeech(onFinal) {
  const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef(null);
  const cb = useRef(onFinal);
  cb.current = onFinal;
  const stop = useCallback(() => { try { recRef.current && recRef.current.stop(); } catch (e) { /* تجاهل */ } }, []);
  const start = useCallback(() => {
    if (!SR) return;
    setError('');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setError(SPEECH_ERRORS.network); return; }
    try {
      const rec = new SR();
      rec.lang = 'ar-EG';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        let fin = ''; let int = '';
        for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
          const r = ev.results[i];
          if (r.isFinal) fin += r[0].transcript; else int += r[0].transcript;
        }
        setInterim(int);
        if (fin.trim()) cb.current(fin.trim());
      };
      rec.onerror = (ev) => { if (ev.error !== 'aborted') setError(SPEECH_ERRORS[ev.error] || tr("حدث خطأ في التعرّف على الصوت. حاول مرة أخرى.")); };
      rec.onend = () => { setListening(false); setInterim(''); };
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch (e) {
      setError(tr("تعذّر تشغيل الميكروفون. حاول مرة أخرى."));
      setListening(false);
    }
  }, [SR]);
  useEffect(() => () => stop(), [stop]);
  return { supported: !!SR, listening, interim, error, start, stop, clearError: () => setError('') };
}

// --- اختيار الطرف (موجود / جديد) ---
function PartyPicker({ value, onChange, parties, allowNone = true, flag }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState('supplier');
  return (
    <div className="space-y-2">
      <Select value={value || ''} flag={flag} onChange={(e) => { if (e.target.value === '__new') setAdding(true); else onChange({ partyId: e.target.value || null }); }}>
        {allowNone && <option value="">— {tr("بدون طرف")} —</option>}
        {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({PARTY_KIND_LABEL[p.kind]})</option>)}
        <option value="__new">+ {tr("طرف جديد…")}</option>
      </Select>
      {adding && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <TextInput placeholder={tr("اسم الطرف")} value={name} onChange={(e) => setName(e.target.value)} className="sm:col-span-1" />
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            {PARTY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </Select>
          <div className="flex gap-2">
            <Btn variant="dark" size="sm" disabled={!name.trim()} onClick={() => { onChange({ newParty: { name: name.trim(), kind } }); setAdding(false); setName(''); }}>{tr("إضافة")}</Btn>
            <Btn size="sm" onClick={() => setAdding(false)}>{tr("إلغاء")}</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

// --- بطاقة مرشح للربط (مرتجع/خصم) ---
function LinkCandidate({ c, selected, auto, onSelect, partyName }) {
  const { t, fmt } = useTheme();
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected} className={cx('w-full text-start rounded-xl p-3 min-h-11 border-2', selected ? 'border-slate-900 bg-slate-100' : 'border-slate-300 bg-white')}>
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <span className="font-extrabold flex items-center gap-2">
          <span className={cx('w-5 h-5 rounded-full border-2 border-slate-900 flex items-center justify-center', selected ? 'bg-slate-900' : '')}>{selected && <Check size={12} className="text-white" />}</span>
          {c.item}
        </span>
        {auto && <Badge accent>{tr("اختيار تلقائي")}</Badge>}
      </div>
      <div className={cx('mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-sm', t.cardMuted)}>
        <span><Calendar size={13} className="inline me-1" aria-hidden="true" />{fmt.date(c.date)}</span>
        <span>{fmt.num(c.quantity)} {tr(c.unit)} × <Money k={c.unitPrice} /></span>
        <span>{tr("الرصيد")}: {c.balanceQty !== undefined ? `${fmt.num(c.balanceQty)} ${tr(c.unit)}` : ''} · <Money k={c.balanceValue} /></span>
        <span><User size={13} className="inline me-1" aria-hidden="true" />{partyName || tr("بدون مورد")}</span>
      </div>
    </button>
  );
}

// يحوّل قيد المصروف إلى مرشح ربط
function toCandidate(entries, e, reqQty, reqUnit) {
  const bal = entryBalance(entries, e);
  return { entryId: e.id, date: e.date, quantity: e.quantity, unit: e.unit, unitPrice: e.unitPrice, total: e.total, partyId: e.partyId, item: e.item, balanceQty: bal.qty, balanceValue: bal.value, qtyInEntryUnit: reqQty !== null && reqQty !== undefined ? convertQty(reqQty, reqUnit || e.unit, e.unit) : null };
}

// مسودة مرتجع/خصم مربوطة بقيد محدد (من زر "مرتجع/خصم" في السجل)
function makeReductionDraft(entry, entries, type = 'return') {
  const d = {
    rawText: '', type, item: entry.item, quantity: null, unit: entry.unit, unitPrice: null, total: null,
    category: entry.category, phase: entry.phase, partyId: entry.partyId, partyName: null, partyIsNew: false,
    notes: '', date: todayISO(), flags: {}, suggestions: {}, amountAlt: null,
    link: { request: { quantity: null, unit: entry.unit, amount: null }, candidates: [toCandidate(entries, entry)], selectedId: entry.id, overflow: false, split: null, blocked: false },
  };
  return applyLinkSelection(d, entry.id, entries);
}

const cloneDraft = (d) => JSON.parse(JSON.stringify(d));

/* بطاقة التأكيد الذكية: النص الأصلي، العملية الحسابية، الفئة والمرحلة كأزرار،
 * التاريخ، الطرف، القيد المرتبط، خانة الخصم الفوري، وزرّا "اعتماد" و"تعديل". */
function ConfirmCard({ draft, data, onChange, onApprove, onDiscard, index, total: count }) {
  const { t, fmt } = useTheme();
  const [editing, setEditing] = useState(false);
  const [manualPick, setManualPick] = useState(false);
  const entries = data.entries;
  const partyById = useMemo(() => new Map(data.parties.map((p) => [p.id, p])), [data.parties]);
  const isRed = draft.type === 'return' || draft.type === 'discount';
  const isPay = draft.type === 'payment';
  const flags = draft.flags || {};

  const update = (fn) => { const d = cloneDraft(draft); fn(d); onChange(d); };
  const setQtyPrice = (q, p) => update((d) => {
    d.quantity = q; d.unitPrice = p;
    if (q !== null && p !== null) d.total = Math.round(q * p);
    delete d.flags.quantity; delete d.flags.amount; d.amountAlt = null;
  });
  const relink = (id, mutateReq, mutateDraft) => update((d) => {
    if (mutateDraft) mutateDraft(d);
    if (!d.link) d.link = { request: { quantity: d.quantity, unit: d.unit, amount: d.total }, candidates: [], selectedId: null };
    if (mutateReq) mutateReq(d.link.request);
    const e = entries.find((x) => x.id === id);
    if (e && !d.link.candidates.some((c) => c.entryId === id)) d.link.candidates.push(toCandidate(entries, e, d.link.request.quantity, d.link.request.unit));
    // إعادة حساب أرصدة المرشحين والتقسيم عند تغيير الكمية
    d.link.candidates = d.link.candidates.map((c) => {
      const ce = entries.find((x) => x.id === c.entryId);
      return ce ? toCandidate(entries, ce, d.link.request.quantity, d.link.request.unit) : c;
    });
    recomputeSplit(d);
    delete d.flags.link;
    applyLinkSelection(d, id, entries);
    if (d.link.overflow && d.link.split) d.flags.link = d.link.splitShort ? tr("الكمية أكبر من مجموع الأرصدة المتاحة") : tr("الكمية تتجاوز رصيد أي فاتورة منفردة — يمكن تقسيم المرتجع");
  });

  const linked = draft.link && draft.link.selectedId ? entries.find((e) => e.id === draft.link.selectedId) : null;
  const autoId = draft.link ? draft.link.autoId : null;
  const expenseOptions = useMemo(() => entries.filter((e) => e.type === 'expense' && entryBalance(entries, e).value > 0).sort(sortNewestFirst), [entries]);
  const splitTotal = draft.link && draft.link.split ? draft.link.split.reduce((s, x) => s + x.value, 0) : 0;
  // المرتجع/الخصم على قيد مدفوع لطرف: لازم نسأل استرداد نقدي ولا رصيد عند المورد
  const linkedPartyId = linked ? linked.partyId || null : null;
  const linkedPaid = linked ? paidForEntry(data.payments || [], linked.id) : 0;
  const askRefund = isRed && !!linkedPartyId && linkedPaid > 0;
  const blockers = [...draftBlockers(draft), ...(askRefund && !draft.refundMode ? ['اختر: استرداد نقدي أو رصيد عند المورد'] : [])];
  const hasParty = !!(draft.partyId || (draft.partyName && draft.createParty));

  return (
    <Card className={cx('space-y-4', Object.keys(flags).length ? 'ring-4 ring-amber-500' : '')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {count > 1 && <Badge>{tr("سطر")} {fmt.num(index + 1)} {tr("من")} {fmt.num(count)}</Badge>}
            <TypeBadge type={draft.type} />
            {draft.type === 'expense' && <Badge>{tr("مصروف")}</Badge>}
            {isPay && <Badge accent><Wallet size={12} aria-hidden="true" />{tr(draft.payKind === 'advance' ? 'دفعة مقدمة' : 'سداد')}</Badge>}
            {draft.type === 'expense' && draft.payStatus && draft.payStatus !== 'paid' && <PayStatusBadge status={draft.payStatus} />}
          </div>
          {draft.rawText && <p className={cx('text-sm break-words', t.cardMuted)}>«{draft.rawText}»</p>}
        </div>
        {onDiscard && <button type="button" onClick={onDiscard} className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center shrink-0', t.btnSecondary)} aria-label={tr("تجاهل هذا السطر")}><X size={20} /></button>}
      </div>

      {isPay ? (
        <div className={cx('p-3 space-y-1', t.inset)}>
          <div className="text-sm font-bold">{tr(draft.payKind === 'advance' ? 'دفعة مقدمة بلا مصروف — بتتخصم من حساب الطرف' : 'سداد مستحقات لطرف')}</div>
          <Field label={tr("المبلغ (ج.م)")} flag={!draft.total}><MoneyInput k={draft.total} onChange={(v) => update((d) => { d.total = v; delete d.flags.total; })} /></Field>
        </div>
      ) : (
      <div className={cx('p-3', t.inset)}>
        <div className="text-base font-extrabold break-words">{draft.item || <span className={t.warnText}>{tr("صنف غير محدد")}</span>}</div>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <Calculator size={18} aria-hidden="true" />
          <span className={cx('text-xl tabular-nums', t.bigNum)} dir="ltr">
            {draft.useSplit && draft.link?.split
              ? draft.link.split.map((s) => `${fmt.num(s.quantity)} × ${fmt.money(entries.find((e) => e.id === s.entryId)?.unitPrice, { currency: false })}`).join(' + ') + ` = ${fmt.money(splitTotal, { currency: false })}`
              : (draft.total !== null && draft.total !== undefined ? formatCalc(draft.quantity, draft.unitPrice, draft.total, fmt.numerals) : tr("؟"))}
          </span>
          <span className="text-sm font-bold">{tr("ج.م")} {draft.unit && draft.quantity ? `· ${fmt.num(draft.quantity)} ${tr(draft.unit)}` : ''}</span>
        </div>
        {draft.notes && <div className={cx('text-sm mt-1', t.cardMuted)}>{tr("ملاحظة")}: {tr(draft.notes)}</div>}
      </div>
      )}

      <FlagList flags={flags} />

      {draft.amountAlt && (
        <div className="space-y-2">
          <div className="text-sm font-bold">{tr("المبلغ المذكور يعني")}:</div>
          <div className="flex flex-wrap gap-2">
            <Chip active onClick={() => update((d) => { delete d.flags.amount; d.amountAlt = null; })}>{tr("الإجمالي")} = <Money k={draft.total} /></Chip>
            <Chip flagged onClick={() => update((d) => { d.unitPrice = d.amountAlt.unitPrice; d.total = d.amountAlt.total; d.amountAlt = null; delete d.flags.amount; })}>{tr("سعر الوحدة ← إجمالي")} <Money k={draft.amountAlt.total} /></Chip>
          </div>
        </div>
      )}
      {draft.suggestions?.total?.length > 0 && draft.flags.total && (
        <div className="flex flex-wrap gap-2">
          {draft.suggestions.total.map((v) => <Chip key={v} flagged onClick={() => update((d) => { d.total = v; d.unitPrice = d.quantity ? Math.round(v / d.quantity) : v; delete d.flags.total; })}>{tr("الإجمالي")} <Money k={v} /></Chip>)}
        </div>
      )}

      {isRed && (
        <div className="space-y-2">
          <div className="text-sm font-bold flex items-center gap-2"><Link2 size={16} aria-hidden="true" />{tr("القيد المرتبط (يرث الفئة والمرحلة")})</div>
          <Segmented options={[{ id: 'return', label: tr("مرتجع") }, { id: 'discount', label: tr("خصم") }]} value={draft.type} onChange={(v) => update((d) => { d.type = v; if (d.link) { d.link.request.quantity = v === 'return' ? d.link.request.quantity : null; } if (d.link?.selectedId) applyLinkSelection(d, d.link.selectedId, entries); })} />
          <div className="grid grid-cols-2 gap-2">
            {draft.type === 'return' && (
              <Field label={`${tr("الكمية المرتجعة")}${linked ? ` (${tr(linked.unit)})` : ''}`} flag={!draft.quantity}>
                <NumberInput value={draft.quantity} onChange={(q) => relink(draft.link?.selectedId, (r) => { r.quantity = q; r.unit = linked ? linked.unit : r.unit; r.amount = null; })} />
              </Field>
            )}
            {(draft.type === 'discount' || !draft.quantity) && (
              <Field label={tr("القيمة (ج.م)")} flag={!draft.total}>
                <MoneyInput k={draft.total} onChange={(v) => relink(draft.link?.selectedId, (r) => { r.amount = v; if (draft.type === 'return' && !r.quantity) r.quantity = null; })} />
              </Field>
            )}
          </div>
          {draft.link?.candidates?.length > 0 && (
            <div className="space-y-2">
              {draft.link.candidates.length > 1 && <div className={cx('text-xs font-bold', t.cardMuted)}>{fmt.num(draft.link.candidates.length)} {tr("فواتير مرشحة — المعلَّمة اختيار تلقائي ويمكن تغييرها بلمسة")}</div>}
              {draft.link.candidates.map((c) => (
                <LinkCandidate key={c.entryId} c={c} selected={!draft.useSplit && draft.link.selectedId === c.entryId} auto={c.entryId === autoId} partyName={partyById.get(c.partyId)?.name} onSelect={() => relink(c.entryId, null, (d) => { d.useSplit = false; })} />
              ))}
            </div>
          )}
          {draft.link?.overflow && draft.link.split && draft.link.split.length > 1 && (
            <div className={cx('rounded-xl p-3 space-y-2', t.warnBox)}>
              <div className="font-extrabold flex items-center gap-2"><Scissors size={16} aria-hidden="true" />{tr("تقسيم المرتجع على أكثر من فاتورة")}</div>
              {draft.link.split.map((s) => { const e = entries.find((x) => x.id === s.entryId); return (
                <div key={s.entryId} className="text-sm font-bold flex flex-wrap justify-between gap-2">
                  <span>{fmt.num(s.quantity)} {tr(e?.unit)} {tr("من فاتورة")} {fmt.date(e?.date)}</span><Money k={s.value} />
                </div>
              ); })}
              {draft.link.splitShort > 0 && <div className="text-sm font-black text-red-800">{tr("ينقص")} {fmt.num(draft.link.splitShort)} — {tr("لا يوجد رصيد كافٍ")}</div>}
              <Btn size="sm" variant={draft.useSplit ? 'dark' : 'primary'} icon={draft.useSplit ? Check : Scissors} onClick={() => update((d) => { d.useSplit = !d.useSplit; if (d.useSplit) d.total = splitTotal; })}>
                {draft.useSplit ? tr("التقسيم مُفعَّل") : tr("تقسيم المرتجع")}
              </Btn>
            </div>
          )}
          {(!draft.link?.candidates?.length || manualPick) ? (
            <Field label={tr("اختيار القيد يدوياً")} flag={!draft.link?.selectedId}>
              <Select value={draft.link?.selectedId || ''} flag={!draft.link?.selectedId} onChange={(e) => { if (e.target.value) relink(e.target.value); }}>
                <option value="">— {tr("اختر قيد مصروف")} —</option>
                {expenseOptions.map((e) => <option key={e.id} value={e.id}>{formatDateShort(e.date, fmt.numerals)} · {e.item} · {fmt.money(e.total)}</option>)}
              </Select>
            </Field>
          ) : (
            <button type="button" className={cx('text-sm font-bold underline min-h-11', t.cardMuted)} onClick={() => setManualPick(true)}>{tr("اختيار قيد آخر من كل القيود")}</button>
          )}
        </div>
      )}

      {!isRed && !isPay && (
        <>
          <Field label={tr("الفئة")} flag={!!flags.category}>
            <Segmented options={CATEGORIES} value={draft.category} flagged={!!flags.category} onChange={(v) => update((d) => { d.category = v; delete d.flags.category; if (v === 'misc' && !d.phase) delete d.flags.phase; })} />
          </Field>
          <Field label={tr("المرحلة")} flag={!!flags.phase}>
            <PhaseButtons value={draft.phase} flagged={!!flags.phase} suggestions={draft.suggestions?.phase || []} onChange={(v) => update((d) => { d.phase = v; delete d.flags.phase; })} />
          </Field>
        </>
      )}
      {isRed && linked && (
        <div className="flex flex-wrap gap-2 items-center text-sm font-bold">{tr("موروث من القيد")}: <CategoryBadge category={linked.category} /> <PhaseBadge phase={linked.phase} withName /></div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={isPay ? tr("تاريخ الدفع") : tr("تاريخ الصرف")}>
          <TextInput type="date" value={draft.date} max="2100-12-31" onChange={(e) => update((d) => { d.date = e.target.value; })} />
        </Field>
        <Field label={tr("الطرف")} flag={!!flags.party}>
          {draft.partyIsNew && draft.partyName && !draft.createParty ? (
            <div className={cx('rounded-xl p-2 space-y-2', t.warnBox)}>
              <div className="text-sm font-extrabold">{tr("طرف جديد")}: {draft.partyName}</div>
              <div className="flex flex-wrap gap-1">
                {PARTY_KINDS.map((k) => <Chip key={k.id} onClick={() => update((d) => { d.createParty = true; d.newPartyKind = k.id; delete d.flags.party; })}>{tr("إنشاء")} {k.label}</Chip>)}
                <Chip onClick={() => update((d) => { d.partyName = null; d.partyIsNew = false; delete d.flags.party; })}>{tr("تجاهل")}</Chip>
              </div>
            </div>
          ) : draft.partyIsNew && draft.createParty ? (
            <div className="flex items-center gap-2 flex-wrap"><Badge accent>{tr("جديد")}</Badge><span className="font-bold">{draft.partyName}</span><span className={cx('text-sm', t.cardMuted)}>({PARTY_KIND_LABEL[draft.newPartyKind]})</span>
              <button type="button" className="underline text-sm min-h-11" onClick={() => update((d) => { d.createParty = false; d.flags.party = tr("طرف جديد — يحتاج تأكيد"); })}>{tr("تغيير")}</button>
            </div>
          ) : (
            <PartyPicker value={draft.partyId} parties={data.parties} onChange={({ partyId, newParty }) => update((d) => {
              if (newParty) { d.partyId = null; d.partyName = newParty.name; d.partyIsNew = true; d.createParty = true; d.newPartyKind = newParty.kind; } else { d.partyId = partyId; d.partyName = null; d.partyIsNew = false; }
              delete d.flags.party;
            })} />
          )}
        </Field>
      </div>

      {draft.type === 'expense' && (
        <div className={cx('p-3 space-y-3', t.inset)}>
          <Field label={tr("حالة الدفع")} flag={!!flags.payment}>
            <Segmented options={PAY_STATUSES} value={draft.payStatus || 'paid'} flagged={!!flags.payment} onChange={(v) => update((d) => {
              d.payStatus = v; delete d.flags.payment;
              if (v === 'paid') d.paid = d.total; else if (v === 'credit') d.paid = 0; else if (!d.paid || d.paid >= (d.total || 0)) d.paid = null;
            })} />
          </Field>
          {draft.payStatus === 'partial' && (
            <Field label={tr("المدفوع (ج.م)")} flag={!draft.paid} hint={draft.total ? `${tr("المتبقي")}: ${fmt.money(Math.max(0, (draft.total || 0) - (draft.instantDiscount || 0) - (draft.paid || 0)))}` : null}>
              <MoneyInput k={draft.paid} onChange={(v) => update((d) => { d.paid = v; })} />
            </Field>
          )}
          {draft.payStatus !== 'credit' && hasParty && (
            <Field label={tr("طريقة الدفع")}><Segmented options={PAY_METHODS} value={draft.method || 'cash'} onChange={(v) => update((d) => { d.method = v; })} /></Field>
          )}
          {!hasParty && <p className={cx('text-xs font-bold', t.cardMuted)}>{tr("القيد بلا طرف بيتسجّل مدفوع بالكامل كاش")}</p>}
        </div>
      )}
      {isPay && (
        <Field label={tr("طريقة الدفع")}><Segmented options={PAY_METHODS} value={draft.method || 'cash'} onChange={(v) => update((d) => { d.method = v; })} /></Field>
      )}
      {isRed && linked && (
        askRefund ? (
          <Field label={tr("القيد مدفوع — الفلوس دي")} flag={!draft.refundMode}>
            <Segmented options={REFUND_MODES} value={draft.refundMode} flagged={!draft.refundMode} onChange={(v) => update((d) => { d.refundMode = v; })} />
          </Field>
        ) : (
          <p className={cx('text-xs font-bold', t.cardMuted)}>{linkedPartyId ? tr("القيد لسه مش مدفوع — المرتجع بيقلّل المستحق للطرف") : tr("قيد بلا طرف — بيتسجّل استرداد نقدي")}</p>
        )
      )}

      {draft.type === 'expense' && (
        <Field label={tr("خصم فوري على الفاتورة (اختياري)")} hint={draft.instantDiscount ? `${tr("الصافي بعد الخصم")}: ${fmt.money((draft.total || 0) - draft.instantDiscount)}` : tr("يُسجَّل كقيد خصم مرتبط بهذا القيد")}>
          <MoneyInput k={draft.instantDiscount || null} onChange={(v) => update((d) => { d.instantDiscount = v || 0; })} placeholder="0" />
        </Field>
      )}

      {editing && draft.type === 'expense' && (
        <div className={cx('p-3 space-y-3', t.inset)}>
          <Field label={tr("الصنف")} flag={!!flags.item}>
            <TextInput value={draft.item || ''} list="bl-items" onChange={(e) => update((d) => { d.item = e.target.value; delete d.flags.item; })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={tr("الكمية")} flag={!!flags.quantity}><NumberInput value={draft.quantity} onChange={(q) => setQtyPrice(q, draft.unitPrice)} /></Field>
            <Field label={tr("الوحدة")}>
              <Select value={draft.unit || ''} onChange={(e) => update((d) => { d.unit = e.target.value; })}>
                <option value="">—</option>
                {[...UNIT_IDS, 'عامل'].map((u) => <option key={u} value={u}>{tr(u)}</option>)}
              </Select>
            </Field>
            <Field label={tr("سعر الوحدة")}><MoneyInput k={draft.unitPrice} onChange={(p) => setQtyPrice(draft.quantity ?? 1, p)} /></Field>
            <Field label={tr("الإجمالي")} flag={!!flags.total}><MoneyInput k={draft.total} onChange={(v) => update((d) => { d.total = v; d.unitPrice = v !== null && d.quantity ? Math.round(v / d.quantity) : v; delete d.flags.total; delete d.flags.amount; d.amountAlt = null; })} /></Field>
          </div>
          <Field label={tr("ملاحظات")}><TextInput value={draft.notes || ''} onChange={(e) => update((d) => { d.notes = e.target.value; })} /></Field>
        </div>
      )}

      {blockers.length > 0 && <p className={cx('text-sm font-bold', t.dangerText)}>{tr("قبل الاعتماد")}: {blockers.map(tr).join(' · ')}</p>}
      <div className="flex gap-2">
        <Btn variant="primary" size="lg" icon={Check} className="flex-1" disabled={blockers.length > 0} onClick={onApprove}>{tr("اعتماد")}</Btn>
        {draft.type === 'expense' && <Btn size="lg" icon={editing ? ChevronUp : Pencil} onClick={() => setEditing((v) => !v)}>{editing ? tr("إخفاء") : tr("تعديل")}</Btn>}
      </div>
    </Card>
  );
}

// يعيد حساب اقتراح التقسيم بعد تغيير الكمية
function recomputeSplit(d) {
  const link = d.link;
  if (!link || d.type !== 'return') return;
  const cands = [...link.candidates].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (!cands.length || cands[0].qtyInEntryUnit === null || cands[0].qtyInEntryUnit === undefined) { link.overflow = false; link.split = null; return; }
  const need = cands[0].qtyInEntryUnit;
  if (cands.some((c) => c.balanceQty + 1e-9 >= need)) { link.overflow = false; link.split = null; d.useSplit = false; return; }
  let remaining = need; const split = [];
  cands.forEach((c) => {
    if (remaining <= 1e-9 || c.balanceQty <= 0) return;
    const take = Math.min(c.balanceQty, remaining);
    split.push({ entryId: c.entryId, quantity: roundTo(take, 6), value: Math.min(Math.round(take * c.unitPrice), c.balanceValue) });
    remaining = roundTo(remaining - take, 6);
  });
  link.overflow = true; link.split = split; link.splitShort = remaining > 1e-9 ? remaining : 0;
}

/* نموذج القيد اليدوي/التعديل: حقول منظمة، أزرار المراحل، إكمال تلقائي للأصناف والأطراف */
function EntryForm({ data, initial, onSubmit, onCancel, submitLabel = tr("حفظ القيد") }) {
  const { t, fmt } = useTheme();
  const editingExisting = !!(initial && initial.id);
  const [f, setF] = useState(() => ({
    type: 'expense', date: todayISO(), item: '', quantity: 1, unit: '', unitPrice: null, total: null, totalManual: false,
    category: 'materials', phase: null, partyId: null, newParty: null, notes: '', linkedEntryId: null, instantDiscount: 0,
    payStatus: 'paid', paid: null, method: 'cash', refundMode: null,
    ...(initial || {}),
  }));
  const [errors, setErrors] = useState([]);
  const set = (patch) => setF((s) => {
    const n = { ...s, ...patch };
    if (('quantity' in patch || 'unitPrice' in patch) && !n.totalManual && n.quantity !== null && n.unitPrice !== null) n.total = Math.round(n.quantity * n.unitPrice);
    return n;
  });
  const linked = f.linkedEntryId ? data.entries.find((e) => e.id === f.linkedEntryId) : null;
  const isRed = f.type !== 'expense';
  const expenseOptions = data.entries.filter((e) => e.type === 'expense' && e.id !== f.id).sort(sortNewestFirst);
  const reductionsOnThis = editingExisting && f.type === 'expense' ? entryBalance(data.entries, { ...f, id: f.id }) : null;
  const askRefund = isRed && linked && linked.partyId && paidForEntry(data.payments || [], linked.id) > 0;

  const submit = () => {
    const errs = [];
    const entry = {
      id: f.id || uid('e'), createdAt: f.createdAt || Date.now(), date: f.date, rawText: f.rawText || '',
      item: (f.item || '').trim() || (linked ? linked.item : ''), quantity: f.quantity === null ? (isRed ? null : 1) : Number(f.quantity),
      unit: isRed && linked ? (f.type === 'return' ? linked.unit : '') : (f.unit || ''),
      unitPrice: isRed ? (f.type === 'return' && linked ? linked.unitPrice : null) : (f.unitPrice ?? f.total),
      total: Math.round(f.total || 0), category: linked && isRed ? linked.category : f.category,
      phase: linked && isRed ? linked.phase : (f.phase || null), partyId: f.partyId || null, notes: f.notes || '',
      isDemo: !!f.isDemo, type: f.type, linkedEntryId: isRed ? f.linkedEntryId : null,
    };
    if (isRed && f.type === 'return' && linked && entry.quantity && !f.totalManual) entry.total = Math.round(entry.quantity * linked.unitPrice);
    if (isRed && f.type === 'discount') entry.quantity = null;
    if (!entry.item) errs.push(tr("اكتب الصنف"));
    if (!entry.date) errs.push(tr("حدّد التاريخ"));
    if (!(entry.total > 0)) errs.push(tr("المبلغ يجب أن يكون أكبر من صفر"));
    if (isRed && !entry.linkedEntryId) errs.push(tr("اختر القيد المرتبط"));
    if (isRed && entry.linkedEntryId) errs.push(...validateReduction(data.entries.filter((e) => e.id !== entry.id), entry));
    if (reductionsOnThis) {
      if (entry.total < reductionsOnThis.reducedValue) errs.push(`${tr("لا يمكن أن يقل الإجمالي عن مجموع المرتجعات والخصومات")} (${fmt.money(reductionsOnThis.reducedValue)})`);
      if ((entry.quantity || 0) + 1e-9 < reductionsOnThis.returnedQty) errs.push(`${tr("لا يمكن أن تقل الكمية عن المرتجع منها")} (${fmt.num(reductionsOnThis.returnedQty)})`);
    }
    const hasParty = !!(f.partyId || f.newParty);
    if (!editingExisting && !isRed && f.payStatus !== 'paid' && !hasParty) errs.push(tr('الآجل والدفع الجزئي محتاجين طرف'));
    if (!editingExisting && !isRed && f.payStatus === 'partial' && !(f.paid > 0)) errs.push(tr('حدّد المبلغ المدفوع'));
    if (!editingExisting && askRefund && !f.refundMode) errs.push(tr('اختر: استرداد نقدي أو رصيد عند المورد'));
    setErrors(errs);
    if (errs.length) return;
    onSubmit(entry, f.newParty, f.type === 'expense' && !editingExisting ? Math.round(f.instantDiscount || 0) : 0, { payStatus: f.payStatus, paid: f.paid, method: f.method, refundMode: f.refundMode });
  };

  const items = useMemo(() => [...new Set(data.entries.map((e) => e.item).filter(Boolean))], [data.entries]);

  return (
    <div className="space-y-4">
      <datalist id="bl-items-form">{items.map((i) => <option key={i} value={i} />)}</datalist>
      <Field label={tr("نوع القيد")}>
        <Segmented options={ENTRY_TYPES} value={f.type} onChange={(v) => set({ type: v })} />
      </Field>
      {isRed && (
        <Field label={tr("القيد المرتبط")} flag={!f.linkedEntryId} hint={linked ? `${tr("الرصيد المتاح")}: ${fmt.num(entryBalance(data.entries.filter((e) => e.id !== f.id), linked).qty)} ${tr(linked.unit)} · ${fmt.money(entryBalance(data.entries.filter((e) => e.id !== f.id), linked).value)}` : tr("المرتجع والخصم يرثان فئة ومرحلة القيد")}>
          <Select value={f.linkedEntryId || ''} flag={!f.linkedEntryId} onChange={(e) => { const l = data.entries.find((x) => x.id === e.target.value); set({ linkedEntryId: e.target.value || null, item: l ? l.item : f.item, unit: l ? l.unit : f.unit, partyId: f.partyId || (l ? l.partyId : null) }); }}>
            <option value="">— {tr("اختر قيد مصروف")} —</option>
            {expenseOptions.map((e) => <option key={e.id} value={e.id}>{formatDateShort(e.date, fmt.numerals)} · {e.item} · {fmt.num(e.quantity)} {tr(e.unit)} · {fmt.money(e.total)}</option>)}
          </Select>
        </Field>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={tr("الصنف / البيان")}><TextInput value={f.item} list="bl-items-form" onChange={(e) => set({ item: e.target.value })} placeholder={tr("مثال: طوب أحمر")} /></Field>
        <Field label={tr("تاريخ الصرف")}><TextInput type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
      </div>
      {f.type !== 'discount' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label={isRed ? tr("الكمية المرتجعة") : tr("الكمية")}><NumberInput value={f.quantity} onChange={(q) => set({ quantity: q, totalManual: isRed ? false : f.totalManual, ...(isRed && linked && q !== null ? { total: Math.round(q * linked.unitPrice) } : {}) })} /></Field>
          {!isRed && (
            <Field label={tr("الوحدة")}>
              <Select value={f.unit} onChange={(e) => set({ unit: e.target.value })}>
                <option value="">—</option>
                {[...UNIT_IDS, 'عامل'].map((u) => <option key={u} value={u}>{tr(u)}</option>)}
              </Select>
            </Field>
          )}
          {!isRed && <Field label={tr("سعر الوحدة (ج.م)")}><MoneyInput k={f.unitPrice} onChange={(p) => set({ unitPrice: p, totalManual: false })} /></Field>}
          <Field label={tr("الإجمالي (ج.م)")} hint={!isRed && f.quantity && f.unitPrice !== null ? formatCalc(f.quantity, f.unitPrice, f.total, fmt.numerals) : ''}><MoneyInput k={f.total} onChange={(v) => set({ total: v, totalManual: true, unitPrice: !isRed && f.quantity ? Math.round((v || 0) / f.quantity) : f.unitPrice })} /></Field>
        </div>
      )}
      {f.type === 'discount' && <Field label={tr("قيمة الخصم (ج.م)")}><MoneyInput k={f.total} onChange={(v) => set({ total: v })} /></Field>}
      {!isRed && (
        <>
          <Field label={tr("الفئة")}><Segmented options={CATEGORIES} value={f.category} onChange={(v) => set({ category: v })} /></Field>
          <Field label={tr("المرحلة")}><PhaseButtons value={f.phase} onChange={(v) => set({ phase: v })} /></Field>
        </>
      )}
      <Field label={tr("الطرف (مورد / مقاول / عامل)")}>
        {f.newParty ? (
          <div className="flex items-center gap-2 flex-wrap"><Badge accent>{tr("جديد")}</Badge><span className="font-bold">{f.newParty.name}</span><button type="button" className="underline text-sm min-h-11" onClick={() => set({ newParty: null })}>{tr("إلغاء")}</button></div>
        ) : (
          <PartyPicker value={f.partyId} parties={data.parties} onChange={({ partyId, newParty }) => set(newParty ? { newParty, partyId: null } : { partyId })} />
        )}
      </Field>
      {!isRed && !editingExisting && (
        <div className={cx('p-3 space-y-3', t.inset)}>
          <Field label={tr("حالة الدفع")}><Segmented options={PAY_STATUSES} value={f.payStatus} onChange={(v) => set({ payStatus: v })} /></Field>
          {f.payStatus === 'partial' && <Field label={tr("المدفوع (ج.م)")}><MoneyInput k={f.paid} onChange={(v) => set({ paid: v })} /></Field>}
          {f.payStatus !== 'credit' && (f.partyId || f.newParty) && <Field label={tr("طريقة الدفع")}><Segmented options={PAY_METHODS} value={f.method} onChange={(v) => set({ method: v })} /></Field>}
          {!(f.partyId || f.newParty) && <p className={cx('text-xs font-bold', t.cardMuted)}>{tr("القيد بلا طرف بيتسجّل مدفوع بالكامل كاش")}</p>}
        </div>
      )}
      {!editingExisting && askRefund && (
        <Field label={tr("القيد مدفوع — الفلوس دي")} flag={!f.refundMode}><Segmented options={REFUND_MODES} value={f.refundMode} flagged={!f.refundMode} onChange={(v) => set({ refundMode: v })} /></Field>
      )}
      {!isRed && !editingExisting && (
        <Field label={tr("خصم فوري (اختياري)")}><MoneyInput k={f.instantDiscount || null} onChange={(v) => set({ instantDiscount: v || 0 })} /></Field>
      )}
      <Field label={tr("ملاحظات")}><TextInput value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
      {errors.length > 0 && <ul className={cx('rounded-xl p-3 text-sm font-bold space-y-1', t.dangerBox)}>{errors.map((e) => <li key={e}>• {tr(e)}</li>)}</ul>}
      <div className="flex gap-2">
        <Btn variant="primary" size="lg" icon={Check} className="flex-1" onClick={submit}>{submitLabel}</Btn>
        {onCancel && <Btn size="lg" onClick={onCancel}>{tr("إلغاء")}</Btn>}
      </div>
    </div>
  );
}

// صف قيد واحد (بطاقة على الموبايل)
function EntryCard({ e, data, onEdit, onDelete, onReduce, compact }) {
  const { t, fmt } = useTheme();
  const party = data.parties.find((p) => p.id === e.partyId);
  const linked = e.linkedEntryId ? data.entries.find((x) => x.id === e.linkedEntryId) : null;
  const bal = e.type === 'expense' ? entryBalance(data.entries, e) : null;
  return (
    <div className={cx('rounded-xl p-3 border-2', t.divider, 'bg-white text-slate-900')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-extrabold break-words">{e.item || '—'}</div>
          <div className={cx('text-xs mt-0.5', t.cardMuted)}>{fmt.date(e.date)}{party ? ` · ${party.name}` : ''}</div>
        </div>
        <div className={cx('text-lg tabular-nums shrink-0', t.bigNum, e.type !== 'expense' ? t.dangerText : '')} dir="ltr">
          {e.type !== 'expense' ? '−' : ''}{fmt.money(e.total, { currency: false })}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1 mt-2">
        <TypeBadge type={e.type} />
        <CategoryBadge category={e.category} />
        <PhaseBadge phase={e.phase} />
        {!data.projected && e.type === 'expense' && e.partyId && entryPayStatus(e, data) !== 'paid' && <PayStatusBadge status={entryPayStatus(e, data)} />}
        {e.isDemo && <Badge>{tr("تجريبي")}</Badge>}
        {e.quantity && e.unit ? <span className={cx('text-xs font-semibold', t.cardMuted)} >{fmt.num(e.quantity)} {tr(e.unit)}{e.unitPrice !== null && e.quantity !== 1 ? ` × ${fmt.money(e.unitPrice, { currency: false })}` : ''}</span> : null}
      </div>
      {linked && <div className={cx('text-xs mt-1 font-semibold', t.cardMuted)}><Link2 size={12} className="inline me-1" aria-hidden="true" />{tr("مرتبط بـ")}: {linked.item} ({fmt.date(linked.date)})</div>}
      {bal && bal.reducedValue > 0 && <div className={cx('text-xs mt-1 font-bold', t.warnText)}>{tr("عليه مرتجعات/خصومات")}: {fmt.money(bal.reducedValue)} · {tr("الصافي")} {fmt.money(e.total - bal.reducedValue)}</div>}
      {e.notes && <div className={cx('text-xs mt-1', t.cardMuted)}>{tr("ملاحظة")}: {tr(e.notes)}</div>}
      {!compact && (
        <div className="flex flex-wrap gap-2 mt-2">
          {onEdit && <Btn size="sm" icon={Pencil} onClick={() => onEdit(e)}>{tr("تعديل")}</Btn>}
          {onReduce && e.type === 'expense' && bal.value > 0 && <Btn size="sm" icon={RotateCcw} onClick={() => onReduce(e)}>{tr("مرتجع/خصم")}</Btn>}
          {onDelete && <Btn size="sm" icon={Trash2} onClick={() => onDelete(e)} aria-label={tr("حذف")}>{tr("حذف")}</Btn>}
        </div>
      )}
    </div>
  );
}

// الرسوم البيانية
function ChartTooltip({ active, payload, label, labelFormatter }) {
  const { fmt } = useTheme();
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="bg-white text-slate-900 border-2 border-slate-900 rounded-xl px-3 py-2 text-sm font-bold shadow">
      {label !== undefined && <div>{labelFormatter ? labelFormatter(label) : label}</div>}
      {payload.map((p) => <div key={p.dataKey || p.name} className="tabular-nums">{p.payload?.label || p.name}: {fmt.money(p.value)}</div>)}
    </div>
  );
}

// =============================================================================
// 8. الصفحات
// =============================================================================

const AppCtx = createContext(null);
const useApp = () => useContext(AppCtx);

/* مصفوفة التنقل — ثابت واحد. لإضافة صفحة في المرحلة الثانية (المستحقات مثلاً):
 * { id: 'dues', label: 'المستحقات', icon: Wallet, mobile: 'more', component: DuesPage } */
const NAV_ITEMS = [
  { id: 'dashboard', get label() { return tr('الرئيسية'); }, icon: Home, mobile: 'bar', component: DashboardPage },
  { id: 'entry', get label() { return tr('إدخال'); }, icon: PlusCircle, mobile: 'bar', component: EntryPage },
  { id: 'ledger', get label() { return tr('السجل'); }, icon: List, mobile: 'bar', component: LedgerPage },
  { id: 'payables', get label() { return tr('المستحقات'); }, icon: Wallet, mobile: 'bar', component: PayablesPage },
  { id: 'phases', get label() { return tr('المراحل'); }, icon: Layers, mobile: 'more', component: PhasesPage },
  { id: 'projected', get label() { return tr('التكلفة المتوقعة'); }, icon: TrendingUp, mobile: 'more', component: ProjectedPage },
  { id: 'progress', get label() { return tr('تقدم الأعمال'); }, icon: ListChecks, mobile: 'more', component: ProgressPage },
  { id: 'photos', get label() { return tr('صور الموقع'); }, icon: Camera, mobile: 'more', component: PhotosPage },
  { id: 'materials', get label() { return tr('المواد'); }, icon: Package, mobile: 'more', component: MaterialsPage },
  { id: 'labor', get label() { return tr('العمالة'); }, icon: HardHat, mobile: 'more', component: LaborPage },
  { id: 'misc', get label() { return tr('النثريات'); }, icon: Coffee, mobile: 'more', component: MiscPage },
  { id: 'export', get label() { return tr('التصدير والنسخ الاحتياطي'); }, icon: Download, mobile: 'more', component: ExportPage },
  { id: 'settings', get label() { return tr('الإعدادات'); }, icon: SettingsIcon, mobile: 'more', component: SettingsPage },
];
const MORE_ITEM = { id: 'more', get label() { return tr('المزيد'); }, icon: MoreHorizontal, component: MorePage };

function PageHeader({ title, subtitle, icon: Icon, action }) {
  const { t } = useTheme();
  if (useContext(ViewDataCtx)) return null; // جوه صفحة التكلفة المتوقعة: العنوان بتاعها هي
  return (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-black flex items-center gap-2">{Icon && <Icon size={26} className={t.pageAccent} aria-hidden="true" />}{title}</h1>
        {subtitle && <p className={cx('text-sm mt-1', t.pageMuted)}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

const compactEGP = (k, numerals) => {
  const v = fromKurush(k);
  let s;
  if (Math.abs(v) >= 1000000) s = `${roundTo(v / 1000000, 2)} ${tr("م")}`;
  else if (Math.abs(v) >= 1000) s = `${roundTo(v / 1000, 1)} ${tr("ألف")}`;
  else s = String(Math.round(v));
  return numerals === 'arabic' ? toArabicNumerals(s) : s;
};

// --- الخلفية والرسمة (الوضع العادي فقط — الإضاءة العالية تفضل سادة للقراءة في الشمس) ---
const BG_KEY = 'building-ledger-bg';
// صورة العمارة الافتراضية (مع التطبيق، بتشتغل أوفلاين) — لو اخترت صورة بتاعتك بتاخد مكانها
const DEFAULT_BG = './bg/night-front.jpg';
const BG_PICK_KEY = 'building-ledger-bg-pick';
const BUILTIN_BGS = [
  { id: 'night-front', src: './bg/night-front.jpg', get label() { return tr('ليل · واجهة'); } },
  { id: 'night-corner', src: './bg/night-corner.jpg', get label() { return tr('ليل · ناصية'); } },
  { id: 'day', src: './bg/building.jpg', get label() { return tr('نهار'); } },
];
const BG_ROTATE_MS = 9000;
// طبقات الخلفية: كل الصور فوق بعض، والظاهرة بس اللي شفافيتها 1 (تبديل ناعم)
function BgLayers({ position }) {
  const { bgList, bgIndex } = useTheme();
  return bgList.map((src, i) => (
    <div key={src} className="absolute inset-0 bg-cover transition-opacity duration-[1500ms] ease-in-out" aria-hidden="true"
      style={{ backgroundImage: `url(${src})`, backgroundPosition: position, opacity: i === bgIndex ? 1 : 0 }} />
  ));
}
const BLUEPRINT_BG = {
  backgroundColor: '#0b1220',
  backgroundImage: [
    'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(245,158,11,0.18), transparent 70%)',
    'radial-gradient(ellipse 60% 40% at 100% 100%, rgba(29,111,201,0.18), transparent 70%)',
    'linear-gradient(rgba(148,163,184,0.07) 1px, transparent 1px)',
    'linear-gradient(90deg, rgba(148,163,184,0.07) 1px, transparent 1px)',
  ].join(','),
  backgroundSize: '100% 100%, 100% 100%, 28px 28px, 28px 28px',
};

// طبقة ثابتة خلف كل الصفحات: صورة المستخدم (بتعتيم) أو خلفية المخطط الهندسي
function PageBackdrop() {
  const { hc, bgImage } = useTheme();
  if (hc) return null;
  return (
    <div className="fixed inset-0 -z-10 pointer-events-none print:hidden" aria-hidden="true">
      {bgImage ? (
        <>
          <BgLayers position="center 30%" />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, rgba(2,6,23,0.80) 0%, rgba(2,6,23,0.88) 45%, rgba(2,6,23,0.96) 100%)' }} />
        </>
      ) : (
        <>
          <div className="absolute inset-0" style={BLUEPRINT_BG} />
          <Skyline className="absolute bottom-0 inset-x-0 w-full h-40 opacity-40" />
        </>
      )}
    </div>
  );
}

function Skyline({ className }) {
  return (
    <svg className={className} viewBox="0 0 1200 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path fill="#1e293b" d="M0 160V110h40V80h50v30h30V60h60v50h20V90h45v70zM245 160V70h70v90zM330 160V40h55v120zM400 160V95h40V75h60v85zM515 160V55h80v105zM610 160V85h50v75zM675 160V30h65v130zM755 160V100h40V70h55v90zM865 160V50h70v110zM950 160V90h45v70zM1010 160V65h60v95zM1085 160V95h35V80h80v80z" />
      <path fill="#f59e0b" opacity="0.5" d="M345 55h8v8h-8zM365 75h8v8h-8zM530 70h8v8h-8zM560 95h8v8h-8zM690 45h8v8h-8zM715 70h8v8h-8zM880 65h8v8h-8zM905 90h8v8h-8zM1025 80h8v8h-8z" />
    </svg>
  );
}

// رسمة العمارة: عدد الأدوار من بيانات المشروع (الدور الأول بدروم تحت الأرض)
function BuildingArt({ floors = FLOORS_COUNT, className }) {
  const n = Math.min(Math.max(Math.round(floors) || 1, 1), 10);
  const W = 240, H = 210, ground = 175, bw = 120, bx = 70;
  const fh = Math.min(30, (ground - 30) / Math.max(n - 1, 1));
  const lit = (i, j) => ((i * 7 + j * 3) % 5 === 0);
  return (
    <svg className={className} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('رسمة العمارة')}>
      {/* الونش */}
      <g stroke="#f59e0b" strokeWidth="3" fill="none">
        <path d={`M200 ${ground}V20M200 20H110M200 20l24 0M200 34l-14-14M200 48l-14-14`} />
        <path d="M135 20v34" strokeWidth="1.5" />
      </g>
      <rect x="128" y="54" width="14" height="10" fill="#f59e0b" rx="2" />
      {/* البدروم + الأدوار */}
      {Array.from({ length: n }).map((_, i) => {
        const basement = i === 0;
        const y = basement ? ground : ground - i * fh;
        const h = basement ? 26 : fh;
        return (
          <g key={i}>
            <rect x={bx} y={basement ? y : y} width={bw} height={h} fill={basement ? '#1e293b' : i % 2 ? '#475569' : '#52627a'} stroke="#0f172a" strokeWidth="1.5" />
            {Array.from({ length: 4 }).map((__, j) => (
              <rect key={j} x={bx + 10 + j * 28} y={y + h * 0.28} width="16" height={Math.max(h * 0.45, 4)} rx="1.5"
                fill={basement ? '#0f172a' : lit(i, j) ? '#fbbf24' : '#93c5fd'} opacity={basement ? 0.9 : lit(i, j) ? 1 : 0.55} />
            ))}
          </g>
        );
      })}
      {/* السقالة على الواجهة */}
      <g stroke="#cbd5e1" strokeWidth="1.5" opacity="0.8">
        <path d={`M${bx - 10} ${ground}V${ground - (n - 1) * fh}M${bx - 2} ${ground}V${ground - (n - 1) * fh}`} />
        {Array.from({ length: n }).map((_, i) => <path key={i} d={`M${bx - 10} ${ground - i * fh}h8`} />)}
      </g>
      {/* الأرض */}
      <rect x="0" y={ground} width={W} height="3" fill="#f59e0b" />
      <rect x="20" y={ground + 3} width="200" height="1.5" fill="#64748b" />
    </svg>
  );
}

// بانر الرئيسية: صورة العمارة لو موجودة، وإلا تدرج + رسمة
function DashboardBanner({ action }) {
  const { hc, bgImage, t } = useTheme();
  if (hc) {
    return <PageHeader title={tr('لوحة التحكم')} subtitle={`${PROJECT.name} · ${PROJECT.location} · ${PROJECT.building}`} icon={Building2} action={action} />;
  }
  const dir = isEN() ? 'right' : 'left';
  return (
    <div className="relative overflow-hidden rounded-2xl shadow-xl border border-white/10 min-h-44 sm:min-h-52 text-white">
      {bgImage ? (
        <>
          <BgLayers position="center 35%" />
          <div className="absolute inset-0 sm:hidden" style={{ background: 'linear-gradient(to bottom, rgba(2,6,23,0.30) 0%, rgba(2,6,23,0.62) 50%, rgba(2,6,23,0.88) 100%)' }} aria-hidden="true" />
          <div className="absolute inset-0 hidden sm:block" style={{ background: `linear-gradient(to ${dir}, rgba(2,6,23,0.92) 0%, rgba(2,6,23,0.82) 45%, rgba(2,6,23,0.25) 100%)` }} aria-hidden="true" />
        </>
      ) : (
        <>
          <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)' }} aria-hidden="true" />
          <div className="absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)', backgroundSize: '22px 22px' }} aria-hidden="true" />
          <BuildingArt className="absolute bottom-0 end-0 h-40 sm:h-52 w-auto opacity-30 sm:opacity-100" />
        </>
      )}
      <div className="relative p-5 sm:p-6 max-w-xl" style={bgImage ? { textShadow: '0 1px 3px rgba(0,0,0,0.7)' } : undefined}>
        <div className="flex items-center gap-2 text-amber-400 text-sm font-extrabold"><Building2 size={18} aria-hidden="true" />{tr('لوحة التحكم')}</div>
        <h1 className="text-2xl sm:text-3xl font-black mt-1 leading-tight">{PROJECT.name}</h1>
        <p className="text-sm text-slate-200 mt-1">{PROJECT.location}</p>
        <p className="text-sm text-slate-200">{PROJECT.building} · {formatNumber(TOTAL_FLOOR_AREA_M2)} {tr('م²')}</p>
        <div className="mt-4">{action}</div>
      </div>
    </div>
  );
}

// تصغير الصورة قبل حفظها (أقصى عرض 1600 بكسل، JPEG) عشان تتخزن على الجهاز
function resizeImageFile(file, maxW = 1600, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxW / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
    img.src = url;
  });
}

function BackgroundField() {
  const { t, bgImage, ownBg, setBgImage, bgPick, setBgPick } = useTheme();
  const [err, setErr] = useState(null);
  const inputRef = useRef(null);
  const onFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErr(null);
    try {
      let d = await resizeImageFile(f);
      if (d.length > 1500000) d = await resizeImageFile(f, 1100, 0.65);
      if (!setBgImage(d)) setErr(tr('الصورة كبيرة على مساحة التخزين — جرّب صورة تانية'));
    } catch (x) { setErr(tr('تعذّرت قراءة الصورة')); }
  };
  return (
    <Field label={tr('خلفية التطبيق (صورة عمارتك)')} hint={tr('اختار صورة من صور العمارة، أو خليها تتبدّل لوحدها. ولو اخترت صورة من جهازك بتتحفظ على الجهاز ده بس')}>
      <div className="flex flex-wrap gap-2 mb-3" role="radiogroup" aria-label={tr('صور العمارة')}>
        {BUILTIN_BGS.map((b) => {
          const on = !ownBg && bgPick === b.id;
          return (
            <button key={b.id} type="button" role="radio" aria-checked={on} onClick={() => { setBgImage(null); setBgPick(b.id); }}
              className={cx('rounded-xl overflow-hidden border-2 text-xs font-bold w-24', on ? 'border-amber-500 ring-2 ring-amber-400' : 'border-slate-300')}>
              <img src={b.src} alt="" className="w-full h-20 object-cover" />
              <div className="px-1 py-1 bg-slate-900 text-white truncate">{b.label}</div>
            </button>
          );
        })}
        <button type="button" role="radio" aria-checked={!ownBg && bgPick === 'auto'} onClick={() => { setBgImage(null); setBgPick('auto'); }}
          className={cx('rounded-xl border-2 text-xs font-bold w-24 flex flex-col items-center justify-center gap-1 p-2 min-h-24', !ownBg && bgPick === 'auto' ? 'border-amber-500 ring-2 ring-amber-400 bg-amber-50 text-slate-900' : cx('border-slate-300', t.inset))}>
          <RefreshCw size={20} aria-hidden="true" />{tr('تبديل تلقائي')}
        </button>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        {ownBg
          ? <img src={ownBg} alt={tr('صورة الخلفية الحالية')} className="w-24 h-16 object-cover rounded-xl border-2 border-slate-300" />
          : null}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
        <Btn icon={Upload} onClick={() => inputRef.current && inputRef.current.click()}>{ownBg ? tr('تغيير الصورة') : tr('صورة من جهازك')}</Btn>
        {ownBg && <Btn icon={Trash2} onClick={() => setBgImage(null)}>{tr('الرجوع لصور العمارة')}</Btn>}
      </div>
      {err && <p className={cx('text-sm font-bold mt-2', t.dangerText)}>{err}</p>}
    </Field>
  );
}

function PaidPayablesRow() {
  const { data, go } = useApp();
  const p = useMemo(() => selectPayables(data), [data]);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <StatCard icon={CheckCircle2} label={tr('المدفوع فعلياً')} k={p.paid} hint={tr('مجموع الدفعات ناقص الاستردادات')} />
      <button type="button" className="text-start" onClick={() => go('payables')}>
        <StatCard icon={Wallet} label={tr('المستحقات علينا')} k={p.payables} hint={p.advances ? `${tr('مقدمات عند الموردين')}: ${formatMoney(p.advances, data.settings.numerals)}` : tr('اضغط لكشف الحساب')} />
      </button>
    </div>
  );
}

function ProgressSummaryCard() {
  const { data, go } = useApp();
  const { t, fmt } = useTheme();
  const tasks = data.settings.tasks || [];
  const prog = useMemo(() => selectTaskProgress(tasks), [tasks]);
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-extrabold flex items-center gap-2"><ListChecks size={20} aria-hidden="true" />{tr('تقدم الأعمال')}</h3><Btn size="sm" onClick={() => go('progress')}>{tasks.length ? tr('فتح') : tr('ابدأ')}</Btn></div>
      {!tasks.length ? (
        <p className={cx('text-sm', t.cardMuted)}>{tr('أضف مهام كل مرحلة وتابع نسبة الإنجاز من هنا.')}</p>
      ) : (
        <>
          <div className="flex items-end justify-between gap-2">
            <div className="text-3xl font-black tabular-nums">{fmt.num(prog.overall)}%</div>
            <div className={cx('text-sm font-bold', t.cardMuted)}>{fmt.num(prog.done)}/{fmt.num(prog.total)} {tr('مهمة خلصت')}</div>
          </div>
          <ul className="space-y-2">
            {PHASES.filter((ph) => prog.byPhase[ph.id]).map((ph) => (
              <li key={ph.id} className="grid grid-cols-[minmax(0,7rem)_1fr_3rem] items-center gap-2 text-sm">
                <span className="font-bold truncate">{ph.id} {ph.short}</span>
                <ProgressBar pct={prog.pct(prog.byPhase[ph.id])} status="ok" />
                <span className="font-bold tabular-nums text-end">{fmt.num(prog.pct(prog.byPhase[ph.id]))}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function RecentPhotosCard() {
  const { go } = useApp();
  const { t } = useTheme();
  const [photos] = usePhotos();
  const recent = useMemo(() => (photos || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt).slice(0, 6), [photos]);
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-extrabold flex items-center gap-2"><Camera size={20} aria-hidden="true" />{tr('آخر صور الموقع')}</h3><Btn size="sm" onClick={() => go('photos')}>{recent.length ? tr('كل الصور') : tr('تصوير')}</Btn></div>
      {recent.length ? (
        <div className="grid grid-cols-3 gap-2">
          {recent.map((p) => (
            <button key={p.id} type="button" onClick={() => go('photos')} className="aspect-square rounded-xl overflow-hidden bg-slate-200">
              <img src={p.thumb} alt={p.caption || tr('صورة من الموقع')} className="w-full h-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      ) : <p className={cx('text-sm', t.cardMuted)}>{tr('صوّر الشغل من الموقع وتابع التقدم بالصور.')}</p>}
    </Card>
  );
}

// --- 8.1 لوحة التحكم ---
// تحية حسب الوقت
const greeting = () => { const h = new Date().getHours(); return h < 12 ? tr('صباح الخير') : tr('مساء الخير'); };
const daysAgoISO = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// واجهة الرئيسية: صورة العمارة كبيرة + الرقم الأهم + 3 مؤشرات + أزرار سريعة
function DashboardHero({ totals, pay, prog, hasTasks }) {
  const { hc, fmt, t } = useTheme();
  const { go } = useApp();
  const glass = 'bg-white/10 backdrop-blur-md border border-white/15';
  const kpis = [
    { id: 'paid', icon: CheckCircle2, label: tr('المدفوع'), value: fmt.money(pay.paid), onClick: () => go('payables') },
    { id: 'owed', icon: Wallet, label: tr('علينا'), value: fmt.money(pay.payables), onClick: () => go('payables'), warn: pay.payables > 0 },
    { id: 'prog', icon: ListChecks, label: tr('الإنجاز'), value: hasTasks ? `${fmt.num(prog.overall)}%` : '—', onClick: () => go('progress') },
  ];
  if (hc) {
    return (
      <Card className="space-y-3">
        <h1 className="text-2xl font-black">{PROJECT.name}</h1>
        <div className={cx('text-sm font-bold', t.cardMuted)}>{tr('صافي تكلفة الاستكمال')}</div>
        <div className="text-4xl font-black tabular-nums"><Money k={totals.net} /></div>
        <div className="grid grid-cols-3 gap-2">{kpis.map((x) => <button key={x.id} type="button" onClick={x.onClick} className={cx('rounded-xl p-2 text-start', t.inset)}><div className="text-xs font-bold">{x.label}</div><div className="font-black tabular-nums text-sm">{x.value}</div></button>)}</div>
        <Btn variant="primary" icon={PlusCircle} onClick={() => go('entry')}>{tr('سجّل مصروف')}</Btn>
      </Card>
    );
  }
  const side = isEN() ? 'right' : 'left';
  return (
    <section className="relative overflow-hidden rounded-3xl shadow-2xl border border-white/10 text-white min-h-[34rem] sm:min-h-[30rem] lg:min-h-[28rem] flex flex-col justify-end -mx-1 sm:mx-0" aria-label={PROJECT.name}>
      <div className="absolute inset-0 hidden lg:block" aria-hidden="true" style={{ background: 'linear-gradient(135deg, #020617 0%, #0f172a 50%, #172554 100%)' }} />
      <div className="absolute inset-0 lg:start-auto lg:w-[60%]"><BgLayers position="center 30%" /></div>
      <div className="absolute inset-0 lg:hidden" aria-hidden="true" style={{ background: 'linear-gradient(to top, rgba(2,6,23,0.97) 0%, rgba(2,6,23,0.80) 38%, rgba(2,6,23,0.25) 68%, rgba(2,6,23,0.10) 100%)' }} />
      <div className="absolute inset-0 hidden lg:block" aria-hidden="true" style={{ background: `linear-gradient(to ${side}, #020617 0%, #020617 38%, rgba(2,6,23,0.75) 48%, rgba(2,6,23,0.15) 66%, rgba(2,6,23,0) 80%), linear-gradient(to top, rgba(2,6,23,0.6) 0%, rgba(2,6,23,0) 40%)` }} />
      <div className={cx('absolute top-4 start-4 rounded-full px-3 py-1.5 text-xs font-extrabold flex items-center gap-1.5', glass)}>
        <Sparkles size={14} className="text-amber-400" aria-hidden="true" />{greeting()}
      </div>
      <div className="relative p-5 sm:p-7 space-y-4" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.6)' }}>
        <div>
          <h1 className="text-3xl sm:text-4xl font-black leading-tight">{PROJECT.name}</h1>
          <p className="text-sm text-slate-200 mt-1 flex items-center gap-1.5"><MapPin size={14} aria-hidden="true" />{PROJECT.location}</p>
        </div>
        <div>
          <div className="text-sm font-bold text-amber-400">{tr('صافي تكلفة الاستكمال')}</div>
          <div className="text-4xl sm:text-5xl font-black tabular-nums mt-1" dir="ltr" style={{ textAlign: isEN() ? 'left' : 'right' }}><Money k={totals.net} /></div>
        </div>
        <div className="grid grid-cols-3 gap-2 max-w-2xl">
          {kpis.map((x) => (
            <button key={x.id} type="button" onClick={x.onClick} className={cx('rounded-2xl p-2.5 sm:p-3 text-start min-h-11 transition hover:bg-white/20', glass)} style={{ textShadow: 'none' }}>
              <div className="text-[11px] sm:text-xs font-bold text-slate-200 flex items-center gap-1"><x.icon size={13} className={x.warn ? 'text-amber-400' : 'text-slate-300'} aria-hidden="true" />{x.label}</div>
              <div className={cx('font-black tabular-nums text-sm sm:text-lg mt-0.5 truncate', x.warn && 'text-amber-300')}>{x.value}</div>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" style={{ textShadow: 'none' }}>
          <button type="button" onClick={() => go('entry')} className="min-h-12 px-5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center gap-2 shadow-lg"><PlusCircle size={20} aria-hidden="true" />{tr('سجّل مصروف')}</button>
          <button type="button" onClick={() => go('photos')} className={cx('min-h-12 px-4 rounded-2xl font-extrabold flex items-center gap-2 hover:bg-white/20', glass)}><Camera size={18} aria-hidden="true" />{tr('صور الموقع')}</button>
          <button type="button" onClick={() => go('progress')} className={cx('min-h-12 px-4 rounded-2xl font-extrabold flex items-center gap-2 hover:bg-white/20', glass)}><ListChecks size={18} aria-hidden="true" />{tr('تقدم الأعمال')}</button>
        </div>
      </div>
    </section>
  );
}

// ملاحظات ذكية: أهم 3 حاجات تستاهل تعرفها النهارده
function SmartInsights({ totals, pay, byPhase }) {
  const { data, go } = useApp();
  const { t, fmt } = useTheme();
  const items = useMemo(() => {
    const out = [];
    const owing = pay.rows.filter((r) => r.balance > 0 && r.partyId).sort((a, b) => b.balance - a.balance);
    if (owing.length) {
      const top = data.parties.find((x) => x.id === owing[0].partyId);
      out.push({ id: 'owe', icon: Wallet, tone: 'warn', text: `${tr('عليك')} ${fmt.money(pay.payables)} ${tr('لـ')} ${fmt.num(owing.length)} ${tr('طرف')}${top ? ` — ${tr('أكبرهم')} ${top.name}` : ''}`, go: 'payables' });
    }
    const over = byPhase.filter((r) => r.over > 0);
    if (over.length) out.push({ id: 'over', icon: AlertTriangle, tone: 'bad', text: `${over[0].id} ${over[0].short}: ${tr('عدّت الميزانية بـ')} ${fmt.money(over[0].over)}`, go: 'phases' });
    const since = daysAgoISO(7);
    const week = sumKurush(data.entries.filter((e) => e.date >= since), signedTotal);
    if (week > 0) out.push({ id: 'week', icon: TrendingUp, tone: 'info', text: `${tr('صرفت')} ${fmt.money(week)} ${tr('في آخر 7 أيام')}`, go: 'ledger' });
    const topPhase = byPhase.filter((r) => r.id !== UNASSIGNED && r.net > 0).sort((a, b) => b.net - a.net)[0];
    if (topPhase && totals.net > 0) out.push({ id: 'phase', icon: Layers, tone: 'info', text: `${tr('أكبر صرف في')} ${topPhase.id} ${topPhase.short} — ${fmt.num(Math.round((topPhase.net / totals.net) * 100))}% ${tr('من الإجمالي')}`, go: 'phases' });
    return out.slice(0, 3);
  }, [data, pay, byPhase, totals, fmt]);
  if (!items.length) return null;
  const tone = { warn: 'bg-amber-100 text-amber-800', bad: 'bg-red-100 text-red-700', info: 'bg-blue-100 text-blue-800' };
  return (
    <Card className="space-y-2">
      <h3 className="font-extrabold flex items-center gap-2"><Sparkles size={18} className="text-amber-500" aria-hidden="true" />{tr('ملاحظات ذكية')}</h3>
      <ul className="divide-y divide-slate-200">
        {items.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => go(x.go)} className="w-full min-h-12 py-2 flex items-center gap-3 text-start">
              <span className={cx('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', tone[x.tone])}><x.icon size={18} aria-hidden="true" /></span>
              <span className="flex-1 min-w-0 text-sm font-bold">{x.text}</span>
              <ChevronLeft size={18} className={cx('shrink-0 ltr:rotate-180', t.cardMuted)} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DashboardPage() {
  const { data, go } = useApp();
  const { t, fmt } = useTheme();
  const [showMore, setShowMore] = useState(false);
  const totals = useMemo(() => selectTotals(data.entries, data.settings), [data]);
  const pay = useMemo(() => selectPayables(data), [data]);
  const tasks = data.settings.tasks || [];
  const prog = useMemo(() => selectTaskProgress(tasks), [tasks]);
  const byCat = useMemo(() => selectByCategory(data.entries), [data.entries]);
  const byPhase = useMemo(() => selectByPhase(data.entries, data.settings), [data]);
  const series = useMemo(() => selectCumulativeSeries(data.entries), [data.entries]);
  const recent = useMemo(() => selectRecent(data.entries, 5), [data.entries]);
  const pieData = byCat.filter((c) => c.net > 0).map((c) => ({ ...c, value: c.net }));
  const barData = byPhase.filter((p) => p.id !== UNASSIGNED || p.net !== 0).map((p) => ({ id: p.id === UNASSIGNED ? tr("غير مُخصَّص") : p.id, label: p.short, value: p.net }));

  return (
    <div className="space-y-4">
      <DashboardHero totals={totals} pay={pay} prog={prog} hasTasks={tasks.length > 0} />
      {data.entries.length === 0 ? (
        <EmptyState icon={Building2} title={tr("لا توجد قيود بعد")} text={tr("ابدأ بتسجيل أول مصروف بالصوت أو بالكتابة، وستظهر الأرقام والرسوم هنا فوراً.")} onAction={() => go('entry')} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <SmartInsights totals={totals} pay={pay} byPhase={byPhase} />
          <Card>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-extrabold">{tr("آخر القيود")}</h3>
              <Btn size="sm" onClick={() => go('ledger')} icon={ChevronLeft}>{tr("السجل")}</Btn>
            </div>
            <div className="space-y-2">{recent.slice(0, 3).map((e) => <EntryCard key={e.id} e={e} data={data} compact />)}</div>
          </Card>
        </div>
      )}
      <RecentPhotosCard />
      <button type="button" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore}
        className={cx('w-full min-h-12 rounded-2xl font-extrabold flex items-center justify-center gap-2', t.btnSecondary)}>
        <BarChart3 size={18} aria-hidden="true" />{showMore ? tr('إخفاء التفاصيل والتحليلات') : tr('التفاصيل والتحليلات')}
        <ChevronDown size={18} className={cx('transition-transform', showMore && 'rotate-180')} aria-hidden="true" />
      </button>
      {showMore && (
        <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={FileText} label={tr("إجمالي مصروفات الاستكمال")} k={totals.gross} />
        <StatCard icon={RotateCcw} label={tr("المرتجعات والخصومات")} k={totals.reductions} />
        <StatCard icon={Building2} label={tr("القيمة التأسيسية")} k={totals.baseline} hint={tr("الأرض + الهيكل الخرساني")} />
        <StatCard icon={Layers} label={tr("القيمة التراكمية للعمارة")} k={totals.cumulative} hint={tr("التأسيسية + صافي الاستكمال")} />
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className={cx('text-xs font-bold p-2 tabular-nums', t.inset)}>
          {fmt.money(totals.baseline)} + {fmt.money(totals.net)} = {fmt.money(totals.cumulative)}
          {' '}{totals.baseline + totals.net === totals.cumulative ? <CheckCircle2 size={14} className={cx('inline', t.okText)} aria-label={tr("المعادلة متطابقة")} /> : <XCircle size={14} className="inline text-red-700" />}
        </div>
      </Card>

      {data.entries.length === 0 ? (
        <EmptyState icon={Building2} title={tr("لا توجد قيود بعد")} text={tr("ابدأ بتسجيل أول مصروف بالصوت أو بالكتابة، وستظهر الأرقام والرسوم هنا فوراً.")} onAction={() => go('entry')} />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <Card>
              <h3 className="font-extrabold mb-2">{tr("الصافي حسب الفئة")}</h3>
              <div className="flex flex-col sm:flex-row items-center gap-3">
                <div className="w-48 h-48" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pieData} dataKey="value" nameKey="label" innerRadius={45} outerRadius={85} stroke="#ffffff" strokeWidth={2} isAnimationActive={false}>
                        {pieData.map((d) => <Cell key={d.id} fill={CATEGORY_COLORS[d.id]} />)}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="flex-1 w-full space-y-2">
                  {byCat.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 text-sm font-bold">
                      <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: CATEGORY_COLORS[c.id] }} aria-hidden="true" />{c.label}</span>
                      <span className="tabular-nums">{fmt.money(c.net)} <span className={t.cardMuted}>({totals.net ? fmt.num(Math.round((c.net / totals.net) * 100)) : 0}%)</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
            <Card>
              <h3 className="font-extrabold mb-2">{tr("الصافي حسب المرحلة")}</h3>
              <div className="h-56" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="id" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#94a3b8' }} tickLine={false} />
                    <YAxis tickFormatter={(v) => compactEGP(v, fmt.numerals)} tick={{ fill: '#334155', fontSize: 11 }} width={56} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
                    <Bar dataKey="value" name={tr("الصافي")} fill="#1d6fc9" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className={cx('text-xs mt-1 font-semibold', t.cardMuted)}>{tr("P5 تشطيب الواجهة: جنبين فقط")}</p>
            </Card>
          </div>
          <Card>
            <h3 className="font-extrabold mb-2">{tr("الصرف التراكمي عبر الزمن")}</h3>
            <div className="h-56" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="date" tickFormatter={(d) => formatDateShort(d, fmt.numerals)} tick={{ fill: '#334155', fontSize: 11 }} axisLine={{ stroke: '#94a3b8' }} tickLine={false} minTickGap={16} />
                  <YAxis tickFormatter={(v) => compactEGP(v, fmt.numerals)} tick={{ fill: '#334155', fontSize: 11 }} width={56} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(d) => fmt.date(d)} />} />
                  <Line type="monotone" dataKey="net" name={tr("الصافي التراكمي")} stroke="#1d6fc9" strokeWidth={2} dot={{ r: 4, fill: '#1d6fc9', stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      )}
        </div>
      )}
    </div>
  );
}

// --- 8.2 الإدخال ---
const ENTRY_EXAMPLES = ['30 ألف طوب أحمر سعر الألف 2100', 'نقلة رمل 1800 من الحاج سيد', 'يومية 3 عمال نظافة 400 للواحد', 'مرتجع 2000 طوبة'];

function EntryPage() {
  const { data, entryState, setEntryState, speech, commitDraft, addEntry, go , online } = useApp();
  const { t } = useTheme();
  const { tab, text, drafts } = entryState;
  const set = (patch) => setEntryState((s) => ({ ...s, ...patch }));
  const textRef = useRef(null);
  const analyze = () => {
    const ds = parseText(text, { entries: data.entries, parties: data.parties });
    set({ drafts: ds.map((d) => ({ ...d, key: uid('d') })) });
  };
  const approve = (idx) => {
    const res = commitDraft(drafts[idx]);
    if (res.ok) {
      const rest = drafts.filter((_, i) => i !== idx);
      set({ drafts: rest, text: rest.length ? rest.map((d) => d.rawText).join('\n') : '' });
    } else {
      const d = cloneDraft(drafts[idx]);
      d.flags = { ...d.flags, commit: res.errors.join(' · ') };
      set({ drafts: drafts.map((x, i) => (i === idx ? d : x)) });
    }
  };
  const approveAll = () => {
    // يعتمد بالترتيب؛ ما يفشل يبقى ظاهراً
    const remaining = [];
    // المرتجعات والخصومات تُعتمد فرادى لأن كل اعتماد يغيّر أرصدة الفواتير
    drafts.forEach((d) => { if (d.type !== 'expense' || draftBlockers(d).length || !commitDraft(d, { silent: true }).ok) remaining.push(d); });
    set({ drafts: remaining, text: remaining.map((d) => d.rawText).join('\n') });
  };
  const items = useMemo(() => [...new Set(data.entries.map((e) => e.item).filter(Boolean))], [data.entries]);
  const readyCount = drafts.filter((d) => d.type === 'expense' && !draftBlockers(d).length).length;

  return (
    <div className="space-y-4">
      <PageHeader title={tr("إدخال قيد")} subtitle={tr("اكتب أو تكلّم بالعامية — كل سطر قيد مستقل")} icon={PlusCircle} />
      <datalist id="bl-items">{items.map((i) => <option key={i} value={i} />)}</datalist>
      <div className="grid grid-cols-2 gap-2" role="tablist">
        <Chip active={tab === 'smart'} onClick={() => set({ tab: 'smart' })} className="min-h-12 text-base"><Mic size={18} aria-hidden="true" />{tr("إدخال ذكي")}</Chip>
        <Chip active={tab === 'manual'} onClick={() => set({ tab: 'manual' })} className="min-h-12 text-base"><Keyboard size={18} aria-hidden="true" />{tr("إدخال يدوي")}</Chip>
      </div>

      {tab === 'smart' ? (
        <>
          <Card className="space-y-3">
            <label htmlFor="smart-text" className="text-sm font-bold block">{tr("النص")}</label>
            <textarea
              id="smart-text" ref={textRef} rows={4} value={text}
              onChange={(e) => set({ text: e.target.value })}
              placeholder={'مثال:\n30 ألف طوب أحمر سعر الألف 2100\nاكرامية للعمال مية وخمسين'}
              className={cx(t.input, 'w-full p-3 text-lg leading-relaxed resize-y')}
            />
            {speech.listening && (
              <div className={cx('rounded-xl p-3 text-base font-bold flex items-center gap-2', t.warnBox)} aria-live="polite">
                <Mic size={18} className="animate-pulse" aria-hidden="true" />{tr("بنسمعك…")} {speech.interim && <span className="font-normal">«{speech.interim}»</span>}
              </div>
            )}
            {speech.error && <div className={cx('rounded-xl p-3 text-sm font-bold flex items-start gap-2', t.dangerBox)} role="alert"><MicOff size={18} className="shrink-0" aria-hidden="true" />{tr(speech.error)}</div>}
            {speech.supported && !online && (
              <div className={cx('rounded-xl p-3 text-sm font-semibold flex items-start gap-2', t.inset)} role="status">
                <WifiOff size={18} className="shrink-0" aria-hidden="true" />{tr('الميكروفون متوقف لأن مفيش إنترنت (التعرّف على الصوت محتاج نت). الكتابة شغالة عادي والقيود بتتحفظ.')}
              </div>
            )}
            {!speech.supported && (
              <div className={cx('rounded-xl p-3 text-sm font-semibold flex items-start gap-2', t.inset)}>
                <Info size={18} className="shrink-0" aria-hidden="true" />{tr("متصفحك لا يدعم التعرّف على الصوت داخل الصفحة. اضغط زر الميكروفون في لوحة مفاتيح الموبايل واتكلّم داخل خانة النص")}.
              </div>
            )}
            <div className="flex gap-2">
              <Btn variant="primary" size="lg" icon={Calculator} className="flex-1" onClick={analyze} disabled={!text.trim()}>{tr("تحليل")}</Btn>
              {speech.supported && (
                <Btn size="lg" variant={speech.listening ? 'danger' : 'dark'} disabled={!online && !speech.listening} icon={speech.listening ? MicOff : Mic} onClick={() => (speech.listening ? speech.stop() : speech.start())} aria-label={speech.listening ? tr("إيقاف التسجيل") : tr("تسجيل بالصوت")}>
                  {speech.listening ? tr("إيقاف") : tr("تكلّم")}
                </Btn>
              )}
              {text && <Btn size="lg" icon={X} onClick={() => set({ text: '', drafts: [] })} aria-label={tr("مسح النص")} />}
            </div>
            {!text && (
              <div className="flex flex-wrap gap-2">
                {ENTRY_EXAMPLES.map((ex) => <button key={ex} type="button" className={cx('min-h-11 px-3 rounded-xl text-sm font-semibold', t.btnSecondary)} onClick={() => set({ text: ex })}>{ex}</button>)}
              </div>
            )}
          </Card>
          {drafts.length > 1 && readyCount > 0 && (
            <Btn variant="primary" icon={Check} className="w-full" onClick={approveAll}>{tr("اعتماد الجاهز")} ({readyCount})</Btn>
          )}
          {drafts.map((d, i) => (
            <ConfirmCard key={d.key || i} draft={d} data={data} index={i} total={drafts.length}
              onChange={(nd) => set({ drafts: drafts.map((x, j) => (j === i ? { ...nd, key: d.key } : x)) })}
              onApprove={() => approve(i)}
              onDiscard={() => { const rest = drafts.filter((_, j) => j !== i); set({ drafts: rest, text: rest.map((x) => x.rawText).join('\n') }); }} />
          ))}
        </>
      ) : (
        <Card>
          <EntryForm data={data} onSubmit={(entry, newParty, instant, payInfo) => { addEntry(entry, newParty, instant, payInfo); go('ledger'); }} />
        </Card>
      )}
    </div>
  );
}

// --- 8.3 السجل العام ---
const EMPTY_FILTERS = { search: '', category: '', phase: '', type: '', partyId: '', payStatus: '', from: '', to: '' };
function LedgerPage() {
  const { data, openEdit, requestDelete, openReduce, go } = useApp();
  const { t, fmt } = useTheme();
  const [f, setF] = useState(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const list = useMemo(() => {
    const l = filterEntries(data.entries, f, data.parties);
    // فلتر حالة الدفع — للمصروفات فقط
    return f.payStatus ? l.filter((e) => entryPayStatus(e, data) === f.payStatus) : l;
  }, [data, f]);
  const net = sumKurush(list, signedTotal);
  const active = Object.entries(f).filter(([k, v]) => k !== 'search' && v).length;
  const partyName = (id) => data.parties.find((p) => p.id === id)?.name || '';

  return (
    <div className="space-y-4">
      <PageHeader title={tr("السجل العام")} subtitle={`${fmt.num(data.entries.length)} ${tr("قيد")}`} icon={List} />
      <Card className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search size={18} className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-600" aria-hidden="true" />
            <TextInput value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} placeholder={tr("ابحث: طوب، الحاج سيد، 2100…")} className="ps-10" aria-label={tr("بحث")} />
          </div>
          <Btn icon={Filter} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>{active ? `${tr("فلاتر")} (${fmt.num(active)})` : tr("فلاتر")}</Btn>
        </div>
        {(showFilters || active > 0) && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} aria-label={tr("الفئة")}>
              <option value="">{tr("كل الفئات")}</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
            <Select value={f.phase} onChange={(e) => setF({ ...f, phase: e.target.value })} aria-label={tr("المرحلة")}>
              <option value="">{tr("كل المراحل")}</option>{PHASES.map((p) => <option key={p.id} value={p.id}>{p.id} {p.short}</option>)}<option value={UNASSIGNED}>{UNASSIGNED_LABEL}</option>
            </Select>
            <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} aria-label={tr("النوع")}>
              <option value="">{tr("كل الأنواع")}</option>{ENTRY_TYPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </Select>
            <Select value={f.partyId} onChange={(e) => setF({ ...f, partyId: e.target.value })} aria-label={tr("الطرف")}>
              <option value="">{tr("كل الأطراف")}</option>{data.parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
            <Select value={f.payStatus} onChange={(e) => setF({ ...f, payStatus: e.target.value })} aria-label={tr("حالة الدفع")}>
              <option value="">{tr("كل حالات الدفع")}</option>{PAY_STATUSES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </Select>
            <TextInput type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} aria-label={tr("من تاريخ")} />
            <TextInput type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} aria-label={tr("إلى تاريخ")} />
            {active > 0 && <Btn size="sm" icon={RotateCcw} className="col-span-2 lg:col-span-1" onClick={() => setF({ ...EMPTY_FILTERS, search: f.search })}>{tr("مسح الفلاتر")}</Btn>}
          </div>
        )}
        <div className={cx('flex justify-between text-sm font-bold', t.cardMuted)}>
          <span>{fmt.num(list.length)} {tr("نتيجة")}</span>
          <span>{tr("الصافي")}: <Money k={net} /></span>
        </div>
      </Card>

      {data.entries.length === 0 ? (
        <EmptyState icon={List} title={tr("السجل فارغ")} text={tr("كل قيد تعتمده يظهر هنا مع إمكانية التعديل والحذف والمرتجع.")} onAction={() => go('entry')} />
      ) : list.length === 0 ? (
        <EmptyState icon={Search} title={tr("لا توجد نتائج")} text={tr("جرّب كلمة بحث أخرى أو امسح الفلاتر.")} actionLabel={tr("مسح البحث والفلاتر")} onAction={() => setF(EMPTY_FILTERS)} />
      ) : (
        <>
          <div className="space-y-2 lg:hidden">
            {list.map((e) => <EntryCard key={e.id} e={e} data={data} onEdit={openEdit} onDelete={requestDelete} onReduce={openReduce} />)}
          </div>
          <Card className="hidden lg:block p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className={cx('text-start border-b-2', t.divider)}>
                <tr className="font-extrabold">
                  {[tr("التاريخ"), tr("الصنف"), tr("الكمية"), tr("سعر الوحدة"), tr("الإجمالي"), tr("الفئة"), tr("المرحلة"), tr("الطرف"), ''].map((h) => <th key={h} className="p-2 whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {list.map((e) => {
                  const bal = e.type === 'expense' ? entryBalance(data.entries, e) : null;
                  return (
                    <tr key={e.id} className={cx('border-b align-top', t.divider)}>
                      <td className="p-2">{fmt.date(e.date)}</td>
                      <td className="p-2"><div className="font-bold">{e.item}</div><div className="flex gap-1 mt-1"><TypeBadge type={e.type} />{e.partyId && entryPayStatus(e, data) !== 'paid' && <PayStatusBadge status={entryPayStatus(e, data)} />}{e.isDemo && <Badge>{tr("تجريبي")}</Badge>}</div>{e.notes && <div className={cx('text-xs', t.cardMuted)}>{tr(e.notes)}</div>}</td>
                      <td className="p-2 whitespace-nowrap tabular-nums">{e.quantity ? `${fmt.num(e.quantity)} ${tr(e.unit || '')}` : '—'}</td>
                      <td className="p-2 whitespace-nowrap tabular-nums">{e.unitPrice !== null && e.unitPrice !== undefined ? fmt.money(e.unitPrice) : '—'}</td>
                      <td className={cx('p-2 whitespace-nowrap tabular-nums font-extrabold', e.type !== 'expense' ? t.dangerText : '')}>{e.type !== 'expense' ? '−' : ''}{fmt.money(e.total)}{bal && bal.reducedValue > 0 && <div className={cx('text-xs', t.warnText)}>{tr("صافي")} {fmt.money(e.total - bal.reducedValue)}</div>}</td>
                      <td className="p-2"><CategoryBadge category={e.category} /></td>
                      <td className="p-2"><PhaseBadge phase={e.phase} /></td>
                      <td className="p-2">{partyName(e.partyId) || '—'}</td>
                      <td className="p-2">
                        <div className="flex gap-1 justify-end">
                          <button type="button" className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center', t.btnSecondary)} onClick={() => openEdit(e)} aria-label={tr("تعديل")} title={tr("تعديل")}><Pencil size={16} /></button>
                          {e.type === 'expense' && bal.value > 0 && <button type="button" className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center', t.btnSecondary)} onClick={() => openReduce(e)} aria-label={tr("مرتجع أو خصم")} title={tr("مرتجع/خصم")}><RotateCcw size={16} /></button>}
                          <button type="button" className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center', t.btnSecondary)} onClick={() => requestDelete(e)} aria-label={tr("حذف")} title={tr("حذف")}><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}

// --- 8.4 المراحل والميزانية ---
function PhasesPage() {
  const { data, updateSettings, go } = useApp();
  const { t, fmt, sizes } = useTheme();
  const rows = useMemo(() => selectByPhase(data.entries, data.settings), [data]);
  const [editing, setEditing] = useState(null);
  const [budgetK, setBudgetK] = useState(null);
  const totalBudget = PHASE_IDS.reduce((s, p) => s + (data.settings.phaseBudgets[p] || 0), 0);
  const totalNet = rows.reduce((s, r) => s + r.net, 0);

  return (
    <div className="space-y-4">
      <PageHeader title={tr("المراحل والميزانية")} subtitle={tr("الميزانية تقديرية وقابلة للتعديل")} icon={Layers} />
      <Card className="grid grid-cols-2 gap-3">
        <div><div className={cx('text-sm font-bold', t.cardMuted)}>{tr("إجمالي الميزانية")}</div><div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={totalBudget} /></div></div>
        <div><div className={cx('text-sm font-bold', t.cardMuted)}>{tr("إجمالي الصافي")}</div><div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={totalNet} /></div></div>
      </Card>
      {rows.map((r) => {
        if (r.id === UNASSIGNED && r.count === 0) return null;
        return (
          <Card key={r.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {r.id !== UNASSIGNED && <Badge>{r.id}</Badge>}
                  <h3 className="font-extrabold text-lg">{r.name}</h3>
                </div>
                {r.restriction && (
                  <div className="mt-2 inline-flex items-center gap-2 rounded-xl px-3 py-1 bg-amber-500 text-slate-900 font-black text-sm border-2 border-slate-900">
                    <AlertTriangle size={16} aria-hidden="true" />{r.restriction} ({tr("واجهتين) — لا تشمل باقي الجوانب")}
                  </div>
                )}
              </div>
              <div className="text-end shrink-0">
                <div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={r.net} /></div>
                <div className={cx('text-xs', t.cardMuted)}>{fmt.num(r.count)} {tr("قيد")}</div>
              </div>
            </div>
            {r.id !== UNASSIGNED && (
              <>
                <ProgressBar pct={r.pct} status={r.status} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
                  <span>
                    {r.pct === null ? tr("لا توجد ميزانية") : `${fmt.num(Math.round(r.pct))}% ${tr("من الميزانية")}`}
                    {r.status === 'warn' && <span className={cx('ms-2', t.warnText)}>· {tr("اقتربت من الحد")}</span>}
                  </span>
                  {r.over > 0 && <span className={cx('inline-flex items-center gap-1', t.dangerText)}><AlertTriangle size={16} aria-hidden="true" />{tr("تجاوز بـ")} <Money k={r.over} /></span>}
                </div>
                {editing === r.id ? (
                  <div className="flex gap-2 items-end">
                    <Field label={tr("الميزانية (ج.م)")} className="flex-1"><MoneyInput k={budgetK} onChange={setBudgetK} /></Field>
                    <Btn variant="primary" icon={Check} onClick={() => { updateSettings({ phaseBudgets: { ...data.settings.phaseBudgets, [r.id]: Math.max(0, budgetK || 0) } }); setEditing(null); }}>{tr("حفظ")}</Btn>
                    <Btn onClick={() => setEditing(null)}>{tr("إلغاء")}</Btn>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className={cx('text-sm', t.cardMuted)}>{tr("الميزانية")}: <Money k={r.budget} /></span>
                    <Btn size="sm" icon={Pencil} onClick={() => { setEditing(r.id); setBudgetK(r.budget); }}>{tr("تعديل الميزانية")}</Btn>
                  </div>
                )}
              </>
            )}
            <div className="grid grid-cols-3 gap-2">
              {r.byCategory.map((c) => (
                <div key={c.id} className={cx('p-2 text-center', t.inset)}>
                  <div className="text-xs font-bold flex items-center justify-center gap-1"><span className="w-2.5 h-2.5 rounded-full" style={{ background: CATEGORY_COLORS[c.id] }} aria-hidden="true" />{CATEGORY_LABEL[c.id]}</div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5">{fmt.money(c.net, { currency: false })}</div>
                </div>
              ))}
            </div>
          </Card>
        );
      })}
      {data.entries.length === 0 && <EmptyState icon={Layers} title={tr("لا توجد مصروفات على المراحل")} text={tr("سجّل أول قيد وحدّد مرحلته لتتابع الميزانية.")} onAction={() => go('entry')} />}
    </div>
  );
}

// --- 8.5 المواد ---
function MaterialsPage() {
  const { data: appData, go } = useApp();
  const data = useContext(ViewDataCtx) || appData; // التكلفة المتوقعة بتعرض نفس الصفحة ببيانات مُسقطة
  const { t, fmt } = useTheme();
  const groups = useMemo(() => selectMaterials(data.entries), [data.entries]);
  const tot = groups.reduce((s, g) => ({ gross: s.gross + g.gross, red: s.red + g.reductions, net: s.net + g.net }), { gross: 0, red: 0, net: 0 });
  if (!groups.length) return (<div className="space-y-4"><PageHeader title={tr("المواد")} icon={Package} /><EmptyState icon={Package} title={tr("لا توجد مواد مسجّلة")} text={tr("سجّل مشتريات الطوب والأسمنت والرمل وستُجمَّع هنا حسب الصنف.")} onAction={() => go('entry')} /></div>);
  return (
    <div className="space-y-4">
      <PageHeader title={tr("المواد")} subtitle={tr("مجمّعة حسب الصنف مع متوسط السعر المرجّح")} icon={Package} />
      <Card className="grid grid-cols-3 gap-2 text-center">
        <div><div className={cx('text-xs font-bold', t.cardMuted)}>{tr("الإجمالي")}</div><div className="font-extrabold tabular-nums"><Money k={tot.gross} /></div></div>
        <div><div className={cx('text-xs font-bold', t.cardMuted)}>{tr("مرتجع/خصم")}</div><div className={cx('font-extrabold tabular-nums', t.dangerText)}><Money k={tot.red} /></div></div>
        <div><div className={cx('text-xs font-bold', t.cardMuted)}>{tr("الصافي")}</div><div className="font-extrabold tabular-nums"><Money k={tot.net} /></div></div>
      </Card>
      <div className="space-y-2 lg:hidden">
        {groups.map((g) => (
          <Card key={g.key} className="space-y-2">
            <div className="flex justify-between gap-2"><div className="font-extrabold break-words min-w-0">{g.item}</div><div className="font-extrabold tabular-nums shrink-0"><Money k={g.net} /></div></div>
            <div className="flex flex-wrap gap-1">{g.phases.map((p) => <PhaseBadge key={p} phase={p} />)}</div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className={t.cardMuted}>{tr("الكمية")}</dt><dd className="font-bold tabular-nums">{fmt.num(g.netQty)} {tr(g.unit)}{g.returnedQty > 0 && <span className={cx('text-xs', t.cardMuted)}> ({tr("اشترينا")} {fmt.num(g.qty)})</span>}</dd>
              <dt className={t.cardMuted}>{tr("متوسط سعر الوحدة")}</dt><dd className="font-bold tabular-nums">{g.avgPrice !== null ? formatMoneyApprox(g.avgPrice, fmt.numerals) : '—'}</dd>
              <dt className={t.cardMuted}>{tr("الإجمالي")}</dt><dd className="font-bold tabular-nums"><Money k={g.gross} /></dd>
              <dt className={t.cardMuted}>{tr("الخصم والمرتجع")}</dt><dd className={cx('font-bold tabular-nums', g.reductions ? t.dangerText : '')}><Money k={g.reductions} /></dd>
            </dl>
          </Card>
        ))}
      </div>
      <Card className="hidden lg:block p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className={cx('border-b-2 text-start', t.divider)}>
            <tr className="font-extrabold">{[tr("الصنف"), tr("المراحل"), tr("الكمية"), tr("الوحدة"), tr("متوسط سعر الوحدة (مرجّح)"), tr("الإجمالي"), tr("الخصم والمرتجع"), tr("الصافي")].map((h) => <th key={h} className="p-3 whitespace-nowrap">{h}</th>)}</tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.key} className={cx('border-b', t.divider)}>
                <td className="p-3 font-bold">{g.item}</td>
                <td className="p-3"><div className="flex flex-wrap gap-1">{g.phases.map((p) => <PhaseBadge key={p} phase={p} />)}</div></td>
                <td className="p-3 tabular-nums">{fmt.num(g.netQty)}{g.returnedQty > 0 && <div className={cx('text-xs', t.cardMuted)}>{tr("اشترينا")} {fmt.num(g.qty)} · {tr("رجّعنا")} {fmt.num(g.returnedQty)}</div>}</td>
                <td className="p-3">{tr(g.unit) || '—'}</td>
                <td className="p-3 tabular-nums">{g.avgPrice !== null ? formatMoneyApprox(g.avgPrice, fmt.numerals) : '—'}</td>
                <td className="p-3 tabular-nums"><Money k={g.gross} /></td>
                <td className={cx('p-3 tabular-nums', g.reductions ? t.dangerText : '')}><Money k={g.reductions} /></td>
                <td className="p-3 tabular-nums font-extrabold"><Money k={g.net} /></td>
              </tr>
            ))}
            <tr className="font-black"><td className="p-3" colSpan={5}>{tr("المجموع")}</td><td className="p-3 tabular-nums"><Money k={tot.gross} /></td><td className="p-3 tabular-nums"><Money k={tot.red} /></td><td className="p-3 tabular-nums"><Money k={tot.net} /></td></tr>
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// --- 8.6 العمالة ---
function LaborPage() {
  const { data: appData, go } = useApp();
  const data = useContext(ViewDataCtx) || appData; // التكلفة المتوقعة بتعرض نفس الصفحة ببيانات مُسقطة
  const { t, fmt } = useTheme();
  const lab = useMemo(() => selectLabor(data.entries, data.parties), [data]);
  const [open, setOpen] = useState(null);
  if (!lab.byPhase.length) return (<div className="space-y-4"><PageHeader title={tr("العمالة")} icon={HardHat} /><EmptyState icon={HardHat} title={tr("لا توجد مصنعيات أو يوميات")} text={tr("سجّل دفعات المقاولين ويوميات العمال وستُجمَّع هنا.")} onAction={() => go('entry')} /></div>);
  return (
    <div className="space-y-4">
      <PageHeader title={tr("العمالة")} subtitle={`${tr("الإجمالي")}: ${fmt.money(lab.total)}`} icon={HardHat} />
      <SectionTitle icon={Layers}>{tr("حسب المرحلة")}</SectionTitle>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {lab.byPhase.map((r) => (
          <Card key={r.id}>
            <div className="flex justify-between gap-2 items-start">
              <div className="min-w-0"><div className="flex items-center gap-2 flex-wrap">{r.id !== UNASSIGNED && <Badge>{r.id}</Badge>}<span className="font-extrabold">{r.name}</span></div><div className={cx('text-xs mt-1', t.cardMuted)}>{fmt.num(r.count)} {tr("قيد")}</div></div>
              <div className="font-extrabold tabular-nums shrink-0"><Money k={r.net} /></div>
            </div>
          </Card>
        ))}
      </div>
      <SectionTitle icon={Users}>{tr("حسب المقاول / العامل")}</SectionTitle>
      <div className="space-y-2">
        {lab.byParty.map((r) => (
          <Card key={r.id}>
            <button type="button" className="w-full flex justify-between gap-2 items-center min-h-11 text-start" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
              <div className="min-w-0"><div className="font-extrabold">{r.name}</div><div className={cx('text-xs', t.cardMuted)}>{r.kind ? PARTY_KIND_LABEL[r.kind] : ''} · {fmt.num(r.count)} {tr("قيد")} · {r.phases.join(tr("، ")) || UNASSIGNED_LABEL}</div></div>
              <div className="flex items-center gap-2 shrink-0"><span className="font-extrabold tabular-nums"><Money k={r.net} /></span>{open === r.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</div>
            </button>
            {open === r.id && <div className="mt-2 space-y-2">{r.entries.sort(sortNewestFirst).map((e) => <EntryCard key={e.id} e={e} data={data} compact />)}</div>}
          </Card>
        ))}
      </div>
    </div>
  );
}

// --- 8.7 النثريات ---
function MiscPage() {
  const { data: appData, go } = useApp();
  const data = useContext(ViewDataCtx) || appData; // التكلفة المتوقعة بتعرض نفس الصفحة ببيانات مُسقطة
  const { t, fmt, sizes } = useTheme();
  const m = useMemo(() => selectMisc(data.entries), [data.entries]);
  return (
    <div className="space-y-4">
      <PageHeader title={tr("النثريات")} subtitle={tr("قائمة يومية مجمّعة بالتاريخ")} icon={Coffee} />
      <div className="grid grid-cols-2 gap-3">
        <Card><div className={cx('text-sm font-bold', t.cardMuted)}>{tr("هذا الأسبوع")}</div><div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={m.weekTotal} /></div><div className={cx('text-xs', t.cardMuted)}>{tr("من السبت")} {formatDateShort(m.weekStart, fmt.numerals)}</div></Card>
        <Card><div className={cx('text-sm font-bold', t.cardMuted)}>{tr("هذا الشهر")}</div><div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={m.monthTotal} /></div><div className={cx('text-xs', t.cardMuted)}>{tr("الإجمالي الكلي")}: {fmt.money(m.total)}</div></Card>
      </div>
      {m.days.length === 0 ? (
        <EmptyState icon={Coffee} title={tr("لا توجد نثريات")} text={tr("الشاي والإكراميات والمواصلات والعدّة تظهر هنا يوماً بيوم.")} onAction={() => go('entry')} />
      ) : m.days.map((d) => (
        <Card key={d.date}>
          <div className={cx('flex justify-between items-center pb-2 mb-2 border-b', t.divider)}>
            <span className="font-extrabold">{fmt.date(d.date, { weekday: true })}</span>
            <span className="font-extrabold tabular-nums"><Money k={d.net} /></span>
          </div>
          <ul className="space-y-1">
            {d.entries.map((e) => (
              <li key={e.id} className="flex justify-between gap-2 text-sm">
                <span className="min-w-0 break-words">{e.item}{e.notes ? <span className={t.cardMuted}> — {tr(e.notes)}</span> : null} {e.type !== 'expense' && <TypeBadge type={e.type} />}</span>
                <span className={cx('tabular-nums font-bold shrink-0', e.type !== 'expense' ? t.dangerText : '')}><Money k={signedTotal(e)} /></span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

// --- 8.8 التصدير والنسخ الاحتياطي ---
function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csvCell = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
// CSV بترميز UTF-8 مع BOM حتى يفتح Excel العربي سليماً
function buildCSV(data) {
  const partyName = (id) => data.parties.find((p) => p.id === id)?.name || '';
  const byId = new Map(data.entries.map((e) => [e.id, e]));
  const head = [tr("التاريخ"), tr("النوع"), tr("الصنف"), tr("الكمية"), tr("الوحدة"), tr("سعر الوحدة (ج.م)"), tr("الإجمالي (ج.م)"), tr("الأثر على الصافي (ج.م)"), tr("الفئة"), tr("المرحلة"), tr("الطرف"), tr("مرتبط بـ"), tr("ملاحظات"), tr("النص الأصلي"), tr("تجريبي")];
  const rows = [...data.entries].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt).map((e) => {
    const l = e.linkedEntryId ? byId.get(e.linkedEntryId) : null;
    return [
      e.date, TYPE_LABEL[e.type], e.item, e.quantity ?? '', e.unit || '',
      e.unitPrice !== null && e.unitPrice !== undefined ? fromKurush(e.unitPrice).toFixed(2) : '',
      fromKurush(e.total).toFixed(2), fromKurush(signedTotal(e)).toFixed(2),
      CATEGORY_LABEL[e.category], e.phase ? `${e.phase} ${getPhase(e.phase).short}` : UNASSIGNED_LABEL,
      partyName(e.partyId), l ? `${l.date} ${l.item}` : '', e.notes || '', e.rawText || '', e.isDemo ? tr("نعم") : '',
    ];
  });
  const t = selectTotals(data.entries, data.settings);
  const summary = [[], [tr("الملخص")], [tr("القيمة التأسيسية"), fromKurush(t.baseline).toFixed(2)], [tr("إجمالي المصروفات"), fromKurush(t.gross).toFixed(2)], [tr("المرتجعات والخصومات"), fromKurush(t.reductions).toFixed(2)], [tr("صافي الاستكمال"), fromKurush(t.net).toFixed(2)], [tr("القيمة التراكمية"), fromKurush(t.cumulative).toFixed(2)]];
  return `﻿${[head, ...rows, ...summary].map((r) => r.map(csvCell).join(',')).join('\r\n')}`;
}

function ExportPage() {
  const { data, restoreData, notify, startPrint, markBackup, cloudUid } = useApp();
  const { t, fmt } = useTheme();
  const fileRef = useRef(null);
  const [pending, setPending] = useState(null);
  const [pendingPhotos, setPendingPhotos] = useState([]);
  const [withPhotos, setWithPhotos] = useState(true);
  const [busy, setBusy] = useState(null);
  const saveBackup = async () => {
    setBusy(tr('جاري تجهيز النسخة الاحتياطية…'));
    try {
      const n = await downloadFullBackup(data, cloudUid, withPhotos);
      markBackup(); notify(withPhotos ? `${tr('تم حفظ النسخة الاحتياطية')} (${fmt.num(n)} ${tr('صورة')})` : tr('تم حفظ النسخة الاحتياطية'));
    } finally { setBusy(null); }
  };
  const doRestore = async () => {
    const photos = pendingPhotos;
    restoreData(pending); setPending(null); setPendingPhotos([]);
    if (!photos.length) return;
    setBusy(`${tr('جاري استعادة الصور…')} 0/${fmt.num(photos.length)}`);
    try {
      const n = await restorePhotos(photoStoreFor(cloudUid), photos, (k) => setBusy(`${tr('جاري استعادة الصور…')} ${fmt.num(k)}/${fmt.num(photos.length)}`));
      notify(`${tr('تمت استعادة الصور')}: ${fmt.num(n)}`);
    } catch (e) {
      notify(tr('تعذّرت استعادة بعض الصور'));
    } finally { setBusy(null); }
  };
  const [error, setError] = useState(null);
  const stamp = todayISO();
  const onFile = (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result).replace(/^﻿/, ''));
        const v = validateData(parsed);
        if (!v.ok) { setError(v.errors); return; }
        const photos = Array.isArray(parsed.photos) ? parsed.photos : [];
        delete parsed.photos; // الصور مكانها مخزن الصور، مش بيانات الحسابات
        setError(null); setPendingPhotos(photos); setPending(migrate(parsed));
      } catch (e) {
        setError([tr("الملف ليس JSON صالحاً")]);
      }
    };
    reader.onerror = () => setError([tr("تعذّرت قراءة الملف")]);
    reader.readAsText(file, 'utf-8');
  };
  return (
    <div className="space-y-4">
      <PageHeader title={tr("التصدير والنسخ الاحتياطي")} icon={Download} />
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><FileText size={18} aria-hidden="true" />{tr("ملف Excel (CSV")})</h3>
        <p className={cx('text-sm', t.cardMuted)}>{tr("كل القيود بترميز UTF-8 مع BOM حتى يظهر العربي سليماً عند فتحه في Excel مباشرة")}.</p>
        <Btn variant="primary" icon={Download} onClick={() => { downloadFile(`${tr("حسابات-العمارة")}-${stamp}.csv`, buildCSV(data), 'text/csv;charset=utf-8'); notify(tr("تم تصدير ملف CSV")); }} disabled={!data.entries.length}>{tr("تصدير CSV")}</Btn>
      </Card>
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><Database size={18} aria-hidden="true" />{tr("نسخة احتياطية كاملة (JSON")})</h3>
        <p className={cx('text-sm', t.cardMuted)}>{tr("تشمل القيود والأطراف والدفعات والإعدادات وصور الموقع. احفظها على Google Drive أو واتساب بشكل دوري، أو ابعتها لحد يفتحها على حسابه من «استعادة من ملف»")}.</p>
        <label className="flex items-center gap-2 text-sm font-bold min-h-11 cursor-pointer">
          <input type="checkbox" className="w-5 h-5" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
          {tr("ضمّن صور الموقع (الملف هيبقى أكبر)")}
        </label>
        <div className="flex flex-wrap gap-2">
          <Btn variant="dark" icon={Download} disabled={!!busy} onClick={saveBackup}>{tr("حفظ نسخة احتياطية")}</Btn>
          <Btn icon={Upload} disabled={!!busy} onClick={() => fileRef.current && fileRef.current.click()}>{tr("استعادة من ملف")}</Btn>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
        </div>
        {busy && <div className={cx('rounded-xl p-3 text-sm font-bold flex items-center gap-2', t.inset)} role="status" aria-live="polite"><RefreshCw size={16} className="animate-spin" aria-hidden="true" />{busy}</div>}
        {error && <ul className={cx('rounded-xl p-3 text-sm font-bold', t.dangerBox)} role="alert"><li>{tr("لم تتم الاستعادة — الملف غير صالح")}:</li>{error.map((e) => <li key={e}>• {tr(e)}</li>)}</ul>}
      </Card>
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><Printer size={18} aria-hidden="true" />{tr("تقرير PDF")}</h3>
        <p className={cx('text-sm', t.cardMuted)}>{tr("اطبع التقرير أو اختر \"حفظ كـ PDF\" من نافذة الطباعة: ترويسة المشروع، الملخص المالي، وجدول لكل مرحلة")}.</p>
        <Btn icon={Printer} onClick={() => startPrint(null)}>{tr("طباعة التقرير")}</Btn>
      </Card>
      <ConfirmDialog
        open={!!pending} title={tr("استعادة النسخة الاحتياطية")} danger confirmLabel={tr("استبدال البيانات")}
        message={pending ? `${tr("سيتم استبدال كل البيانات الحالية")} (${fmt.num(data.entries.length)} ${tr("قيد) بالنسخة المختارة")} (${fmt.num(pending.entries.length)} ${tr("قيد")}${tr("، ")}${fmt.num(pending.parties.length)} ${tr("طرف). يُنصح بحفظ نسخة من البيانات الحالية أولاً")}.${pendingPhotos.length ? ` ${tr("وهيتضاف")} ${fmt.num(pendingPhotos.length)} ${tr("صورة للموقع.")}` : ''}` : ''}
        onCancel={() => { setPending(null); setPendingPhotos([]); }} onConfirm={doRestore}
      />
    </div>
  );
}

// --- 8.9 الإعدادات ---
function ParserTestPanel() {
  const { t } = useTheme();
  const [results, setResults] = useState(null);
  const passed = results ? results.filter((r) => r.pass).length : 0;
  const show = (v) => (v === null || v === undefined ? '∅' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  return (
    <div className="space-y-3">
      <Btn variant="dark" icon={FlaskConical} onClick={() => setResults([
        ...runParserTests(),
        ...runMigrationTests().map((r) => ({ ...r, input: `[${tr('ترحيل')}] ${tr(r.name)}` })),
        ...runProjectionTests().map((r, i) => ({ ...r, name: `proj${i}`, input: `[${tr('التكلفة المتوقعة')}] ${i + 1}` })),
      ])}>{tr("اختبار المحلل")}</Btn>
      {results && (
        <div className="space-y-2">
          <div className={cx('font-black text-lg', passed === results.length ? t.okText : t.dangerText)}>{passed} / {results.length} {tr("نجحت")}</div>
          {results.map((r) => (
            <div key={r.name} className={cx('rounded-xl p-3 border-2', r.pass ? 'border-emerald-700' : 'border-red-700')}>
              <div className="font-bold flex items-start gap-2">
                <span className={cx('text-lg leading-none', r.pass ? t.okText : t.dangerText)} aria-label={r.pass ? tr("نجحت") : tr("فشلت")}>{r.pass ? '✓' : '✗'}</span>
                <span className="min-w-0 break-words">{r.input}{r.fixture && <span className={cx('text-xs font-semibold', t.cardMuted)}> ({tr("مع قيود")}: {({ bricks: tr("فاتورتَي طوب"), 'bricks+cement': tr("طوب + أسمنت"), sayed: tr('الحاج سيد'), 'sayed-credit': tr('الحاج سيد عليه 1800') })[r.fixture] || r.fixture})</span>}</span>
              </div>
              {!r.pass && (
                <ul className="mt-2 text-xs space-y-1" dir="ltr">
                  {r.checks.filter((c) => !c.pass).map((c) => <li key={c.field} className={t.dangerText}>{c.field}: expected {show(c.expected)} — got {show(c.actual)}</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// معادلة التحقق الدائمة: الصافي = المدفوع فعلياً + المستحقات − المقدمات
function PayablesCheckCard() {
  const { data } = useApp();
  const { t } = useTheme();
  const p = useMemo(() => selectPayables(data), [data]);
  return (
    <Card className={cx('space-y-2', p.ok ? '' : 'ring-4 ring-red-700')}>
      <h3 className="font-extrabold flex items-center gap-2"><Calculator size={18} aria-hidden="true" />{tr('معادلة المستحقات')}</h3>
      <div className={cx('p-3 text-sm font-bold tabular-nums space-y-1', t.inset)}>
        <div>{tr('الصافي')} = {tr('المدفوع فعلياً')} + {tr('المستحقات')} − {tr('المقدمات')}</div>
        <div dir="ltr" className="text-start"><Money k={p.net} /> = <Money k={p.paid} /> + <Money k={p.payables} /> − <Money k={p.advances} /></div>
      </div>
      {p.ok
        ? <div className={cx('text-sm font-bold flex items-center gap-2', t.okText)}><CheckCircle2 size={16} aria-hidden="true" />{tr('المعادلة متطابقة')}</div>
        : <div className="rounded-xl p-3 text-sm font-bold bg-red-700 text-white flex items-center gap-2" role="alert"><AlertTriangle size={16} aria-hidden="true" />{tr('فرق في المعادلة')}: <Money k={p.diff} /></div>}
    </Card>
  );
}

function SettingsPage() {
  const { data, updateSettings, clearDemo, clearAll, mode, updateParty, deleteParty } = useApp();
  const { t, fmt, lang, setLang } = useTheme();
  const [baselineK, setBaselineK] = useState(data.settings.baseline);
  const [confirmBaseline, setConfirmBaseline] = useState(false);
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [clearStep, setClearStep] = useState(0);
  const [clearText, setClearText] = useState('');
  const integrity = useMemo(() => selectIntegrity(data), [data]);
  const demoCount = data.entries.filter((e) => e.isDemo).length + data.parties.filter((p) => p.isDemo).length;

  return (
    <div className="space-y-4">
      <PageHeader title={tr("الإعدادات")} icon={SettingsIcon} />
      <AccountCard />
      <ProjectCard />
      <Card className="space-y-3">
        <h3 className="font-extrabold">{tr("القيمة التأسيسية")}</h3>
        <p className={cx('text-sm', t.cardMuted)}>{tr("قيمة الأرض والهيكل الخرساني فقط — منفصلة محاسبياً عن مصروفات الاستكمال")}.</p>
        <div className="flex gap-2 items-end">
          <Field label={tr("القيمة (ج.م)")} className="flex-1"><MoneyInput k={baselineK} onChange={setBaselineK} /></Field>
          <Btn variant="primary" disabled={!baselineK || baselineK === data.settings.baseline} onClick={() => setConfirmBaseline(true)}>{tr("حفظ")}</Btn>
        </div>
      </Card>
      <Card className="space-y-4">
        <h3 className="font-extrabold">{tr("العرض")}</h3>
        <Field label="اللغة / Language">
          <Segmented options={[{ id: 'ar', label: 'العربية' }, { id: 'en', label: 'English' }]} value={lang} onChange={setLang} />
        </Field>
        <BackgroundField />
        <Field label={tr("نوع الأرقام")}>
          <Segmented options={[{ id: 'latin', label: '1,234' }, { id: 'arabic', label: '١٬٢٣٤' }]} value={data.settings.numerals} onChange={(v) => updateSettings({ numerals: v })} />
        </Field>
        <Field label={tr("وضع الإضاءة العالية (للشمس)")}>
          <Segmented options={[{ id: false, label: tr("عادي") }, { id: true, label: tr("إضاءة عالية") }]} value={data.settings.highContrast} onChange={(v) => updateSettings({ highContrast: v })} />
        </Field>
      </Card>
      <PayablesCheckCard />
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><FlaskConical size={18} aria-hidden="true" />{tr("اختبار المحلل")}</h3>
        <ParserTestPanel />
        <div className={cx('text-sm font-bold p-3 space-y-1', t.inset)}>
          <div>{tr("فحص سلامة الحسابات")}:</div>
          {[[tr("التأسيسية + الصافي = التراكمية"), integrity.equation], [tr("مجموع المراحل = الصافي"), integrity.phasesMatch], [tr("مجموع الفئات = الصافي"), integrity.categoriesMatch], [tr("كل المبالغ أعداد صحيحة بالقروش"), integrity.allInteger]].map(([l, ok]) => (
            <div key={l} className={ok ? t.okText : t.dangerText}>{ok ? '✓' : '✗'} {l}</div>
          ))}
        </div>
      </Card>
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><Users size={18} aria-hidden="true" />{tr("الأطراف")}</h3>
        {data.parties.length === 0 ? <p className={cx('text-sm', t.cardMuted)}>{tr("لا توجد أطراف بعد — تُضاف من بطاقة التأكيد أو الإدخال اليدوي")}.</p> : (
          <ul className="space-y-2">
            {data.parties.map((p) => {
              const used = data.entries.some((e) => e.partyId === p.id);
              return (
                <li key={p.id} className={cx('p-2 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center', t.inset)}>
                  <TextInput value={p.name} onChange={(e) => updateParty(p.id, { name: e.target.value })} aria-label={tr("اسم الطرف")} />
                  <Select value={p.kind} onChange={(e) => updateParty(p.id, { kind: e.target.value })} aria-label={tr("نوع الطرف")}>{PARTY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</Select>
                  <TextInput value={p.phone || ''} inputMode="tel" dir="ltr" placeholder={tr("الموبايل")} onChange={(e) => updateParty(p.id, { phone: e.target.value })} aria-label={tr("رقم الموبايل")} />
                  <Btn size="sm" icon={Trash2} disabled={used} title={used ? tr("مرتبط بقيود") : ''} onClick={() => deleteParty(p.id)}>{used ? tr("مرتبط بقيود") : tr("حذف")}</Btn>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card className="space-y-3">
        <h3 className="font-extrabold">{tr("البيانات")}</h3>
        <p className={cx('text-sm', t.cardMuted)}>{tr("التخزين")}: {mode === 'storage' ? tr("على هذا الجهاز (localStorage)") : tr("في الذاكرة فقط — صدّر نسخة احتياطية")}</p>
        <div className="flex flex-wrap gap-2">
          <Btn icon={Trash2} disabled={!demoCount} onClick={() => setConfirmDemo(true)}>{tr("مسح البيانات التجريبية")}{demoCount ? ` (${fmt.num(demoCount)})` : ''}</Btn>
          <Btn variant="danger" icon={Trash2} onClick={() => { setClearStep(1); setClearText(''); }}>{tr("مسح الكل")}</Btn>
        </div>
      </Card>
      <p className={cx('text-xs text-center', t.pageMuted)}>{PROJECT.name} · {PROJECT.location} · {tr("أرض")} {fmt.num(PROJECT.plotArea)} {tr("م² · الدور")} {fmt.num(FLOOR_AREA_M2)} {tr("م²")} × {fmt.num(FLOORS_COUNT)}{PROJECT.details ? ` · ${PROJECT.details}` : ''}</p>

      <ConfirmDialog open={confirmBaseline} title={tr("تعديل القيمة التأسيسية")} confirmLabel={tr("تأكيد التعديل")}
        message={`${tr("سيتم تغيير القيمة التأسيسية من")} ${fmt.money(data.settings.baseline)} ${tr("إلى")} ${fmt.money(baselineK)}. ${tr("هذا يغيّر القيمة التراكمية للعمارة ولا يمسّ مصروفات الاستكمال")}.`}
        onCancel={() => setConfirmBaseline(false)} onConfirm={() => { updateSettings({ baseline: Math.round(baselineK) }); setConfirmBaseline(false); }} />
      <ConfirmDialog open={confirmDemo} title={tr("مسح البيانات التجريبية")} danger confirmLabel={tr("مسح التجريبي")}
        message={tr("سيتم حذف القيود والأطراف التجريبية فقط. قيودك أنت لن تتأثر.")}
        onCancel={() => setConfirmDemo(false)} onConfirm={() => { clearDemo(); setConfirmDemo(false); }} />
      <ConfirmDialog open={clearStep === 1} title={tr("مسح كل البيانات؟")} danger confirmLabel={tr("متابعة")}
        message={tr("سيتم حذف كل القيود والأطراف وإعادة الإعدادات للوضع الافتراضي. لا يمكن التراجع بعد ذلك إلا من نسخة احتياطية.")}
        onCancel={() => setClearStep(0)} onConfirm={() => setClearStep(2)} />
      <ConfirmDialog open={clearStep === 2} title={tr("تأكيد نهائي")} danger confirmLabel={tr("مسح الكل نهائياً")} confirmDisabled={clearText.trim() !== tr("مسح الكل")}
        onCancel={() => setClearStep(0)} onConfirm={() => { clearAll(); setClearStep(0); }}>
        <Field label={tr("اكتب \"مسح الكل\" للتأكيد")}><TextInput value={clearText} onChange={(e) => setClearText(e.target.value)} /></Field>
      </ConfirmDialog>
    </div>
  );
}

// --- بيانات المشروع: الاسم، العنوان، المساحات، المراحل وكلماتها ---
function ProjectCard() {
  const { data, updateSettings } = useApp();
  const { t, fmt } = useTheme();
  const saved = { ...DEFAULT_PROJECT, ...(data.settings.project || {}) };
  const [p, setP] = useState(() => JSON.parse(JSON.stringify(saved)));
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState(null);
  const used = useMemo(() => new Set(data.entries.map((e) => e.phase).filter(Boolean)), [data.entries]);
  const set = (patch) => setP((x) => ({ ...x, ...patch }));
  const setPhase = (i, patch) => setP((x) => ({ ...x, phases: x.phases.map((ph, j) => (j === i ? { ...ph, ...patch } : ph)) }));
  const addPhase = () => setP((x) => {
    const n = x.phases.reduce((m, ph) => Math.max(m, parseInt(ph.id.slice(1), 10) || 0), 0) + 1;
    return { ...x, phases: [...x.phases, { id: `P${n}`, name: '', short: '', keywords: '' }] };
  });
  const removePhase = (i) => setP((x) => ({ ...x, phases: x.phases.filter((_, j) => j !== i) }));
  const save = () => {
    const errs = [];
    if (!String(p.name || '').trim()) errs.push(tr("اكتب اسم المشروع"));
    if (!(Number(p.floorArea) > 0)) errs.push(tr("مساحة الدور يجب أن تكون أكبر من صفر"));
    if (!(Number(p.floors) > 0)) errs.push(tr("عدد الأدوار يجب أن يكون أكبر من صفر"));
    if (!p.phases.length) errs.push(tr("أضف مرحلة واحدة على الأقل"));
    if (p.phases.some((ph) => !String(ph.name || '').trim())) errs.push(tr("اكتب اسم كل مرحلة"));
    if (errs.length) { setMsg({ err: true, text: errs.join(' · ') }); return; }
    const clean = {
      ...p, name: p.name.trim(), floorArea: Number(p.floorArea), floors: Number(p.floors), plotArea: Number(p.plotArea) || 0,
      phases: p.phases.map((ph) => {
        const out = { id: ph.id, name: ph.name.trim(), short: (ph.short || '').trim() || ph.name.trim().split(' ').slice(0, 2).join(' ') };
        if ((ph.restriction || '').trim()) out.restriction = ph.restriction.trim();
        if (typeof ph.keywords === 'string') out.keywords = ph.keywords;
        return out;
      }),
    };
    const budgets = { ...data.settings.phaseBudgets };
    clean.phases.forEach((ph) => { if (budgets[ph.id] === undefined) budgets[ph.id] = 0; });
    updateSettings({ project: clean, phaseBudgets: budgets });
    setMsg({ err: false, text: tr("تم حفظ بيانات المشروع") });
  };
  const numField = (label, key, suffix) => (
    <Field label={label}><NumberInput value={p[key] === '' ? null : p[key]} onChange={(v) => set({ [key]: v ?? '' })} placeholder={suffix} /></Field>
  );
  return (
    <Card className="space-y-3">
      <button type="button" className="w-full flex items-center justify-between gap-2 min-h-11 text-start" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="min-w-0">
          <span className="font-extrabold flex items-center gap-2"><Building2 size={18} aria-hidden="true" />{tr("بيانات المشروع")}</span>
          <span className={cx('block text-sm', t.cardMuted)}>{tr(saved.name)} · {tr(saved.location)} · {fmt.num(saved.floors)} × {fmt.num(saved.floorArea)} {tr("م²")} · {fmt.num(saved.phases.length)} {tr("مراحل")}</span>
        </span>
        {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
      </button>
      {open && (
        <div className="space-y-4">
          <p className={cx('text-sm', t.cardMuted)}>{tr("كل حساب له بيانات مشروعه. المساحة وعدد الأدوار يدخلان في حساب تكلفة المتر، والمراحل وكلماتها يستخدمها المحلّل الذكي لتحديد مرحلة كل قيد")}.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={tr("اسم المشروع")}><TextInput value={p.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label={tr("العنوان")}><TextInput value={p.location} onChange={(e) => set({ location: e.target.value })} /></Field>
            <Field label={tr("وصف المبنى")}><TextInput value={p.building} onChange={(e) => set({ building: e.target.value })} placeholder={tr("مثال: أرضي + 3 أدوار")} /></Field>
            <Field label={tr("تفاصيل أخرى (اختياري)")}><TextInput value={p.details || ''} onChange={(e) => set({ details: e.target.value })} /></Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {numField(tr("مساحة الدور (م²)"), 'floorArea', '136')}
            {numField(tr("عدد الأدوار"), 'floors', '5')}
            {numField(tr("مساحة الأرض (م²)"), 'plotArea', '310')}
          </div>
          <div className={cx('text-sm font-bold p-2', t.inset)}>{tr("إجمالي المسطح")}: {fmt.num((Number(p.floorArea) || 0) * (Number(p.floors) || 0))} {tr("م²")}</div>
          <div className="space-y-3">
            <div className="font-extrabold">{tr("المراحل")}</div>
            {p.phases.map((ph, i) => (
              <div key={ph.id} className={cx('p-3 space-y-2', t.inset)}>
                <div className="flex items-center justify-between gap-2">
                  <Badge>{ph.id}</Badge>
                  <Btn size="sm" icon={Trash2} disabled={used.has(ph.id) || p.phases.length <= 1} title={used.has(ph.id) ? tr("عليها قيود") : ''} onClick={() => removePhase(i)}>{used.has(ph.id) ? tr("عليها قيود") : tr("حذف")}</Btn>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Field label={tr("اسم المرحلة")}><TextInput value={ph.name} onChange={(e) => setPhase(i, { name: e.target.value })} /></Field>
                  <Field label={tr("اسم مختصر")}><TextInput value={ph.short || ''} onChange={(e) => setPhase(i, { short: e.target.value })} /></Field>
                  <Field label={tr("ملاحظة ظاهرة (اختياري)")}><TextInput value={ph.restriction || ''} onChange={(e) => setPhase(i, { restriction: e.target.value })} placeholder={tr("مثال: جنبين فقط")} /></Field>
                </div>
                <Field label={tr("كلمات تدل على المرحلة (مفصولة بفاصلة)")} hint={typeof ph.keywords === 'string' ? '' : tr("القاموس الافتراضي مُفعَّل — عدّله لتخصيصه")}>
                  <textarea rows={2} className={cx(t.input, 'w-full p-2 text-sm')} value={typeof ph.keywords === 'string' ? ph.keywords : builtinKeywordsText(ph.id)}
                    onChange={(e) => setPhase(i, { keywords: e.target.value })} placeholder={tr("مثال: سباكة، مواسير، خلاطات")} />
                </Field>
              </div>
            ))}
            <Btn icon={Plus} onClick={addPhase}>{tr("إضافة مرحلة")}</Btn>
          </div>
          {msg && <p className={cx('text-sm font-bold', msg.err ? t.dangerText : t.okText)} role="status">{msg.text}</p>}
          <div className="flex gap-2">
            <Btn variant="primary" icon={Check} className="flex-1" onClick={save}>{tr("حفظ بيانات المشروع")}</Btn>
            <Btn onClick={() => { setP(JSON.parse(JSON.stringify(saved))); setMsg(null); }}>{tr("إلغاء التعديل")}</Btn>
          </div>
        </div>
      )}
    </Card>
  );
}

// --- 8.10 المزيد (موبايل) ---
function MorePage() {
  const { go } = useApp();
  const { t } = useTheme();
  return (
    <div className="space-y-4">
      <PageHeader title={tr("المزيد")} icon={MoreHorizontal} />
      <InstallButton wide />
      <div className="grid grid-cols-1 gap-2">
        {NAV_ITEMS.filter((n) => n.mobile === 'more').map((n) => (
          <button key={n.id} type="button" onClick={() => go(n.id)} className={cx(t.card, 'p-4 min-h-14 flex items-center justify-between gap-3 text-start')}>
            <span className="flex items-center gap-3 font-extrabold text-lg"><n.icon size={22} aria-hidden="true" />{n.label}</span>
            <ChevronLeft size={20} className="ltr:rotate-180" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

// --- 8.11 تقرير الطباعة (يظهر فقط عند الطباعة) ---
function PrintStatement({ data, partyId }) {
  const n = data.settings.numerals;
  const party = data.parties.find((p) => p.id === partyId);
  if (!party) return null;
  const lines = selectStatement(data, partyId);
  const row = selectPartyBalances(data).find((r) => r.partyId === partyId) || { net: 0, paid: 0, balance: 0 };
  const m = (k) => formatMoney(k, n);
  const label = (l) => (l.payment ? (l.kind === 'refund' ? tr('استرداد') : tr('دفعة')) : TYPE_LABEL[l.kind]);
  return (
    <div className="hidden print:block bg-white text-black p-6 text-sm" dir={isEN() ? 'ltr' : 'rtl'} style={{ fontFamily: "'Cairo','Tajawal',sans-serif" }}>
      <div className="border-b-2 border-black pb-3 mb-4">
        <h1 className="text-2xl font-black">{tr('كشف حساب')} — {party.name}</h1>
        <div>{PROJECT.name} · {PROJECT.location}</div>
        <div>{tr('تاريخ الطباعة')}: {formatDate(todayISO(), n, { weekday: true })}</div>
      </div>
      <table className="w-full mb-4 border-collapse"><tbody>
        {[[tr('إجمالي التعامل'), row.net], [tr('المدفوع'), row.paid]].map(([l, v]) => <tr key={l}><td className="border border-black p-1 font-bold">{l}</td><td className="border border-black p-1">{m(v)}</td></tr>)}
        <tr><td className="border border-black p-1 font-bold">{tr('الرصيد')}</td><td className="border border-black p-1 font-black">{row.balance > 0 ? `${tr('مستحق له')} ${m(row.balance)}` : row.balance < 0 ? `${tr('مقدم عنده')} ${m(-row.balance)}` : tr('خالص')}</td></tr>
      </tbody></table>
      <table className="w-full border-collapse text-xs">
        <thead><tr>{[tr('التاريخ'), tr('البيان'), tr('عليه'), tr('له/مدفوع'), tr('الرصيد')].map((h) => <th key={h} className="border border-black p-1 text-start">{h}</th>)}</tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id}>
              <td className="border border-black p-1">{formatDateShort(l.date, n)}</td>
              <td className="border border-black p-1">{label(l)}{l.text ? ` — ${tr(l.text)}` : ''}</td>
              <td className="border border-black p-1">{l.debit ? m(l.debit) : ''}</td>
              <td className="border border-black p-1">{l.credit ? m(l.credit) : ''}</td>
              <td className="border border-black p-1 font-bold">{m(l.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PrintReport({ data: rawData, view }) {
  if (view && view.kind === 'statement') return <PrintStatement data={rawData} partyId={view.partyId} />;
  // التكلفة المتوقعة: نفس التقرير بأرقام مُسقطة، بعنوانها وتاريخ اليوم، ومن غير ميزانيات
  const projected = view && view.kind === 'projection';
  const data = projected ? { ...rawData, entries: projectEntries(rawData.entries, view.rate) } : rawData;
  const n = data.settings.numerals;
  const totals = selectTotals(data.entries, data.settings);
  const phases = selectByPhase(data.entries, data.settings);
  const partyName = (id) => data.parties.find((p) => p.id === id)?.name || '';
  const m = (k) => formatMoney(k, n);
  return (
    <div className="hidden print:block bg-white text-black p-6 text-sm" dir={isEN() ? 'ltr' : 'rtl'} style={{ fontFamily: "'Cairo','Tajawal',sans-serif" }}>
      <div className="border-b-2 border-black pb-3 mb-4">
        <h1 className="text-2xl font-black">{projected ? `${tr('التكلفة المتوقعة')} — ${PROJECT.name}` : `${tr("تقرير حسابات")} ${PROJECT.name}`}</h1>
        <div>{PROJECT.location} · {PROJECT.building} · {tr("الدور")} {formatNumber(FLOOR_AREA_M2, n)} {tr("م² · أرض")} {formatNumber(PROJECT.plotArea, n)} {tr("م²")}</div>
        <div>{tr("تاريخ الطباعة")}: {formatDate(todayISO(), n, { weekday: true })}</div>
      </div>
      <h2 className="text-lg font-black mb-2">{tr("الملخص المالي")}</h2>
      <table className="w-full mb-4 border-collapse">
        <tbody>
          {[[tr("القيمة التأسيسية (الأرض + الهيكل)"), totals.baseline], [tr("إجمالي مصروفات الاستكمال"), totals.gross], [tr("المرتجعات والخصومات"), totals.reductions], [tr("صافي تكلفة الاستكمال"), totals.net], [tr("القيمة التراكمية للعمارة"), totals.cumulative]].map(([l, v]) => (
            <tr key={l}><td className="border border-black p-1 font-bold">{l}</td><td className="border border-black p-1">{m(v)}</td></tr>
          ))}
        </tbody>
      </table>
      {phases.filter((p) => p.count > 0).map((p) => {
        const list = data.entries.filter((e) => (p.id === UNASSIGNED ? !e.phase : e.phase === p.id)).sort((a, b) => a.date.localeCompare(b.date));
        return (
          <div key={p.id} className="mb-4" style={{ breakInside: 'avoid-page' }}>
            <h3 className="font-black">{p.id !== UNASSIGNED ? `${p.id} — ` : ''}{p.name}{p.restriction ? ` (${p.restriction})` : ''} · {tr("الصافي")} {m(p.net)}{p.budget && !projected ? ` ${tr("من ميزانية")} ${m(p.budget)}` : ''}</h3>
            <table className="w-full border-collapse text-xs">
              <thead><tr>{[tr("التاريخ"), tr("النوع"), tr("الصنف"), tr("الكمية"), tr("سعر الوحدة"), tr("الإجمالي"), tr("الطرف")].map((h) => <th key={h} className="border border-black p-1 text-start">{h}</th>)}</tr></thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e.id}>
                    <td className="border border-black p-1">{formatDateShort(e.date, n)}</td>
                    <td className="border border-black p-1">{TYPE_LABEL[e.type]}</td>
                    <td className="border border-black p-1">{e.item}</td>
                    <td className="border border-black p-1">{e.quantity ? `${formatNumber(e.quantity, n)} ${tr(e.unit || '')}` : ''}</td>
                    <td className="border border-black p-1">{e.unitPrice !== null && e.unitPrice !== undefined ? m(e.unitPrice) : ''}</td>
                    <td className="border border-black p-1">{isReduction(e) ? '−' : ''}{m(e.total)}</td>
                    <td className="border border-black p-1">{partyName(e.partyId)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

// --- 8.13 صور الموقع ---
/* الصور تتخزن منفصلة عن الحسابات:
 *  - مع حساب Google: Firestore ← users/{uid}/photos/{id} (البيانات + صورة مصغّرة) و users/{uid}/photoFull/{id} (الصورة الكاملة)
 *  - بدون حساب: IndexedDB على الجهاز (قاعدة building-ledger-photos)
 * الصورة بتتصغّر قبل الحفظ (أقصى عرض 1600 بكسل) عشان تفضل أقل من حد Firestore (1 ميجا للمستند). */
const PHOTO_DB = 'building-ledger-photos';
function idbOpen() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no-idb')); return; }
    const req = indexedDB.open(PHOTO_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('full')) db.createObjectStore('full', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbRun(store, mode, fn) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const r = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}
const localPhotoListeners = new Set();
const localPhotoStore = {
  subscribe(cb) {
    const load = () => idbRun('meta', 'readonly', (s) => s.getAll()).then((list) => cb(list || [])).catch(() => cb([]));
    localPhotoListeners.add(load); load();
    return () => localPhotoListeners.delete(load);
  },
  async add(meta, full) { await idbRun('full', 'readwrite', (s) => s.put({ id: meta.id, data: full })); await idbRun('meta', 'readwrite', (s) => s.put(meta)); localPhotoListeners.forEach((f) => f()); },
  async update(id, patch) {
    const cur = await idbRun('meta', 'readonly', (s) => s.get(id));
    if (cur) await idbRun('meta', 'readwrite', (s) => s.put({ ...cur, ...patch }));
    localPhotoListeners.forEach((f) => f());
  },
  async remove(id) { await idbRun('meta', 'readwrite', (s) => s.delete(id)); await idbRun('full', 'readwrite', (s) => s.delete(id)); localPhotoListeners.forEach((f) => f()); },
  async getFull(id) { const r = await idbRun('full', 'readonly', (s) => s.get(id)); return r ? r.data : null; },
  async list() { return (await idbRun('meta', 'readonly', (s) => s.getAll())) || []; },
};
const cloudPhotoStore = (uid) => {
  const fb = getFirebase();
  return {
    subscribe(cb) {
      return onSnapshot(collection(fb.db, `users/${uid}/photos`), (snap) => cb(snap.docs.map((d) => d.data())), () => cb([]));
    },
    async add(meta, full) {
      // الصورة الكاملة الأول، وبعدين البيانات — عشان الصورة متظهرش ناقصة على جهاز تاني
      await setDoc(doc(fb.db, `users/${uid}/photoFull/${meta.id}`), { data: full });
      await setDoc(doc(fb.db, `users/${uid}/photos/${meta.id}`), meta);
    },
    update: (id, patch) => setDoc(doc(fb.db, `users/${uid}/photos/${id}`), patch, { merge: true }),
    async remove(id) { await deleteDoc(doc(fb.db, `users/${uid}/photos/${id}`)); await deleteDoc(doc(fb.db, `users/${uid}/photoFull/${id}`)); },
    async getFull(id) { const s = await getDoc(doc(fb.db, `users/${uid}/photoFull/${id}`)); return s.exists() ? s.data().data : null; },
    async list() { const snap = await getDocs(collection(fb.db, `users/${uid}/photos`)); return snap.docs.map((d) => d.data()); },
  };
};
const photoStoreFor = (cloudUid) => (cloudUid ? cloudPhotoStore(cloudUid) : localPhotoStore);
function usePhotoStore() {
  const { cloudUid } = useApp();
  return useMemo(() => photoStoreFor(cloudUid), [cloudUid]);
}
function usePhotos() {
  const store = usePhotoStore();
  const [photos, setPhotos] = useState(null);
  useEffect(() => store.subscribe(setPhotos), [store]);
  return [photos, store];
}
const fileDateISO = (f) => {
  const d = new Date(f && f.lastModified ? f.lastModified : Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function PhotosPage() {
  const { t, fmt } = useTheme();
  const [photos, store] = usePhotos();
  const [f, setF] = useState({ phase: '', from: '', to: '', q: '', sort: 'new' });
  const [pending, setPending] = useState(null); // صور مختارة قبل الحفظ
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [viewId, setViewId] = useState(null);
  const camRef = useRef(null);
  const galRef = useRef(null);

  const onPick = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setErr(null); setBusy(true);
    try {
      const items = [];
      for (const file of files) {
        let full = await resizeImageFile(file, 1600, 0.72);
        if (full.length > 900000) full = await resizeImageFile(file, 1200, 0.6);
        const thumb = await resizeImageFile(file, 360, 0.6);
        items.push({ full, thumb, date: fileDateISO(file) });
      }
      setPending({ items, phase: f.phase && f.phase !== UNASSIGNED ? f.phase : '', caption: '', date: items[0].date });
    } catch (x) { setErr(tr('تعذّرت قراءة الصورة')); }
    setBusy(false);
  };
  const savePending = async () => {
    setBusy(true); setErr(null);
    try {
      const now = Date.now();
      for (let i = 0; i < pending.items.length; i += 1) {
        const it = pending.items[i];
        const meta = { id: uid('ph'), createdAt: now + i, date: pending.date || it.date, phase: pending.phase || null, caption: pending.caption.trim(), thumb: it.thumb };
        await store.add(meta, it.full);
      }
      setPending(null);
    } catch (x) { setErr(tr('تعذّر حفظ الصورة — تأكد من الإنترنت أو مساحة الجهاز')); }
    setBusy(false);
  };

  const list = useMemo(() => {
    if (!photos) return [];
    const q = foldArabic(f.q || '').trim();
    let r = photos.filter((p) => (!f.phase || (f.phase === UNASSIGNED ? !p.phase : p.phase === f.phase))
      && (!f.from || p.date >= f.from) && (!f.to || p.date <= f.to)
      && (!q || foldArabic(`${p.caption || ''} ${p.phase || ''} ${p.phase ? getPhase(p.phase).name : ''}`).includes(q)));
    const byNew = (a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt;
    if (f.sort === 'old') r = r.sort((a, b) => -byNew(a, b));
    else if (f.sort === 'phase') r = r.sort((a, b) => (PHASE_IDS.indexOf(a.phase) + 1 || 999) - (PHASE_IDS.indexOf(b.phase) + 1 || 999) || byNew(a, b));
    else r = r.sort(byNew);
    return r;
  }, [photos, f]);
  // تجميع: بالمرحلة لو الترتيب بالمرحلة، وإلا باليوم
  const groups = useMemo(() => {
    const m = new Map();
    list.forEach((p) => {
      const k = f.sort === 'phase' ? (p.phase || UNASSIGNED) : p.date;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(p);
    });
    return [...m.entries()];
  }, [list, f.sort]);
  const viewIdx = list.findIndex((p) => p.id === viewId);
  const filtered = f.phase || f.from || f.to || f.q;

  return (
    <div className="space-y-4">
      <PageHeader title={tr('صور الموقع')} subtitle={tr('صوّر الشغل في الموقع، وكل صورة تتحفظ بتاريخها ومرحلتها')} icon={Camera} />
      <Card className="space-y-3">
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} />
        <input ref={galRef} type="file" accept="image/*" multiple className="hidden" onChange={onPick} />
        <div className="grid grid-cols-2 gap-2">
          <Btn variant="primary" size="lg" icon={Camera} disabled={busy} onClick={() => camRef.current && camRef.current.click()}>{tr('تصوير')}</Btn>
          <Btn size="lg" icon={ImageIcon} disabled={busy} onClick={() => galRef.current && galRef.current.click()}>{tr('من المعرض')}</Btn>
        </div>
        {busy && <p className="text-sm font-bold flex items-center gap-2"><RotateCcw size={16} className="animate-spin" aria-hidden="true" />{tr('جاري تجهيز الصور…')}</p>}
        {err && <p className={cx('text-sm font-bold', t.dangerText)} role="alert">{err}</p>}
      </Card>

      <Card className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
          <Field label={tr('المرحلة')}>
            <Select value={f.phase} onChange={(e) => setF({ ...f, phase: e.target.value })}>
              <option value="">{tr('كل المراحل')}</option>
              {PHASES.map((p) => <option key={p.id} value={p.id}>{p.id} {p.short}</option>)}
              <option value={UNASSIGNED}>{UNASSIGNED_LABEL}</option>
            </Select>
          </Field>
          <Field label={tr('الترتيب')}>
            <Select value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}>
              <option value="new">{tr('الأحدث الأول')}</option>
              <option value="old">{tr('الأقدم الأول')}</option>
              <option value="phase">{tr('حسب المرحلة')}</option>
            </Select>
          </Field>
          <Field label={tr('من تاريخ')}><TextInput type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
          <Field label={tr('إلى تاريخ')}><TextInput type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
          <Field label={tr('بحث')} className="col-span-2 lg:col-span-1"><TextInput value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder={tr('الوصف…')} /></Field>
        </div>
        <div className="flex items-center justify-between gap-2 text-sm font-bold">
          <span>{fmt.num(list.length)} {tr('صورة')}</span>
          {filtered && <button type="button" className="underline min-h-11" onClick={() => setF({ phase: '', from: '', to: '', q: '', sort: f.sort })}>{tr('مسح الفلاتر')}</button>}
        </div>
      </Card>

      {photos === null ? (
        <p className={cx('text-sm font-bold', t.pageMuted)}>{tr('جاري التحميل…')}</p>
      ) : !list.length ? (
        <EmptyState icon={Camera} title={photos.length ? tr('لا توجد نتائج') : tr('لا توجد صور بعد')}
          text={photos.length ? tr('جرّب كلمة بحث أخرى أو امسح الفلاتر.') : tr('اضغط «تصوير» وصوّر الشغل في الموقع، والصور هتتجمّع هنا بالتاريخ والمرحلة.')}
          actionLabel={photos.length ? tr('مسح الفلاتر') : tr('تصوير')}
          onAction={() => (photos.length ? setF({ phase: '', from: '', to: '', q: '', sort: f.sort }) : camRef.current && camRef.current.click())} />
      ) : groups.map(([k, items]) => (
        <section key={k} className="space-y-2">
          <h2 className="font-extrabold flex items-center gap-2">
            {f.sort === 'phase'
              ? <>{k === UNASSIGNED ? UNASSIGNED_LABEL : `${k} — ${getPhase(k).name}`}</>
              : <><Calendar size={16} aria-hidden="true" />{fmt.date(k, { weekday: true })}</>}
            <span className={cx('text-sm font-bold', t.pageMuted)}>({fmt.num(items.length)})</span>
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {items.map((p) => (
              <button key={p.id} type="button" onClick={() => setViewId(p.id)} className="relative aspect-square rounded-xl overflow-hidden bg-slate-800 border-2 border-white/10 focus:outline-none focus:ring-4 focus:ring-amber-500">
                <img src={p.thumb} alt={p.caption || tr('صورة من الموقع')} className="w-full h-full object-cover" loading="lazy" />
                {p.phase && <span className="absolute top-1 start-1 rounded-md bg-slate-950/80 text-white text-xs font-bold px-1.5 py-0.5">{p.phase}</span>}
                {p.caption && <span className="absolute bottom-0 inset-x-0 bg-slate-950/80 text-white text-xs font-semibold px-1.5 py-1 truncate text-start">{p.caption}</span>}
              </button>
            ))}
          </div>
        </section>
      ))}

      <Modal open={!!pending} onClose={() => !busy && setPending(null)} title={tr('حفظ الصور')}
        footer={pending && (
          <>
            <Btn onClick={() => setPending(null)} disabled={busy}>{tr('إلغاء')}</Btn>
            <Btn variant="primary" icon={Check} onClick={savePending} disabled={busy}>{busy ? tr('جاري الحفظ…') : `${tr('حفظ')} (${fmt.num(pending.items.length)})`}</Btn>
          </>
        )}>
        {pending && (
          <div className="space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {pending.items.map((it, i) => <img key={i} src={it.thumb} alt="" className="w-24 h-24 object-cover rounded-xl shrink-0" />)}
            </div>
            <Field label={tr('المرحلة')}>
              <PhaseButtons value={pending.phase || null} onChange={(v) => setPending({ ...pending, phase: v || '' })} />
            </Field>
            <Field label={tr('الوصف (اختياري)')}><TextInput value={pending.caption} onChange={(e) => setPending({ ...pending, caption: e.target.value })} placeholder={tr('مثال: عزل السطح بعد الطبقة التانية')} /></Field>
            <Field label={tr('التاريخ')}><TextInput type="date" value={pending.date} onChange={(e) => setPending({ ...pending, date: e.target.value })} /></Field>
          </div>
        )}
      </Modal>

      {viewIdx >= 0 && (
        <PhotoViewer photo={list[viewIdx]} store={store}
          onPrev={viewIdx > 0 ? () => setViewId(list[viewIdx - 1].id) : null}
          onNext={viewIdx < list.length - 1 ? () => setViewId(list[viewIdx + 1].id) : null}
          onClose={() => setViewId(null)} />
      )}
    </div>
  );
}

function PhotoViewer({ photo, store, onPrev, onNext, onClose }) {
  const { t, fmt } = useTheme();
  const [full, setFull] = useState(null);
  const [edit, setEdit] = useState(null);
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => {
    let alive = true;
    setFull(null); setEdit(null);
    store.getFull(photo.id).then((d) => { if (alive) setFull(d); }).catch(() => {});
    return () => { alive = false; };
  }, [photo.id, store]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      const fwd = isEN() ? 'ArrowRight' : 'ArrowLeft';
      const back = isEN() ? 'ArrowLeft' : 'ArrowRight';
      if (e.key === fwd && onNext) onNext();
      if (e.key === back && onPrev) onPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPrev, onNext, onClose]);
  const save = async () => { await store.update(photo.id, { caption: edit.caption.trim(), phase: edit.phase || null, date: edit.date || photo.date }); setEdit(null); };
  const navBtn = 'min-h-11 min-w-11 rounded-full bg-slate-950/70 text-white flex items-center justify-center border border-white/30 disabled:opacity-30';
  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col print:hidden" role="dialog" aria-modal="true" aria-label={tr('عرض الصورة')}>
      <div className="flex items-center justify-between gap-2 p-2 border-b border-white/10">
        <div className="min-w-0 px-2">
          <div className="font-extrabold truncate">{photo.caption || tr('صورة من الموقع')}</div>
          <div className="text-xs text-slate-300">{fmt.date(photo.date, { weekday: true })}{photo.phase ? ` · ${photo.phase} ${getPhase(photo.phase).short}` : ''}</div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {full && <a href={full} download={`${photo.date}-${photo.id}.jpg`} className={navBtn} aria-label={tr('تنزيل')}><Download size={18} /></a>}
          <button type="button" className={navBtn} onClick={() => setEdit({ caption: photo.caption || '', phase: photo.phase || '', date: photo.date })} aria-label={tr('تعديل')}><Pencil size={18} /></button>
          <button type="button" className={navBtn} onClick={() => setConfirmDel(true)} aria-label={tr('حذف')}><Trash2 size={18} /></button>
          <button type="button" className={navBtn} onClick={onClose} aria-label={tr('إغلاق')}><X size={20} /></button>
        </div>
      </div>
      <div className="relative flex-1 min-h-0 flex items-center justify-center">
        <img src={full || photo.thumb} alt={photo.caption || tr('صورة من الموقع')} className="max-w-full max-h-full object-contain" />
        {!full && <span className="absolute bottom-3 rounded-lg bg-slate-950/80 px-2 py-1 text-xs font-bold">{tr('جاري تحميل الصورة الكاملة…')}</span>}
        <button type="button" className={cx(navBtn, 'absolute start-2 top-1/2 -translate-y-1/2')} onClick={onPrev || undefined} disabled={!onPrev} aria-label={tr('السابقة')}><ChevronLeft size={22} className="rtl:rotate-180" /></button>
        <button type="button" className={cx(navBtn, 'absolute end-2 top-1/2 -translate-y-1/2')} onClick={onNext || undefined} disabled={!onNext} aria-label={tr('التالية')}><ChevronLeft size={22} className="ltr:rotate-180" /></button>
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={tr('تعديل الصورة')}
        footer={<><Btn onClick={() => setEdit(null)}>{tr('إلغاء')}</Btn><Btn variant="primary" icon={Check} onClick={save}>{tr('حفظ')}</Btn></>}>
        {edit && (
          <div className="space-y-3">
            <Field label={tr('المرحلة')}><PhaseButtons value={edit.phase || null} onChange={(v) => setEdit({ ...edit, phase: v || '' })} /></Field>
            <Field label={tr('الوصف (اختياري)')}><TextInput value={edit.caption} onChange={(e) => setEdit({ ...edit, caption: e.target.value })} /></Field>
            <Field label={tr('التاريخ')}><TextInput type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={confirmDel} danger title={tr('حذف الصورة')} confirmLabel={tr('حذف')}
        message={tr('الصورة هتتمسح من كل الأجهزة ومفيش تراجع.')}
        onCancel={() => setConfirmDel(false)}
        onConfirm={async () => { setConfirmDel(false); const next = onNext || onPrev; await store.remove(photo.id); if (!next) onClose(); else next(); }} />
    </div>
  );
}

// --- 8.14 تقدم الأعمال ---
/* المهام محفوظة في settings.tasks (بتتزامن مع باقي الإعدادات).
 * مهمة: { id, phase, title, status: 'todo'|'doing'|'done', order, due, doneAt } */
const TASK_STATUSES = [
  { id: 'todo', get label() { return tr('لسه'); } },
  { id: 'doing', get label() { return tr('شغّال'); } },
  { id: 'done', get label() { return tr('خلص'); } },
];
const NEXT_STATUS = { todo: 'doing', doing: 'done', done: 'todo' };
// مهام مقترحة للمراحل الافتراضية — بتتضاف بلمسة وتتعدّل براحتك
const SUGGESTED_TASKS = {
  P1: ['رفع المخلفات من الموقع', 'تنظيف الأدوار والسطح', 'تسوية الأرض حول المبنى'],
  P2: ['عزل الحمامات والمطابخ', 'عزل السطح (مائي)', 'العزل الحراري للسطح', 'اختبار غمر بالمياه'],
  P3: ['بناء البلوك للأدوار', 'أعمدة السور', 'بناء السور', 'تركيب الأعتاب'],
  P4: ['طرطشة الواجهات', 'بؤج وأوتار', 'محارة الواجهات', 'محارة السور'],
  P5: ['اختيار خامة الواجهة', 'تشطيب الواجهة الأمامية', 'تشطيب الواجهة الجانبية'],
};
function selectTaskProgress(tasks) {
  const byPhase = {};
  const add = (k, tk) => {
    if (!byPhase[k]) byPhase[k] = { total: 0, done: 0, doing: 0 };
    byPhase[k].total += 1;
    if (tk.status === 'done') byPhase[k].done += 1;
    if (tk.status === 'doing') byPhase[k].doing += 1;
  };
  tasks.forEach((tk) => add(tk.phase || UNASSIGNED, tk));
  const total = tasks.length;
  const done = tasks.filter((x) => x.status === 'done').length;
  // نص مهمة شغّالة = نص إنجاز
  const pct = (o) => (o && o.total ? Math.round(((o.done + o.doing * 0.5) / o.total) * 100) : 0);
  return { byPhase, total, done, doing: tasks.filter((x) => x.status === 'doing').length, pct, overall: pct({ total, done, doing: tasks.filter((x) => x.status === 'doing').length }) };
}

function StatusIcon({ status }) {
  if (status === 'done') return <CheckCircle2 size={24} className="text-emerald-700" aria-hidden="true" />;
  if (status === 'doing') return <span className="w-6 h-6 rounded-full border-4 border-amber-500 bg-gradient-to-r from-amber-500 from-50% to-transparent to-50%" aria-hidden="true" />;
  return <span className="w-6 h-6 rounded-full border-4 border-slate-400" aria-hidden="true" />;
}

function ProgressPage() {
  const { data, updateSettings, go } = useApp();
  const { t, fmt, hc } = useTheme();
  const tasks = data.settings.tasks || [];
  const prog = useMemo(() => selectTaskProgress(tasks), [tasks]);
  const spend = useMemo(() => selectByPhase(data.entries, data.settings), [data]);
  const [view, setView] = useState('phase');
  const [hideDone, setHideDone] = useState(false);
  const [form, setForm] = useState(null); // { id?, title, phase, status, due }
  const [delId, setDelId] = useState(null);

  const save = (next, msg) => updateSettings({ tasks: next }, msg);
  const sorted = (arr) => [...arr].sort((a, b) => a.order - b.order);
  const cycle = (tk) => save(tasks.map((x) => (x.id === tk.id ? { ...x, status: NEXT_STATUS[x.status], doneAt: NEXT_STATUS[x.status] === 'done' ? todayISO() : null } : x)));
  // تحريك مهمة لفوق/لتحت داخل نفس المجموعة
  const move = (tk, dir, group) => {
    const g = sorted(group);
    const i = g.findIndex((x) => x.id === tk.id);
    const j = i + dir;
    if (j < 0 || j >= g.length) return;
    const a = g[i], b = g[j];
    save(tasks.map((x) => (x.id === a.id ? { ...x, order: b.order } : x.id === b.id ? { ...x, order: a.order } : x)));
  };
  const nextOrder = () => tasks.reduce((m, x) => Math.max(m, x.order || 0), 0) + 1;
  const submit = () => {
    const title = (form.title || '').trim();
    if (!title) return;
    if (form.id) save(tasks.map((x) => (x.id === form.id ? { ...x, title, phase: form.phase || null, status: form.status, due: form.due || '', doneAt: form.status === 'done' ? (x.doneAt || todayISO()) : null } : x)), tr('تم حفظ المهمة'));
    else save([...tasks, { id: uid('t'), title, phase: form.phase || null, status: form.status || 'todo', due: form.due || '', order: nextOrder(), doneAt: form.status === 'done' ? todayISO() : null }], tr('تمت إضافة المهمة'));
    setForm(null);
  };
  const addSuggested = (phaseId) => {
    let o = nextOrder();
    const have = new Set(tasks.filter((x) => x.phase === phaseId).map((x) => x.title));
    const add = (SUGGESTED_TASKS[phaseId] || []).filter((title) => !have.has(title)).map((title) => ({ id: uid('t'), title, phase: phaseId, status: 'todo', due: '', order: o++, doneAt: null }));
    if (add.length) save([...tasks, ...add], tr('تمت إضافة المهام المقترحة'));
  };
  const visible = (arr) => (hideDone ? arr.filter((x) => x.status !== 'done') : arr);
  const late = (tk) => tk.due && tk.status !== 'done' && tk.due < todayISO();

  const TaskRow = ({ tk, group }) => {
    const g = sorted(group);
    const i = g.findIndex((x) => x.id === tk.id);
    return (
      <li className={cx('flex items-center gap-2 py-1.5 border-b last:border-b-0', t.divider)}>
        <button type="button" onClick={() => cycle(tk)} className="min-h-11 min-w-11 flex items-center justify-center rounded-xl shrink-0"
          aria-label={`${tr('الحالة')}: ${TASK_STATUSES.find((s) => s.id === tk.status).label} — ${tr('اضغط للتغيير')}`}><StatusIcon status={tk.status} /></button>
        <button type="button" className="flex-1 min-w-0 text-start min-h-11" onClick={() => setForm({ ...tk, phase: tk.phase || '' })}>
          <div className={cx('font-bold break-words', tk.status === 'done' ? 'line-through opacity-60' : '')}>{tr(tk.title)}</div>
          <div className="flex flex-wrap gap-1 mt-0.5">
            {view === 'status' && <PhaseBadge phase={tk.phase} />}
            {tk.status === 'doing' && <Badge accent>{tr('شغّال')}</Badge>}
            {tk.due && <Badge className={late(tk) ? 'bg-red-700 text-white border-red-700' : ''}><Calendar size={12} aria-hidden="true" />{late(tk) ? `${tr('متأخر')} · ` : ''}{fmt.date(tk.due)}</Badge>}
            {tk.status === 'done' && tk.doneAt && <span className={cx('text-xs', t.cardMuted)}>{tr('خلص في')} {fmt.date(tk.doneAt)}</span>}
          </div>
        </button>
        <div className="flex flex-col shrink-0">
          <button type="button" disabled={i <= 0} onClick={() => move(tk, -1, group)} className="min-h-6 min-w-11 flex items-center justify-center disabled:opacity-25" aria-label={tr('لفوق')}><ChevronUp size={18} /></button>
          <button type="button" disabled={i >= g.length - 1} onClick={() => move(tk, 1, group)} className="min-h-6 min-w-11 flex items-center justify-center disabled:opacity-25" aria-label={tr('لتحت')}><ChevronDown size={18} /></button>
        </div>
      </li>
    );
  };

  const phaseKeys = [...PHASE_IDS, ...(tasks.some((x) => !x.phase || !PHASE_IDS.includes(x.phase)) ? [UNASSIGNED] : [])];
  const inPhase = (k) => tasks.filter((x) => (k === UNASSIGNED ? (!x.phase || !PHASE_IDS.includes(x.phase)) : x.phase === k));

  return (
    <div className="space-y-4">
      <PageHeader title={tr('تقدم الأعمال')} subtitle={tr('مهام كل مرحلة وحالتها — اضغط الدائرة لتغيير الحالة')} icon={ListChecks}
        action={<Btn variant="primary" size="sm" icon={Plus} onClick={() => setForm({ title: '', phase: '', status: 'todo', due: '' })}>{tr('مهمة')}</Btn>} />

      <div className={cx('rounded-2xl p-5 shadow-lg', hc ? t.card : 'text-white border border-white/10')} style={hc ? undefined : { background: 'linear-gradient(135deg, #0f172a 0%, #172554 60%, #1e3a8a 100%)' }}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className={cx('text-sm font-bold', hc ? '' : 'text-amber-400')}>{tr('نسبة الإنجاز الكلية')}</div>
            <div className="text-4xl font-black tabular-nums mt-1">{fmt.num(prog.overall)}%</div>
            <div className={cx('text-sm mt-1', hc ? t.cardMuted : 'text-slate-200')}>{fmt.num(prog.done)} {tr('خلص')} · {fmt.num(prog.doing)} {tr('شغّال')} · {fmt.num(prog.total - prog.done - prog.doing)} {tr('لسه')}</div>
          </div>
          <div className="relative w-24 h-24 shrink-0" aria-hidden="true">
            <svg viewBox="0 0 36 36" className="w-24 h-24 -rotate-90"><circle cx="18" cy="18" r="15.9" fill="none" stroke={hc ? '#cbd5e1' : 'rgba(255,255,255,0.15)'} strokeWidth="3.5" /><circle cx="18" cy="18" r="15.9" fill="none" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${prog.overall} 100`} /></svg>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented options={[{ id: 'phase', label: tr('حسب المرحلة') }, { id: 'status', label: tr('حسب الحالة') }]} value={view} onChange={setView} />
        <label className="flex items-center gap-2 text-sm font-bold min-h-11 cursor-pointer">
          <input type="checkbox" className="w-5 h-5 accent-amber-500" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />{tr('إخفاء اللي خلص')}
        </label>
      </div>

      {!tasks.length && (
        <EmptyState icon={ListChecks} title={tr('لا توجد مهام بعد')} text={tr('أضف مهام كل مرحلة وتابع اللي خلص واللي شغّال. ممكن تبدأ بالمهام المقترحة من كل مرحلة تحت.')}
          actionLabel={tr('إضافة مهمة')} onAction={() => setForm({ title: '', phase: '', status: 'todo', due: '' })} />
      )}

      {view === 'phase' ? phaseKeys.map((k) => {
        const group = inPhase(k);
        const p = prog.byPhase[k];
        const pc = prog.pct(p);
        const sp = spend.find((r) => r.id === k);
        const ph = k === UNASSIGNED ? null : getPhase(k);
        return (
          <Card key={k} className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-extrabold">{ph ? `${k} — ${ph.name}` : UNASSIGNED_LABEL}</h3>
                <div className={cx('text-xs', t.cardMuted)}>
                  {p ? `${fmt.num(p.done)}/${fmt.num(p.total)} ${tr('مهمة خلصت')}` : tr('لا توجد مهام')}
                  {sp && sp.net ? ` · ${tr('المصروف')} ${fmt.money(sp.net)}` : ''}
                </div>
              </div>
              <div className="text-2xl font-black tabular-nums shrink-0">{fmt.num(pc)}%</div>
            </div>
            <ProgressBar pct={pc} status={pc >= 100 ? 'ok' : 'ok'} />
            {visible(group).length > 0 && <ul>{sorted(visible(group)).map((tk) => <TaskRow key={tk.id} tk={tk} group={visible(group)} />)}</ul>}
            <div className="flex flex-wrap gap-2 pt-1">
              <Btn size="sm" icon={Plus} onClick={() => setForm({ title: '', phase: k === UNASSIGNED ? '' : k, status: 'todo', due: '' })}>{tr('مهمة')}</Btn>
              {ph && SUGGESTED_TASKS[k] && SUGGESTED_TASKS[k].some((title) => !group.some((x) => x.title === title)) && PROJECT_RAW.phases.find((x) => x.id === k && typeof x.keywords !== 'string')
                && <Btn size="sm" icon={Sparkles} onClick={() => addSuggested(k)}>{tr('مهام مقترحة')}</Btn>}
              {ph && <Btn size="sm" icon={Camera} onClick={() => go('photos')}>{tr('الصور')}</Btn>}
            </div>
          </Card>
        );
      }) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {TASK_STATUSES.filter((s) => !(hideDone && s.id === 'done')).map((s) => {
            const group = tasks.filter((x) => x.status === s.id);
            return (
              <Card key={s.id} className="space-y-2">
                <h3 className="font-extrabold flex items-center gap-2"><StatusIcon status={s.id} />{s.label} <span className={cx('text-sm', t.cardMuted)}>({fmt.num(group.length)})</span></h3>
                {group.length ? <ul>{sorted(group).map((tk) => <TaskRow key={tk.id} tk={tk} group={group} />)}</ul> : <p className={cx('text-sm', t.cardMuted)}>—</p>}
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form && form.id ? tr('تعديل المهمة') : tr('مهمة جديدة')}
        footer={form && (
          <>
            {form.id && <Btn variant="danger" icon={Trash2} onClick={() => { setDelId(form.id); setForm(null); }}>{tr('حذف')}</Btn>}
            <Btn onClick={() => setForm(null)}>{tr('إلغاء')}</Btn>
            <Btn variant="primary" icon={Check} disabled={!(form.title || '').trim()} onClick={submit}>{tr('حفظ')}</Btn>
          </>
        )}>
        {form && (
          <div className="space-y-3">
            <Field label={tr('المهمة')}><TextInput value={form.title} autoFocus onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={tr('مثال: عزل السطح')} /></Field>
            <Field label={tr('المرحلة')}><PhaseButtons value={form.phase || null} onChange={(v) => setForm({ ...form, phase: v || '' })} /></Field>
            <Field label={tr('الحالة')}><Segmented options={TASK_STATUSES} value={form.status} onChange={(v) => setForm({ ...form, status: v })} /></Field>
            <Field label={tr('الميعاد المطلوب (اختياري)')}><TextInput type="date" value={form.due || ''} onChange={(e) => setForm({ ...form, due: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!delId} danger title={tr('حذف المهمة')} confirmLabel={tr('حذف')} message={tr('هل تريد حذف المهمة دي؟')}
        onCancel={() => setDelId(null)} onConfirm={() => { save(tasks.filter((x) => x.id !== delId), tr('تم حذف المهمة')); setDelId(null); }} />
    </div>
  );
}

// --- 8.15 الموردين والمستحقات ---
const waPhone = (phone) => {
  const d = String(phone || '').replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0')) return `20${d.slice(1)}`; // رقم مصري محلي
  return d;
};
// رسالة واتساب بالعربي دايماً (للطرف) — بتتفتح جاهزة ومش بتتبعت لوحدها
function buildWhatsAppText(party, row, numerals) {
  const m = (k) => {
    const s = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Math.abs(k) / 100);
    return `${numerals === 'arabic' ? toArabicNumerals(s) : s} ج.م`;
  };
  const state = row.balance > 0 ? `مستحق لكم: ${m(row.balance)}` : row.balance < 0 ? `مقدم عندكم: ${m(row.balance)}` : 'الحساب خالص';
  return [
    `السلام عليكم ${party.name}`,
    `ملخص الحساب — ${PROJECT_RAW.name}`,
    `إجمالي التعامل: ${m(row.net)}`,
    `المدفوع: ${m(row.paid)}`,
    state,
    `حتى ${formatDate(todayISO(), numerals)}`,
  ].join('\n');
}

function PaymentModal({ open, party, suggested, onClose }) {
  const { addPayment } = useApp();
  const { t, fmt } = useTheme();
  const [f, setF] = useState({ amount: null, date: todayISO(), method: 'cash', note: '' });
  useEffect(() => { if (open) setF({ amount: suggested > 0 ? suggested : null, date: todayISO(), method: 'cash', note: '' }); }, [open, suggested]);
  if (!open || !party) return null;
  const ok = f.amount > 0 && f.date;
  return (
    <Modal open onClose={onClose} title={`${tr('سداد دفعة')} — ${party.name}`}
      footer={<><Btn onClick={onClose}>{tr('إلغاء')}</Btn><Btn variant="primary" icon={Check} disabled={!ok} onClick={() => { addPayment({ partyId: party.id, amount: Math.round(f.amount), date: f.date, method: f.method, note: f.note.trim() || (suggested > 0 ? 'سداد' : 'دفعة مقدمة') }); onClose(); }}>{tr('تسجيل الدفعة')}</Btn></>}>
      <div className="space-y-3">
        <Field label={tr('المبلغ (ج.م)')} hint={suggested > 0 ? `${tr('المستحق له')}: ${fmt.money(suggested)}` : tr('لو مفيش مستحق، الدفعة بتتسجّل مقدم عنده')}>
          <MoneyInput k={f.amount} onChange={(v) => setF({ ...f, amount: v })} />
        </Field>
        {suggested > 0 && (
          <div className="flex flex-wrap gap-2">
            <Chip onClick={() => setF({ ...f, amount: suggested })}>{tr('الكل')} <Money k={suggested} /></Chip>
            <Chip onClick={() => setF({ ...f, amount: Math.round(suggested / 2 / 100) * 100 })}>{tr('نص المبلغ')}</Chip>
          </div>
        )}
        <Field label={tr('التاريخ')}><TextInput type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label={tr('طريقة الدفع')}><Segmented options={PAY_METHODS} value={f.method} onChange={(v) => setF({ ...f, method: v })} /></Field>
        <Field label={tr('ملاحظة (اختياري)')}><TextInput value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <p className={cx('text-xs', t.cardMuted)}>{tr('الدفعة دي مش مربوطة بقيد — بتتخصم من رصيد الطرف')}</p>
      </div>
    </Modal>
  );
}

function StatementModal({ party, onClose, onPay }) {
  const { data, deletePayment, startPrint } = useApp();
  const { t, fmt } = useTheme();
  const [delId, setDelId] = useState(null);
  if (!party) return null;
  const lines = selectStatement(data, party.id);
  const row = selectPartyBalances(data).find((r) => r.partyId === party.id) || { net: 0, paid: 0, balance: 0 };
  const wa = `https://wa.me/${waPhone(party.phone)}?text=${encodeURIComponent(buildWhatsAppText(party, row, fmt.numerals))}`;
  const label = (l) => (l.payment ? (l.kind === 'refund' ? tr('استرداد') : tr('دفعة')) : TYPE_LABEL[l.kind]);
  return (
    <Modal open wide onClose={onClose} title={`${tr('كشف حساب')} — ${party.name}`}
      footer={(
        <>
          <a href={wa} target="_blank" rel="noopener noreferrer" className={cx('inline-flex items-center justify-center gap-2 rounded-xl font-bold min-h-11 px-4', t.btnSecondary)}><MessageCircle size={18} aria-hidden="true" />{tr('واتساب')}</a>
          <Btn icon={Printer} onClick={() => startPrint({ kind: 'statement', partyId: party.id })}>{tr('طباعة')}</Btn>
          <Btn variant="primary" icon={Wallet} onClick={() => onPay(party, row.balance)}>{tr('سداد دفعة')}</Btn>
        </>
      )}>
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className={cx('p-2', t.inset)}><div className={cx('text-xs font-bold', t.cardMuted)}>{tr('إجمالي التعامل')}</div><div className="font-extrabold tabular-nums"><Money k={row.net} /></div></div>
          <div className={cx('p-2', t.inset)}><div className={cx('text-xs font-bold', t.cardMuted)}>{tr('المدفوع')}</div><div className="font-extrabold tabular-nums"><Money k={row.paid} /></div></div>
          <div className={cx('p-2 flex flex-col items-center justify-center gap-1', t.inset)}><div className={cx('text-xs font-bold', t.cardMuted)}>{tr('الرصيد')}</div><BalanceBadge balance={row.balance} /></div>
        </div>
        {!lines.length ? <p className={cx('text-sm', t.cardMuted)}>{tr('لا توجد حركات بعد')}</p> : (
          <div className="overflow-x-auto -mx-4 px-4">
            <table className="w-full text-sm min-w-[34rem]">
              <thead className={cx('border-b-2 text-start', t.divider)}>
                <tr className="font-extrabold">{[tr('التاريخ'), tr('البيان'), tr('عليه'), tr('له/مدفوع'), tr('الرصيد'), ''].map((h, i) => <th key={i} className="p-2 whitespace-nowrap text-start">{h}</th>)}</tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id} className={cx('border-b align-top', t.divider)}>
                    <td className="p-2 whitespace-nowrap">{fmt.date(l.date)}</td>
                    <td className="p-2"><div className="font-bold">{label(l)}{l.method && l.payment ? ` · ${PAY_METHOD_LABEL[l.method]}` : ''}</div>{l.text && <div className={cx('text-xs', t.cardMuted)}>{tr(l.text)}</div>}</td>
                    <td className="p-2 tabular-nums whitespace-nowrap">{l.debit ? <Money k={l.debit} /> : ''}</td>
                    <td className="p-2 tabular-nums whitespace-nowrap">{l.credit ? <Money k={l.credit} /> : ''}</td>
                    <td className="p-2 tabular-nums whitespace-nowrap font-extrabold"><Money k={l.balance} /></td>
                    <td className="p-2">{l.payment && <button type="button" className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center', t.btnSecondary)} onClick={() => setDelId(l.id)} aria-label={tr('حذف الدفعة')}><Trash2 size={16} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={cx('text-xs', t.cardMuted)}>{tr('الرصيد الموجب = مستحق له، والسالب = مقدم عنده')}</p>
      </div>
      <ConfirmDialog open={!!delId} danger title={tr('حذف الدفعة')} confirmLabel={tr('حذف')} message={tr('هل تريد حذف الدفعة دي؟ الرصيد هيتغير.')}
        onCancel={() => setDelId(null)} onConfirm={() => { deletePayment(delId); setDelId(null); }} />
    </Modal>
  );
}

function PayablesPage() {
  const { data } = useApp();
  const { t, fmt, sizes } = useTheme();
  const [kind, setKind] = useState('');
  const [stmt, setStmt] = useState(null);
  const [pay, setPay] = useState(null);
  const pay0 = useMemo(() => selectPayables(data), [data]);
  const rows = useMemo(() => {
    const byParty = new Map(pay0.rows.filter((r) => r.partyId).map((r) => [r.partyId, r]));
    return data.parties
      .filter((p) => !kind || p.kind === kind)
      .map((p) => ({ party: p, ...(byParty.get(p.id) || { net: 0, gross: 0, paid: 0, balance: 0, lastDate: '' }) }))
      .sort((a, b) => b.balance - a.balance || Math.abs(b.net) - Math.abs(a.net));
  }, [data.parties, pay0, kind]);
  const stmtParty = stmt ? data.parties.find((p) => p.id === stmt) : null;
  return (
    <div className="space-y-4">
      <PageHeader title={tr('الموردين والمستحقات')} subtitle={tr('رصيد كل طرف = قيوده − اللي اتدفعله')} icon={Wallet} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card><div className={cx('text-sm font-bold', t.cardMuted)}>{tr('المستحقات علينا')}</div><div className={cx(sizes.md, t.bigNum, 'tabular-nums text-red-700')}><Money k={pay0.payables} /></div></Card>
        <Card><div className={cx('text-sm font-bold', t.cardMuted)}>{tr('مقدمات عند الموردين')}</div><div className={cx(sizes.md, t.bigNum, 'tabular-nums text-blue-800')}><Money k={pay0.advances} /></div></Card>
        <Card><div className={cx('text-sm font-bold', t.cardMuted)}>{tr('المدفوع فعلياً')}</div><div className={cx(sizes.md, t.bigNum, 'tabular-nums')}><Money k={pay0.paid} /></div></Card>
      </div>
      <Segmented options={[{ id: '', label: tr('الكل') }, ...PARTY_KINDS]} value={kind} onChange={setKind} />
      {!rows.length ? (
        <EmptyState icon={Users} title={tr('لا توجد أطراف بعد')} text={tr('الأطراف بتتضاف من بطاقة التأكيد لما تذكر اسم المورد أو المقاول.')} />
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <Card key={r.party.id} className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <button type="button" className="min-w-0 text-start min-h-11" onClick={() => setStmt(r.party.id)}>
                  <div className="font-extrabold break-words">{r.party.name}</div>
                  <div className={cx('text-xs', t.cardMuted)}>{PARTY_KIND_LABEL[r.party.kind]}{r.lastDate ? ` · ${tr('آخر حركة')} ${fmt.date(r.lastDate)}` : ''}</div>
                </button>
                <BalanceBadge balance={r.balance} className="shrink-0" />
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className={t.cardMuted}>{tr('إجمالي التعامل')}: </span><span className="font-bold tabular-nums"><Money k={r.net} /></span></div>
                <div><span className={t.cardMuted}>{tr('المدفوع')}: </span><span className="font-bold tabular-nums"><Money k={r.paid} /></span></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" icon={FileText} onClick={() => setStmt(r.party.id)}>{tr('كشف حساب')}</Btn>
                <Btn size="sm" variant={r.balance > 0 ? 'primary' : 'secondary'} icon={Wallet} onClick={() => setPay({ party: r.party, suggested: r.balance })}>{tr('سداد دفعة')}</Btn>
                <a href={`https://wa.me/${waPhone(r.party.phone)}?text=${encodeURIComponent(buildWhatsAppText(r.party, r, fmt.numerals))}`} target="_blank" rel="noopener noreferrer"
                  className={cx('inline-flex items-center justify-center gap-2 rounded-xl font-bold min-h-11 px-3 text-sm', t.btnSecondary)}><MessageCircle size={16} aria-hidden="true" />{tr('واتساب')}</a>
              </div>
            </Card>
          ))}
        </div>
      )}
      {stmtParty && <StatementModal party={stmtParty} onClose={() => setStmt(null)} onPay={(p, bal) => setPay({ party: p, suggested: bal })} />}
      <PaymentModal open={!!pay} party={pay && pay.party} suggested={pay ? pay.suggested : 0} onClose={() => setPay(null)} />
    </div>
  );
}

// --- 8.16 التكلفة المتوقعة ---
/* الصفحة بتعرض أرقام متوقعة كحسابات عادية — المعامل نفسه مبيظهرش إلا جوه نافذة الترس وهي مفتوحة.
 * الصفحات (المواد/العمالة/النثريات) بتتعرض بنفس مكوّناتها عن طريق ViewDataCtx ببيانات مُسقطة. */
const ViewDataCtx = createContext(null);
const PROJ_TABS = [
  { id: 'materials', get label() { return tr('المواد'); } },
  { id: 'labor', get label() { return tr('العمالة'); } },
  { id: 'misc', get label() { return tr('النثريات'); } },
  { id: 'phases', get label() { return tr('حسب المرحلة'); } },
  { id: 'all', get label() { return tr('السجل الكامل'); } },
];
function buildProjectedCSV(data, rate) {
  const entries = projectEntries(data.entries, rate);
  const partyName = (id) => data.parties.find((p) => p.id === id)?.name || '';
  const head = [tr('التاريخ'), tr('النوع'), tr('الصنف'), tr('الكمية'), tr('الوحدة'), tr('سعر الوحدة (ج.م)'), tr('الإجمالي (ج.م)'), tr('الأثر على الصافي (ج.م)'), tr('الفئة'), tr('المرحلة'), tr('الطرف')];
  const rows = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt).map((e) => [
    e.date, TYPE_LABEL[e.type], e.item, e.quantity ?? '', e.unit || '',
    e.unitPrice !== null && e.unitPrice !== undefined ? fromKurush(e.unitPrice).toFixed(2) : '',
    fromKurush(e.total).toFixed(2), fromKurush(signedTotal(e)).toFixed(2),
    CATEGORY_LABEL[e.category], e.phase ? `${e.phase} ${getPhase(e.phase).short}` : UNASSIGNED_LABEL, partyName(e.partyId),
  ]);
  const tt = selectTotals(entries, data.settings);
  const top = [[tr('التكلفة المتوقعة'), PROJECT.name], [tr('التاريخ'), todayISO()], []];
  const summary = [[], [tr('الملخص')], [tr('إجمالي المصروفات'), fromKurush(tt.gross).toFixed(2)], [tr('المرتجعات والخصومات'), fromKurush(tt.reductions).toFixed(2)], [tr('الصافي'), fromKurush(tt.net).toFixed(2)], [tr('القيمة التأسيسية'), fromKurush(tt.baseline).toFixed(2)], [tr('الإجمالي التراكمي'), fromKurush(tt.cumulative).toFixed(2)]];
  return `﻿${[...top, head, ...rows, ...summary].map((r) => r.map(csvCell).join(',')).join('\r\n')}`;
}

function ProjectedPage() {
  const { data, updateSettings, startPrint, notify } = useApp();
  const { t, fmt, sizes } = useTheme();
  const saved = Number(data.settings.projectionRate);
  const [rate, setRate] = useState(Number.isFinite(saved) ? saved : 30);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('materials');
  const entries = useMemo(() => projectEntries(data.entries, rate), [data.entries, rate]);
  const view = useMemo(() => ({ ...data, entries, payments: [], projected: true }), [data, entries]);
  const totals = selectTotals(entries, data.settings);
  const phases = useMemo(() => selectByPhase(entries, data.settings).filter((p) => p.count > 0), [entries, data.settings]);
  const close = () => { setOpen(false); if (rate !== saved) updateSettings({ projectionRate: rate }); };
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  return (
    <div className="space-y-4">
      <PageHeader title={tr('التكلفة المتوقعة')} subtitle={PROJECT.name} icon={TrendingUp}
        action={<button type="button" onClick={() => setOpen(true)} className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center shrink-0', t.btnSecondary)} aria-label={tr('إعدادات الصفحة')}><SettingsIcon size={20} /></button>} />
      <StatCard hero icon={Wallet} label={tr('صافي تكلفة الاستكمال')} k={totals.net} hint={tr('إجمالي المصروفات ناقص المرتجعات والخصومات')} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={FileText} label={tr('إجمالي مصروفات الاستكمال')} k={totals.gross} />
        <StatCard icon={RotateCcw} label={tr('المرتجعات والخصومات')} k={totals.reductions} />
        <StatCard icon={Building2} label={tr('القيمة التأسيسية')} k={totals.baseline} hint={tr('الأرض + الهيكل الخرساني')} />
        <StatCard icon={Layers} label={tr('الإجمالي التراكمي')} k={totals.cumulative} hint={tr('التأسيسية + صافي الاستكمال')} />
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Btn icon={Printer} onClick={() => startPrint({ kind: 'projection', rate })}>{tr('طباعة')}</Btn>
          <Btn icon={Download} onClick={() => { downloadFile(`${tr('التكلفة-المتوقعة')}-${todayISO()}.csv`, buildProjectedCSV(data, rate), 'text/csv;charset=utf-8'); notify(tr('تم تصدير ملف CSV')); }}>{tr('تصدير CSV')}</Btn>
        </div>
      </Card>
      <div className="overflow-x-auto -mx-3 px-3"><div className="w-max"><Segmented options={PROJ_TABS} value={tab} onChange={setTab} /></div></div>
      <ViewDataCtx.Provider value={view}>
        {tab === 'materials' && <MaterialsPage />}
        {tab === 'labor' && <LaborPage />}
        {tab === 'misc' && <MiscPage />}
      </ViewDataCtx.Provider>
      {tab === 'phases' && (
        <div className="space-y-2">
          {phases.map((p) => (
            <Card key={p.id} className="space-y-2">
              <div className="flex justify-between gap-2 items-start">
                <div className="min-w-0"><div className="flex items-center gap-2 flex-wrap">{p.id !== UNASSIGNED && <Badge>{p.id}</Badge>}<span className="font-extrabold">{p.name}</span></div><div className={cx('text-xs mt-1', t.cardMuted)}>{fmt.num(p.count)} {tr('قيد')}</div></div>
                <div className="font-extrabold tabular-nums shrink-0"><Money k={p.net} /></div>
              </div>
              <ProgressBar pct={totals.net ? (p.net / totals.net) * 100 : 0} status="ok" />
              <div className="flex flex-wrap gap-3 text-xs font-bold">{p.byCategory.filter((c) => c.net).map((c) => <span key={c.id}>{CATEGORY_LABEL[c.id]}: <Money k={c.net} /></span>)}</div>
            </Card>
          ))}
        </div>
      )}
      {tab === 'all' && (
        <Card className="p-0 overflow-x-auto">
          <table className="w-full text-sm min-w-[36rem]">
            <thead className={cx('border-b-2 text-start', t.divider)}>
              <tr className="font-extrabold">{[tr('التاريخ'), tr('الصنف'), tr('الكمية'), tr('سعر الوحدة'), tr('الإجمالي'), tr('الفئة'), tr('المرحلة')].map((h) => <th key={h} className="p-2 whitespace-nowrap text-start">{h}</th>)}</tr>
            </thead>
            <tbody>
              {[...entries].sort(sortNewestFirst).map((e) => (
                <tr key={e.id} className={cx('border-b align-top', t.divider)}>
                  <td className="p-2 whitespace-nowrap">{fmt.date(e.date)}</td>
                  <td className="p-2"><div className="font-bold">{e.item}</div><TypeBadge type={e.type} /></td>
                  <td className="p-2 whitespace-nowrap tabular-nums">{e.quantity ? `${fmt.num(e.quantity)} ${tr(e.unit || '')}` : '—'}</td>
                  <td className="p-2 whitespace-nowrap tabular-nums">{e.unitPrice !== null && e.unitPrice !== undefined ? fmt.money(e.unitPrice) : '—'}</td>
                  <td className={cx('p-2 whitespace-nowrap tabular-nums font-extrabold', isReduction(e) ? t.dangerText : '')}>{isReduction(e) ? '−' : ''}{fmt.money(e.total)}</td>
                  <td className="p-2"><CategoryBadge category={e.category} /></td>
                  <td className="p-2"><PhaseBadge phase={e.phase} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Modal open={open} onClose={close} title={tr('إعدادات الصفحة')} footer={<Btn variant="primary" icon={Check} onClick={close}>{tr('تم')}</Btn>}>
        <div className="space-y-4">
          <Field label="%">
            <div className="flex items-center gap-3">
              <input type="number" inputMode="numeric" min="0" max="100" value={rate} onChange={(e) => setRate(clamp(e.target.value))}
                className={cx('w-24 min-h-11 px-3 text-lg font-bold tabular-nums', t.input)} dir="ltr" aria-label="%" />
              <input type="range" min="0" max="100" step="1" value={rate} onChange={(e) => setRate(clamp(e.target.value))} className="flex-1 accent-amber-500 h-11" aria-label="%" />
            </div>
          </Field>
          <div className="flex flex-wrap gap-2">{[10, 20, 30, 50].map((v) => <Chip key={v} active={rate === v} onClick={() => setRate(v)}>{fmt.num(v)}</Chip>)}</div>
        </div>
      </Modal>
    </div>
  );
}

// --- 8.17 PWA: التثبيت، الاتصال، التحديث، حماية البيانات، تذكير النسخة الاحتياطية ---
const LAST_BACKUP_KEY = 'building-ledger-last-backup';
const BACKUP_SNOOZE_KEY = 'building-ledger-backup-snooze';
const IOS_TIP_KEY = 'building-ledger-ios-tip';
const WEEK_MS = 7 * 24 * 3600 * 1000;
const lsGet = (k) => { try { return window.localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { window.localStorage.setItem(k, v); } catch (e) { /* تجاهل */ } };
function usePWA() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  const [installEvt, setInstallEvt] = useState(null);
  const [installed, setInstalled] = useState(() => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true));
  const [updateReg, setUpdateReg] = useState(null);
  const [iosTip, setIosTip] = useState(false);
  const [backupDue, setBackupDue] = useState(false);
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    const bip = (e) => { e.preventDefault(); setInstallEvt(e); };
    const done = () => { setInstalled(true); setInstallEvt(null); };
    const upd = (e) => setUpdateReg(e.detail || window.__swReg || null);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    window.addEventListener('beforeinstallprompt', bip); window.addEventListener('appinstalled', done);
    window.addEventListener('sw-update', upd);
    if (window.__swReg && window.__swReg.waiting && navigator.serviceWorker?.controller) setUpdateReg(window.__swReg);
    // حماية البيانات من المسح التلقائي للمتصفح
    if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((p) => { if (!p) navigator.storage.persist(); }).catch(() => {});
    // iPhone: تعليمات الإضافة للشاشة الرئيسية مرة واحدة
    const ua = navigator.userAgent || '';
    const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios && !installed && !lsGet(IOS_TIP_KEY)) setIosTip(true);
    // تذكير أسبوعي بالنسخة الاحتياطية (أول مرة بيبدأ العد من دلوقتي)
    if (!lsGet(LAST_BACKUP_KEY)) lsSet(LAST_BACKUP_KEY, String(Date.now()));
    const last = Math.max(Number(lsGet(LAST_BACKUP_KEY)) || 0, Number(lsGet(BACKUP_SNOOZE_KEY)) || 0);
    setBackupDue(Date.now() - last > WEEK_MS);
    return () => {
      window.removeEventListener('online', on); window.removeEventListener('offline', off);
      window.removeEventListener('beforeinstallprompt', bip); window.removeEventListener('appinstalled', done);
      window.removeEventListener('sw-update', upd);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    online, installed, iosTip, backupDue, updateReady: !!updateReg,
    canInstall: !!installEvt && !installed,
    install: async () => { if (!installEvt) return; installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { /* تجاهل */ } setInstallEvt(null); },
    dismissIosTip: () => { lsSet(IOS_TIP_KEY, '1'); setIosTip(false); },
    snoozeBackup: () => { lsSet(BACKUP_SNOOZE_KEY, String(Date.now())); setBackupDue(false); },
    backupDone: () => { lsSet(LAST_BACKUP_KEY, String(Date.now())); setBackupDue(false); },
    applyUpdate: () => {
      const reg = updateReg || window.__swReg;
      window.__swUpdating = true;
      if (reg && reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); else window.location.reload();
    },
  };
}
const backupFileName = () => `${tr('نسخة-احتياطية-العمارة')}-${todayISO()}.json`;
const backupJSON = (data, photos) => JSON.stringify({ ...data, ...(photos ? { photos } : {}), exportedAt: new Date().toISOString() }, null, 2);
// الصور مش جوه data — بنجيبها من مخزن الصور (السحابة أو الجهاز) ونحط الصورة الكاملة جنب بياناتها
async function collectPhotos(store) {
  const metas = await store.list();
  const out = [];
  for (const m of metas) {
    if (!m || !m.id) continue;
    let full = null;
    try { full = await store.getFull(m.id); } catch (e) { full = null; }
    out.push({ ...m, full: full || m.thumb || null });
  }
  return out;
}
async function restorePhotos(store, photos, onProgress) {
  let done = 0;
  for (const p of photos) {
    if (!p || !p.id || typeof p.full !== 'string') continue;
    const { full, ...meta } = p;
    await store.add(meta, full);
    done += 1; if (onProgress) onProgress(done);
  }
  return done;
}
async function downloadFullBackup(data, cloudUid, withPhotos = true) {
  const photos = withPhotos ? await collectPhotos(photoStoreFor(cloudUid)).catch(() => []) : null;
  downloadFile(backupFileName(), backupJSON(data, photos), 'application/json');
  return photos ? photos.length : 0;
}

function ConnectionPill() {
  const { online } = useApp();
  return online
    ? <span className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-bold bg-emerald-700 text-white" title={tr('متصل')}><Wifi size={12} aria-hidden="true" /><span className="sr-only">{tr('متصل')}</span></span>
    : <span className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold bg-slate-200 text-slate-900" role="status"><WifiOff size={12} aria-hidden="true" />{tr('بدون نت')}</span>;
}

function InstallButton({ className = '', wide }) {
  const { pwa } = useApp();
  if (!pwa.canInstall) return null;
  return <Btn variant="primary" icon={Smartphone} className={cx(wide ? 'w-full' : '', className)} onClick={pwa.install}>{tr('تثبيت التطبيق')}</Btn>;
}

// أشرطة صغيرة فوق المحتوى: تحديث متاح، تعليمات iPhone، تذكير النسخة الاحتياطية
function PwaBanners() {
  const { pwa, data, markBackup, cloudUid, notify } = useApp();
  const bar = 'mx-3 mt-3 lg:mx-6 rounded-xl px-3 py-2 text-sm font-bold flex flex-wrap items-center gap-2';
  return (
    <>
      {pwa.updateReady && (
        <div className={cx(bar, 'bg-blue-800 text-white')} role="status">
          <RefreshCw size={16} aria-hidden="true" /><span className="flex-1 min-w-0">{tr('تحديث متاح للتطبيق')}</span>
          <button type="button" className="min-h-11 px-3 rounded-xl bg-white text-slate-900 font-extrabold" onClick={pwa.applyUpdate}>{tr('تحديث الآن')}</button>
        </div>
      )}
      {pwa.iosTip && (
        <div className={cx(bar, 'bg-white text-slate-900')} role="note">
          <Smartphone size={16} aria-hidden="true" />
          <span className="flex-1 min-w-0">{tr('لتثبيت التطبيق على iPhone: اضغط زر المشاركة ⎋ في Safari ثم «إضافة إلى الشاشة الرئيسية»')}</span>
          <button type="button" className="min-h-11 min-w-11 flex items-center justify-center" onClick={pwa.dismissIosTip} aria-label={tr('إخفاء التنبيه')}><X size={16} /></button>
        </div>
      )}
      {pwa.backupDue && (
        <div className={cx(bar, 'bg-amber-500 text-slate-900')} role="note">
          <Database size={16} aria-hidden="true" />
          <span className="flex-1 min-w-0">{tr('عدّى أسبوع من آخر نسخة احتياطية — خد نسخة JSON واحفظها على Drive أو واتساب')}</span>
          <button type="button" className="min-h-11 px-3 rounded-xl bg-slate-900 text-white font-extrabold" onClick={async () => { notify(tr('جاري تجهيز النسخة الاحتياطية…')); await downloadFullBackup(data, cloudUid); markBackup(); }}>{tr('حفظ نسخة')}</button>
          <button type="button" className="min-h-11 px-2 underline" onClick={pwa.snoozeBackup}>{tr('بعدين')}</button>
        </div>
      )}
    </>
  );
}

// --- 8.12 المزامنة: شارة الحالة، شاشة الدخول، بطاقة الحساب ---
const AUTH_ERRORS = {
  'auth/unauthorized-domain': 'هذا الموقع غير مضاف في Firebase ← Authentication ← Settings ← Authorized domains.',
  'auth/popup-closed-by-user': 'تم إغلاق نافذة الدخول قبل الإكمال.',
  'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت. أول تسجيل دخول يحتاج إنترنت.',
  'auth/operation-not-allowed': 'تسجيل الدخول بـ Google غير مفعّل في Firebase ← Authentication ← Sign-in method.',
  'permission-denied': 'Firestore رفض الوصول — راجع قواعد الأمان (Rules).',
};
const authErrorText = (code) => (code ? (tr(AUTH_ERRORS[code]) || `${tr("حدث خطأ")} (${code}). ${tr("حاول مرة أخرى")}.`) : null);

function SyncBadge() {
  const app = useApp();
  if (!app || !app.cloudEnabled) return null;
  const { cloudUid, sync } = app;
  let label; let cls; let Icon;
  if (!cloudUid) { label = tr("على الجهاز فقط"); cls = 'bg-slate-200 text-slate-900'; Icon = Database; }
  else if (sync.error) { label = tr("خطأ مزامنة"); cls = 'bg-red-700 text-white'; Icon = AlertTriangle; }
  else if (sync.pending || sync.fromCache) { label = tr("بانتظار النت"); cls = 'bg-amber-500 text-slate-900'; Icon = RotateCcw; }
  else { label = tr("متزامن"); cls = 'bg-emerald-700 text-white'; Icon = CheckCircle2; }
  // التباين: slate-900/slate-200 = 14.5:1، white/red-700 = 6.47:1، slate-900/amber-500 = 8.31:1، white/emerald-700 = 5.48:1
  return <span className={cx('inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold whitespace-nowrap', cls)} role="status"><Icon size={12} aria-hidden="true" />{label}</span>;
}

function GateScreen({ mode, slow, error, onSignIn, onLocal }) {
  const { t, lang } = useTheme();
  return (
    <div dir={lang === 'en' ? 'ltr' : 'rtl'} lang={lang} className={cx(t.page, 'min-h-screen w-full flex items-center justify-center p-4 relative isolate')} style={{ fontFamily: "'Cairo','Tajawal',system-ui,sans-serif" }}>
      <PageBackdrop />
      <div className="absolute top-3 end-3"><LangToggle /></div>
      <div className={cx(t.card, 'w-full max-w-md p-6 space-y-4 text-center')}>
        <div className="-mx-6 -mt-6 mb-2 rounded-t-2xl overflow-hidden flex justify-center pt-4" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)' }}><BuildingArt className="h-40 w-auto" /></div>
        <h1 className="text-2xl font-black">{tr("حسابات استكمال العمارة")}</h1>
        {mode === 'signin' ? (
          <>
            <p className={cx('text-base', t.cardMuted)}>{tr("سجّل الدخول بنفس حساب Google على الموبايل والكمبيوتر، وكل قيد تسجّله يظهر على الجهازين. التطبيق يشتغل من غير نت ويزامن أول ما النت يرجع")}.</p>
            <Btn variant="primary" size="lg" icon={User} className="w-full" onClick={onSignIn}>{tr("الدخول بحساب Google")}</Btn>
            <button type="button" className={cx('min-h-11 text-sm font-bold underline', t.cardMuted)} onClick={onLocal}>{tr("استخدام بدون حساب (على هذا الجهاز فقط")})</button>
          </>
        ) : (
          <>
            <p className="text-base font-bold flex items-center justify-center gap-2"><RotateCcw size={18} className="animate-spin" aria-hidden="true" />{tr("جاري تحميل بياناتك…")}</p>
            {slow && <p className={cx('text-sm', t.cardMuted)}>{tr("التحميل بياخد وقت أطول من المعتاد. أول فتح على أي جهاز محتاج إنترنت؛ بعد كده يشتغل أوفلاين")}.</p>}
            {slow && <button type="button" className={cx('min-h-11 text-sm font-bold underline', t.cardMuted)} onClick={onLocal}>{tr("متابعة بدون مزامنة")}</button>}
          </>
        )}
        {error && <p className={cx('rounded-xl p-3 text-sm font-bold', t.dangerBox)} role="alert">{authErrorText(error)}</p>}
      </div>
    </div>
  );
}

function AccountCard() {
  const { cloudEnabled, user, cloudUid, sync, doSignIn, doSignOut, chooseLocalOnly } = useApp();
  const { t } = useTheme();
  if (!cloudEnabled) return null;
  return (
    <Card className="space-y-3">
      <h3 className="font-extrabold flex items-center gap-2"><Users size={18} aria-hidden="true" />{tr("المزامنة بين الأجهزة")} <SyncBadge /></h3>
      {cloudUid ? (
        <>
          <p className="text-sm">{tr("مسجّل باسم")}: <span className="font-bold" dir="ltr">{user.email || user.displayName}</span></p>
          <p className={cx('text-sm', t.cardMuted)}>{tr("افتح الموقع على أي جهاز وسجّل بنفس الحساب لتظهر نفس البيانات. القيود المسجّلة بدون نت تُرفع تلقائياً عند رجوع الاتصال")}.</p>
          {sync.error && <p className={cx('text-sm font-bold', t.dangerText)}>{authErrorText(sync.error)}</p>}
          <Btn icon={X} onClick={doSignOut}>{tr("تسجيل الخروج")}</Btn>
        </>
      ) : (
        <>
          <p className={cx('text-sm', t.cardMuted)}>{tr("البيانات الآن على هذا الجهاز فقط. سجّل الدخول بحساب Google لربط الموبايل والكمبيوتر؛ أول دخول يرفع بيانات هذا الجهاز للحساب")}.</p>
          <Btn variant="primary" icon={User} onClick={() => { chooseLocalOnly(false); doSignIn(); }}>{tr("الدخول بحساب Google")}</Btn>
        </>
      )}
    </Card>
  );
}

// =============================================================================
// 9. التطبيق
// =============================================================================

const GLOBAL_CSS = `
  html, body { font-family: 'Cairo', 'Tajawal', system-ui, sans-serif; }
  body { margin: 0; overflow-x: hidden; }
  .tabular-nums { font-variant-numeric: tabular-nums; }
  input[type="date"] { min-width: 0; }
  @media print {
    @page { size: A4; margin: 12mm; }
    body { background: #fff !important; }
  }
`;

function useFonts() {
  useEffect(() => {
    if (document.getElementById('bl-fonts')) return;
    const pre = document.createElement('link');
    pre.rel = 'preconnect'; pre.href = 'https://fonts.gstatic.com'; pre.crossOrigin = 'anonymous';
    const link = document.createElement('link');
    link.id = 'bl-fonts'; link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&family=Tajawal:wght@400;500;700;800;900&display=swap';
    document.head.appendChild(pre); document.head.appendChild(link);
  }, []);
}

export default function App() {
  useFonts();
  // اللغة تفضيل للجهاز (مش بتتزامن) — تُحفظ محلياً
  const [lang, setLangState] = useState(() => { try { return window.localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ar'; } catch (e) { return 'ar'; } });
  const setLang = useCallback((v) => { setLangState(v); try { window.localStorage.setItem(LANG_KEY, v); } catch (e) { /* تجاهل */ } }, []);
  setLanguage(lang);
  // صورة الخلفية — تفضيل للجهاز
  const [ownBg, setBgState] = useState(() => { try { return window.localStorage.getItem(BG_KEY) || null; } catch (e) { return null; } });
  const [bgPick, setBgPickState] = useState(() => { try { return window.localStorage.getItem(BG_PICK_KEY) || 'auto'; } catch (e) { return 'auto'; } });
  const setBgPick = useCallback((v) => { setBgPickState(v); try { window.localStorage.setItem(BG_PICK_KEY, v); } catch (e) { /* تجاهل */ } }, []);
  const bgList = useMemo(() => {
    if (ownBg) return [ownBg];
    if (bgPick === 'auto') return BUILTIN_BGS.map((b) => b.src);
    const one = BUILTIN_BGS.find((b) => b.id === bgPick);
    return [one ? one.src : DEFAULT_BG];
  }, [ownBg, bgPick]);
  const [bgIndex, setBgIndex] = useState(0);
  useEffect(() => {
    setBgIndex(0);
    if (bgList.length < 2) return undefined;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return undefined;
    const id = setInterval(() => setBgIndex((i) => (i + 1) % bgList.length), BG_ROTATE_MS);
    return () => clearInterval(id);
  }, [bgList]);
  const bgImage = bgList[bgIndex] || DEFAULT_BG;
  const setBgImage = useCallback((v) => {
    try { if (v) window.localStorage.setItem(BG_KEY, v); else window.localStorage.removeItem(BG_KEY); } catch (e) { return false; }
    setBgState(v || null);
    return true;
  }, []);
  const pwa = usePWA();
  const online = pwa.online;
  const markBackup = pwa.backupDone;
  const [boot] = useState(() => (typeof window === 'undefined' ? { data: createEmptyData(), mode: 'memory', error: null } : loadData()));
  const [data, setData] = useState(boot.data);
  const dataRef = useRef(boot.data);
  const [mode, setMode] = useState(boot.mode);
  const [storageMsg, setStorageMsg] = useState(boot.error || (boot.mode === 'memory' ? tr("التخزين غير متاح في هذا المتصفح — البيانات في الذاكرة فقط وستضيع عند إغلاق الصفحة. صدّر نسخة احتياطية.") : null));
  const [page, setPage] = useState('dashboard');
  const [toast, setToast] = useState(null);
  const undoRef = useRef(null);
  const [editEntry, setEditEntry] = useState(null);
  const [reduceDraft, setReduceDraft] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  // الطباعة: null = التقرير العام، أو { kind: 'statement', partyId } / { kind: 'projection' }
  const [printView, setPrintView] = useState(null);
  const startPrint = useCallback((view) => {
    setPrintView(view || null);
    setTimeout(() => { window.print(); }, 60);
  }, []);
  useEffect(() => {
    const after = () => setPrintView(null);
    window.addEventListener('afterprint', after);
    return () => window.removeEventListener('afterprint', after);
  }, []);
  const [entryState, setEntryState] = useState({ tab: 'smart', text: '', drafts: [] });

  // --- المزامنة: undefined = جاري التحقق، null = غير مسجّل ---
  const cloudEnabled = !!getFirebase();
  const [user, setUser] = useState(cloudEnabled ? undefined : null);
  const [localOnly, setLocalOnly] = useState(() => { try { return window.localStorage.getItem(`${STORAGE_KEY}-local-only`) === '1'; } catch (e) { return false; } });
  const [cloudReady, setCloudReady] = useState(false);
  const [sync, setSync] = useState({ pending: false, fromCache: false, error: null });
  const [slowCloud, setSlowCloud] = useState(false);
  const [authError, setAuthError] = useState(null);
  const cloudUid = user && cloudReady ? user.uid : null;
  const cloudUidRef = useRef(null);
  cloudUidRef.current = cloudUid;

  useEffect(() => {
    if (!cloudEnabled) return undefined;
    const fb = getFirebase();
    getRedirectResult(fb.auth).catch((e) => setAuthError(e && e.code));
    return onAuthStateChanged(fb.auth, (u) => setUser(u || null));
  }, [cloudEnabled]);

  useEffect(() => {
    if (!user) { setCloudReady(false); return undefined; }
    setCloudReady(false); setSlowCloud(false);
    const timer = setTimeout(() => setSlowCloud(true), 10000);
    let seeded = false;
    let lastMeta = { fromCache: true };
    const unsub = subscribeCloud(user.uid, (cloud) => {
      if (cloud.settings === null) {
        // أول مرة لهذا الحساب: نرفع بيانات هذا الجهاز (التجريبية أو قيودك) — فقط بعد تأكيد الخادم أنه فارغ
        if (lastMeta.fromCache || seeded) return;
        seeded = true;
        const local = dataRef.current;
        writeCloudDiff(user.uid, { entries: [], parties: [], payments: [], settings: null }, local).catch((e) => setSync((s) => ({ ...s, error: e && e.code })));
        return;
      }
      clearTimeout(timer);
      const cloudVersion = Number(cloud.settings.schemaVersion) || 1;
      const next = migrate({ schemaVersion: cloudVersion, entries: cloud.entries, parties: cloud.parties, payments: cloud.payments, settings: cloud.settings });
      // حساب قديم (نسخة 1): نرفع دفعات الترحيل مرة واحدة — معرّفاتها ثابتة فمفيش تكرار لو جهازين رحّلوا مع بعض
      // أو بيانات اتصلّحت (دفعات ترحيل مكررة اتشالت) ← نكتب الفرق مرة واحدة
      const repaired = (next.payments || []).length !== (cloud.payments || []).length;
      if ((cloudVersion < SCHEMA_VERSION || repaired) && !lastMeta.fromCache) {
        writeCloudDiff(user.uid, { entries: cloud.entries, parties: cloud.parties, payments: cloud.payments, settings: cloud.settings }, next).catch((e) => setSync((s) => ({ ...s, error: e && e.code })));
      }
      dataRef.current = next;
      setData(next);
      setCloudReady(true);
    }, (st) => {
      if (st.error) { setSync((s) => ({ ...s, error: st.error })); return; }
      lastMeta = st;
      setSync({ pending: st.pending, fromCache: st.fromCache, error: null });
    });
    return () => { clearTimeout(timer); unsub(); };
  }, [user]);

  // حفظ محلي عند كل تغيير (في الوضع المحلي فقط؛ السحابة لها تخزينها الأوفلاين)
  useEffect(() => {
    if (mode !== 'storage' || cloudUid) return;
    if (!saveData(data)) {
      setMode('memory');
      setStorageMsg(tr("تعذّر الحفظ على الجهاز (المساحة ممتلئة أو التخزين معطّل) — البيانات في الذاكرة فقط. صدّر نسخة احتياطية."));
    }
  }, [data, mode, cloudUid]);

  const applyData = (prev, next) => {
    dataRef.current = next;
    setData(next);
    if (cloudUidRef.current) writeCloudDiff(cloudUidRef.current, prev, next).catch((e) => setSync((s) => ({ ...s, error: (e && e.code) || 'error' })));
  };
  const doSignIn = () => { setAuthError(null); cloudSignIn().catch((e) => setAuthError(e && e.code)); };
  const doSignOut = () => {
    const fb = getFirebase();
    if (!fb) return;
    signOut(fb.auth).then(() => { const local = loadData().data; dataRef.current = local; setData(local); });
  };
  const chooseLocalOnly = (v) => { setLocalOnly(v); try { window.localStorage.setItem(`${STORAGE_KEY}-local-only`, v ? '1' : '0'); } catch (e) { /* تجاهل */ } };

  applyProject(data.settings.project); // المساحة والمراحل والقاموس من بيانات المشروع
  const hc = !!data.settings.highContrast;
  const numerals = data.settings.numerals;
  const theme = useMemo(() => ({
    hc,
    lang,
    setLang,
    bgImage, ownBg, bgList, bgIndex, bgPick, setBgPick,
    setBgImage,
    t: hc ? TOKENS.hc : TOKENS.normal,
    sizes: hc ? NUM_SIZES.hc : NUM_SIZES.normal,
    fmt: {
      numerals,
      money: (k, o) => formatMoney(k, numerals, o),
      num: (v, d) => formatNumber(v, numerals, d ?? 3),
      date: (iso, o) => formatDate(iso, numerals, o),
    },
  }), [hc, numerals, lang, setLang, bgImage, ownBg, setBgImage, bgList, bgIndex, bgPick, setBgPick]);
  const t = theme.t;

  const go = useCallback((id) => { setPage(id); if (typeof window !== 'undefined') window.scrollTo({ top: 0 }); }, []);
  const notify = (message) => setToast({ id: uid('t'), message, undo: false });
  // كل تغيير يمرّ من هنا ويحفظ لقطة للتراجع
  const mutate = (fn, message, { undoable = true } = {}) => {
    const prev = dataRef.current;
    const next = fn(prev);
    if (next === prev) return;
    undoRef.current = prev;
    applyData(prev, next);
    if (message) setToast({ id: uid('t'), message, undo: undoable });
  };
  const undo = () => {
    if (undoRef.current) { applyData(dataRef.current, undoRef.current); undoRef.current = null; }
    setToast(null);
  };

  const commitDraft = (draft, { silent } = {}) => {
    const res = draftToEntries(draft, data);
    if (res.errors.length) return { ok: false, errors: res.errors };
    mutate((d) => ({ ...d, entries: [...d.entries, ...res.entries], payments: [...(d.payments || []), ...res.payments], parties: res.newParty ? [...d.parties, res.newParty] : d.parties }),
      silent ? tr("تم اعتماد القيود") : `${tr("تم اعتماد")}: ${draft.type === 'payment' ? tr(draft.payKind === 'advance' ? 'دفعة مقدمة' : 'سداد') : (draft.item || TYPE_LABEL[draft.type])}`);
    return { ok: true };
  };
  const addEntry = (entry, newParty, instantDiscount = 0, payInfo = {}) => {
    const party = newParty ? { id: uid('p'), name: newParty.name, kind: newParty.kind, phone: '', isDemo: false } : null;
    const e = { ...entry, partyId: party ? party.id : entry.partyId };
    const extra = instantDiscount > 0 ? [{ ...e, id: uid('e'), createdAt: e.createdAt + 1, type: 'discount', linkedEntryId: e.id, quantity: null, unit: '', unitPrice: null, total: instantDiscount, notes: 'خصم فوري', rawText: '' }] : [];
    // الدفع للإدخال اليدوي بنفس قواعد بطاقة التأكيد
    const pays = [];
    if (e.type === 'expense') {
      const due = e.total - Math.max(0, instantDiscount);
      let paid = due;
      if (e.partyId && payInfo.payStatus === 'credit') paid = 0;
      else if (e.partyId && payInfo.payStatus === 'partial') paid = Math.min(Math.max(0, Math.round(payInfo.paid || 0)), due);
      if (paid > 0) pays.push({ id: uid('pm'), partyId: e.partyId || null, date: e.date, createdAt: e.createdAt, amount: paid, method: e.partyId ? (payInfo.method || 'cash') : 'cash', entryId: e.id, kind: 'payment', note: '', isDemo: false });
    } else {
      const linked = dataRef.current.entries.find((x) => x.id === e.linkedEntryId);
      const lp = linked ? linked.partyId : null;
      const mode = payInfo.refundMode || (lp ? 'credit' : 'cash');
      if (mode === 'cash' && e.total > 0) pays.push({ id: uid('rf'), partyId: lp || null, date: e.date, createdAt: e.createdAt, amount: e.total, method: payInfo.method || 'cash', entryId: e.id, kind: 'refund', note: '', isDemo: false });
    }
    mutate((d) => ({ ...d, entries: [...d.entries, e, ...extra], payments: [...(d.payments || []), ...pays], parties: party ? [...d.parties, party] : d.parties }), `${tr("تم حفظ")}: ${e.item}`);
  };
  const addPayment = (pm, message) => mutate((d) => ({ ...d, payments: [...(d.payments || []), { id: uid('pm'), createdAt: Date.now(), method: 'cash', kind: 'payment', entryId: null, note: '', isDemo: false, ...pm }] }), message || tr('تم تسجيل الدفعة'));
  const deletePayment = (id) => mutate((d) => ({ ...d, payments: (d.payments || []).filter((p) => p.id !== id) }), tr('تم حذف الدفعة'));
  const updateEntry = (entry, newParty) => {
    const party = newParty ? { id: uid('p'), name: newParty.name, kind: newParty.kind, phone: '', isDemo: false } : null;
    const e = { ...entry, partyId: party ? party.id : entry.partyId };
    mutate((d) => ({
      ...d,
      parties: party ? [...d.parties, party] : d.parties,
      entries: d.entries.map((x) => {
        if (x.id === e.id) return e;
        // المرتجعات والخصومات ترث فئة ومرحلة القيد المرتبط
        if (x.linkedEntryId === e.id) return { ...x, category: e.category, phase: e.phase };
        return x;
      }),
      payments: syncEntryPayments(d, e),
    }), tr("تم حفظ التعديل"));
    setEditEntry(null);
  };
  // حذف القيد يحذف دفعاته المربوطة بيه
  const deleteEntries = (ids, message) => mutate((d) => ({ ...d, entries: d.entries.filter((e) => !ids.includes(e.id)), payments: (d.payments || []).filter((p) => !ids.includes(p.entryId)) }), message);
  const unlinkAndDelete = (id) => mutate((d) => ({ ...d, payments: (d.payments || []).filter((p) => p.entryId !== id), entries: d.entries.filter((e) => e.id !== id).map((e) => (e.linkedEntryId === id ? { ...e, linkedEntryId: null, notes: [e.notes, 'فُكّ ربطه بعد حذف القيد الأصلي'].filter(Boolean).join(' — ') } : e)) }), tr("تم الحذف وفك الربط"));
  const updateSettings = (patch, msg) => mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }), patch.baseline !== undefined ? tr("تم تعديل القيمة التأسيسية") : patch.project ? tr("تم حفظ بيانات المشروع") : patch.phaseBudgets ? tr("تم حفظ الميزانية") : (msg || null));
  const clearDemo = () => mutate((d) => {
    const demoIds = new Set(d.entries.filter((e) => e.isDemo).map((e) => e.id));
    return {
      ...d,
      entries: d.entries.filter((e) => !e.isDemo).map((e) => (demoIds.has(e.linkedEntryId) ? { ...e, linkedEntryId: null } : e)),
      parties: d.parties.filter((p) => !p.isDemo || d.entries.some((e) => !e.isDemo && e.partyId === p.id)),
      payments: (d.payments || []).filter((p) => !p.isDemo),
    };
  }, tr("تم مسح البيانات التجريبية"));
  const clearAll = () => mutate(() => createEmptyData(), tr("تم مسح كل البيانات"));
  const restoreData = (d) => mutate(() => migrate(d), tr("تمت استعادة النسخة الاحتياطية"));
  const updateParty = (id, patch) => mutate((d) => ({ ...d, parties: d.parties.map((p) => (p.id === id ? { ...p, ...patch } : p)) }), null);
  const deleteParty = (id) => mutate((d) => ({ ...d, parties: d.parties.filter((p) => p.id !== id) }), tr("تم حذف الطرف"));

  const openEdit = (e) => setEditEntry(e);
  const openReduce = (e) => setReduceDraft(makeReductionDraft(e, data.entries, 'return'));
  const requestDelete = (e) => setDeleteTarget(e);

  // الميكروفون العائم: يضيف ما يُقال كسطر جديد ويحلّله فوراً
  const speech = useSpeech((finalText) => {
    setEntryState((s) => {
      const text = s.text ? `${s.text.trim()}\n${finalText}` : finalText;
      const nd = parseText(finalText, { entries: data.entries, parties: data.parties }).map((d) => ({ ...d, key: uid('d') }));
      return { ...s, tab: 'smart', text, drafts: [...s.drafts, ...nd] };
    });
  });
  const onFab = () => {
    go('entry');
    setEntryState((s) => ({ ...s, tab: 'smart' }));
    if (speech.supported && !online && !speech.listening) {
      notify(tr('الميكروفون محتاج إنترنت — اكتب القيد'));
      setTimeout(() => { const el = document.getElementById('smart-text'); if (el) el.focus(); }, 50);
    } else if (speech.supported) { if (speech.listening) speech.stop(); else speech.start(); } else {
      setTimeout(() => { const el = document.getElementById('smart-text'); if (el) el.focus(); }, 50);
    }
  };

  const appValue = {
    online, pwa, markBackup, data, mode, go, notify, cloudEnabled, user, cloudUid, sync, doSignIn, doSignOut, chooseLocalOnly, entryState, setEntryState, speech, commitDraft, addEntry, updateEntry,
    openEdit, openReduce, requestDelete, updateSettings, addPayment, deletePayment, startPrint, clearDemo, clearAll, restoreData, updateParty, deleteParty,
  };
  const current = page === 'more' ? MORE_ITEM : (NAV_ITEMS.find((n) => n.id === page) || NAV_ITEMS[0]);
  const PageComp = current.component;
  const barItems = [...NAV_ITEMS.filter((n) => n.mobile === 'bar'), MORE_ITEM];
  const inMore = NAV_ITEMS.some((n) => n.id === page && n.mobile === 'more') || page === 'more';
  const deps = deleteTarget ? data.entries.filter((e) => e.linkedEntryId === deleteTarget.id) : [];

  const needsAuth = cloudEnabled && !localOnly && user === null;
  const loadingCloud = cloudEnabled && ((user === undefined && !localOnly) || (user && !cloudReady));
  if (needsAuth || loadingCloud) {
    return (
      <ThemeCtx.Provider value={theme}>
        <style>{GLOBAL_CSS}</style>
        <GateScreen
          mode={needsAuth ? 'signin' : 'loading'} slow={slowCloud} error={authError || sync.error}
          onSignIn={doSignIn} onLocal={() => { if (user) doSignOut(); chooseLocalOnly(true); }}
        />
      </ThemeCtx.Provider>
    );
  }

  return (
    <ThemeCtx.Provider value={theme}>
      <AppCtx.Provider value={appValue}>
        <style>{GLOBAL_CSS}</style>
        <div key={lang} dir={lang === 'en' ? 'ltr' : 'rtl'} lang={lang} className={cx(t.page, 'relative isolate min-h-screen w-full overflow-x-hidden print:hidden')} style={{ fontFamily: "'Cairo','Tajawal',system-ui,sans-serif" }}>
          <PageBackdrop />
          {/* القائمة الجانبية — من 1024px */}
          <aside className={cx('hidden lg:flex fixed top-0 start-0 bottom-0 w-64 flex-col z-30 border-e', t.nav, t.navBorder)}>
            <div className="p-5">
              <div className="font-black text-lg leading-tight">{tr("حسابات العمارة")}</div>
              <div className="mt-2 flex flex-wrap gap-1"><SyncBadge /><ConnectionPill /></div>
              <div className="text-xs mt-1">{PROJECT.location}</div>
            </div>
            <nav className="flex-1 px-3 space-y-1 overflow-y-auto" aria-label={tr("القائمة الرئيسية")}>
              {NAV_ITEMS.map((n) => (
                <button key={n.id} type="button" onClick={() => go(n.id)} aria-current={page === n.id ? 'page' : undefined}
                  className={cx('w-full min-h-11 px-3 rounded-xl flex items-center gap-3 font-bold text-start', page === n.id ? t.navActive : 'hover:bg-slate-800 hover:text-white')}>
                  <n.icon size={20} aria-hidden="true" />{n.label}
                </button>
              ))}
            </nav>
            <div className="p-3 space-y-2">
              <InstallButton wide />
              <LangToggle wide />
              <Btn variant={hc ? 'dark' : 'primary'} icon={hc ? Moon : Sun} className="w-full" onClick={() => updateSettings({ highContrast: !hc })}>{hc ? tr("الوضع العادي") : tr("إضاءة عالية")}</Btn>
            </div>
          </aside>

          <div className="lg:ms-64">
            {/* ترويسة الموبايل */}
            <header className={cx('lg:hidden sticky top-0 z-20 flex items-center justify-between gap-2 px-3 py-2 border-b', t.nav, t.navBorder)}>
              <div className="min-w-0">
                <div className="font-black leading-tight flex flex-wrap items-center gap-x-2 gap-y-0.5"><span className="truncate">{tr("حسابات العمارة")}</span> <SyncBadge /> <ConnectionPill /></div>
                <div className="text-xs truncate">{tr("صافي الاستكمال")}: <span className="font-bold tabular-nums">{theme.fmt.money(selectTotals(data.entries, data.settings).net)}</span></div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
              <LangToggle compact />
              <button type="button" onClick={() => updateSettings({ highContrast: !hc })} className={cx('min-h-11 min-w-11 px-3 rounded-xl flex items-center gap-1 font-bold text-sm shrink-0', t.navActive)} aria-label={hc ? tr("الوضع العادي") : tr("وضع الإضاءة العالية")}>
                {hc ? <Moon size={18} /> : <Sun size={18} />}{hc ? tr("عادي") : tr("شمس")}
              </button>
              </div>
            </header>

            {storageMsg && (
              <div className="mx-3 mt-3 lg:mx-6 rounded-xl px-3 py-2 text-sm font-bold flex items-start gap-2 bg-amber-500 text-slate-900" role="alert">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" /><span className="flex-1">{tr(storageMsg)}</span>
                <button type="button" className="min-h-11 min-w-11 -my-2 flex items-center justify-center" onClick={() => setStorageMsg(null)} aria-label={tr("إخفاء التنبيه")}><X size={16} /></button>
              </div>
            )}

            <PwaBanners />
            <main className="max-w-6xl mx-auto px-3 lg:px-6 pt-4 pb-40 lg:pb-12">
              <PageComp />
            </main>
          </div>

          {/* زر الميكروفون العائم — يعمل من أي شاشة */}
          <button type="button" onClick={onFab}
            className={cx('fixed z-30 end-4 bottom-24 lg:bottom-8 lg:end-8 w-16 h-16 rounded-full flex items-center justify-center shadow-xl border-4',
              speech.listening ? 'bg-red-700 text-white border-white animate-pulse' : 'bg-amber-500 text-slate-900 border-slate-900')}
            aria-label={speech.listening ? tr("إيقاف التسجيل") : tr("تسجيل قيد بالصوت")}>
            {speech.listening ? <MicOff size={28} /> : speech.supported ? <Mic size={28} /> : <PlusCircle size={28} />}
          </button>

          {/* الشريط السفلي — موبايل */}
          <nav className={cx('lg:hidden fixed bottom-0 inset-x-0 z-30 border-t grid grid-cols-5', t.nav, t.navBorder)} aria-label={tr("التنقل")}>
            {barItems.map((n) => {
              const active = n.id === 'more' ? inMore : page === n.id;
              return (
                <button key={n.id} type="button" onClick={() => go(n.id)} aria-current={active ? 'page' : undefined}
                  className={cx('min-h-16 flex flex-col items-center justify-center gap-0.5 text-xs font-bold m-1 rounded-xl', active ? t.navActive : '')}>
                  <n.icon size={22} aria-hidden="true" />{n.label}
                </button>
              );
            })}
          </nav>

          <UndoToast toast={toast} onUndo={undo} onClose={() => setToast(null)} />

          <Modal open={!!editEntry} onClose={() => setEditEntry(null)} title={tr("تعديل القيد")} wide>
            {editEntry && <EntryForm key={editEntry.id} data={data} initial={{ ...editEntry, totalManual: true }} submitLabel={tr("حفظ التعديل")} onCancel={() => setEditEntry(null)} onSubmit={(e, np) => updateEntry(e, np)} />}
          </Modal>

          <Modal open={!!reduceDraft} onClose={() => setReduceDraft(null)} title={tr("مرتجع / خصم")} wide>
            {reduceDraft && (
              <ConfirmCard draft={reduceDraft} data={data} index={0} total={1} onChange={setReduceDraft}
                onApprove={() => { const r = commitDraft(reduceDraft); if (r.ok) setReduceDraft(null); else setReduceDraft({ ...reduceDraft, flags: { ...reduceDraft.flags, commit: r.errors.join(' · ') } }); }} />
            )}
          </Modal>

          <ConfirmDialog
            open={!!deleteTarget && deps.length === 0} title={tr("حذف القيد")} danger confirmLabel={tr("حذف")}
            message={deleteTarget ? `${tr("هل تريد حذف")} "${deleteTarget.item}" ${tr("بقيمة")} ${theme.fmt.money(deleteTarget.total)}${tr("؟ يمكنك التراجع خلال 5 ثوانٍ")}.` : ''}
            onCancel={() => setDeleteTarget(null)} onConfirm={() => { deleteEntries([deleteTarget.id], tr("تم حذف القيد")); setDeleteTarget(null); }}
          />
          <Modal open={!!deleteTarget && deps.length > 0} onClose={() => setDeleteTarget(null)} title={tr("القيد عليه مرتجعات أو خصومات")}>
            {deleteTarget && deps.length > 0 && (
              <div className="space-y-3">
                <p>{tr("لا يمكن حذف")} "{deleteTarget.item}" {tr("مباشرة لأن عليه")} {theme.fmt.num(deps.length)} {tr("قيد مرتجع/خصم. اختر")}:</p>
                <div className="space-y-2">{deps.map((e) => <EntryCard key={e.id} e={e} data={data} compact />)}</div>
                <div className="flex flex-col gap-2">
                  <Btn variant="danger" icon={Trash2} onClick={() => { deleteEntries([deleteTarget.id, ...deps.map((e) => e.id)], tr("تم حذف القيد ومرتجعاته")); setDeleteTarget(null); }}>{tr("حذف القيد مع مرتجعاته وخصوماته")}</Btn>
                  <Btn icon={Unlink} onClick={() => { unlinkAndDelete(deleteTarget.id); setDeleteTarget(null); }}>{tr("فك الربط ثم حذف القيد فقط")}</Btn>
                  <Btn onClick={() => setDeleteTarget(null)}>{tr("إلغاء")}</Btn>
                </div>
              </div>
            )}
          </Modal>
        </div>
        <PrintReport data={data} view={printView} />
      </AppCtx.Provider>
    </ThemeCtx.Provider>
  );
}

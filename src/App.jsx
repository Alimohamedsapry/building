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
  Database, CheckCircle2, XCircle, Plus, Scissors,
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
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, writeBatch,
} from 'firebase/firestore';

// =============================================================================
// 1. الثوابت والقاموس
// =============================================================================

const STORAGE_KEY = 'building-ledger-v1';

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
const SCHEMA_VERSION = 1;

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
const UNASSIGNED_LABEL = 'غير مُخصَّص';

const CATEGORIES = [
  { id: 'materials', label: 'مواد' },
  { id: 'labor', label: 'عمالة' },
  { id: 'misc', label: 'نثريات' },
];
const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));

const ENTRY_TYPES = [
  { id: 'expense', label: 'مصروف' },
  { id: 'return', label: 'مرتجع' },
  { id: 'discount', label: 'خصم' },
];
const TYPE_LABEL = Object.fromEntries(ENTRY_TYPES.map((t) => [t.id, t.label]));

const PARTY_KINDS = [
  { id: 'supplier', label: 'مورد' },
  { id: 'contractor', label: 'مقاول' },
  { id: 'worker', label: 'عامل' },
];
const PARTY_KIND_LABEL = Object.fromEntries(PARTY_KINDS.map((k) => [k.id, k.label]));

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
  PROJECT = p;
  FLOOR_AREA_M2 = Number(p.floorArea) > 0 ? Number(p.floorArea) : DEFAULT_PROJECT.floorArea;
  FLOORS_COUNT = Number(p.floors) > 0 ? Number(p.floors) : DEFAULT_PROJECT.floors;
  TOTAL_FLOOR_AREA_M2 = FLOOR_AREA_M2 * FLOORS_COUNT;
  PHASES = p.phases;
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
  return currency ? `${out} ج.م` : out;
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
function formatDate(iso, numerals = 'latin', { weekday = false } = {}) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  let s = `${d} ${AR_MONTHS[m - 1]} ${y}`;
  if (weekday) s = `${AR_WEEKDAYS[dt.getDay()]} ${s}`;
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
    if (t.kind === 'num') {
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

  if (type !== 'expense') resolveReduction(draft, entries);
  return draft;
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
  if (draft.type === 'expense') {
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
  if (kind.includes('cement')) {
    add('20 شكارة أسمنت بـ 250 الشكارة', '2026-11-05', 3);
    add('١٠ شكاير أسمنت بـ ٢٦٠ الشكارة', '2026-11-25', 4);
  }
  return { entries, parties };
}

const PARSER_TESTS = [
  { name: 'طوب أحمر بسعر الألف', input: '30 ألف طوب أحمر سعر الألف 2100', expect: { quantity: 30, unit: 'ألف طوبة', unitPrice: 2100, total: 63000, category: 'materials', phase: 'P3' } },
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
  const saved = PROJECT;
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
    if ('splitTotal' in ex) chk('splitTotal', ex.splitTotal, d.link && d.link.split ? fromKurush(d.link.split.reduce((s, x) => s + x.value, 0)) : null);
    return { ...tc, pass: checks.every((c) => c.pass), checks, draft: d };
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
  };
}
function createEmptyData() {
  return { schemaVersion: SCHEMA_VERSION, entries: [], parties: [], settings: defaultSettings() };
}

/* الترحيل: كل نسخة قديمة تُرفع خطوة بخطوة حتى SCHEMA_VERSION.
 * لإضافة نسخة 2 في المرحلة الثانية:
 *   if (d.schemaVersion === 1) { ...تحويل...; d.schemaVersion = 2; } */
function migrate(input) {
  const d = input && typeof input === 'object' ? JSON.parse(JSON.stringify(input)) : createEmptyData();
  if (!d.schemaVersion) d.schemaVersion = 1;
  // if (d.schemaVersion === 1) { d = migrateV1toV2(d); }   ← مكان خطوات المرحلة الثانية
  d.entries = Array.isArray(d.entries) ? d.entries : [];
  d.parties = Array.isArray(d.parties) ? d.parties : [];
  const def = defaultSettings();
  d.settings = { ...def, ...(d.settings || {}) };
  d.settings.phaseBudgets = { ...def.phaseBudgets, ...((d.settings && d.settings.phaseBudgets) || {}) };
  d.settings.project = { ...def.project, ...((d.settings && d.settings.project) || {}) };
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
  return { entries, parties };
}
function withDemo(data) {
  const demo = buildDemoData();
  return { ...data, entries: [...demo.entries, ...data.entries], parties: [...demo.parties, ...data.parties] };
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
  const state = { entries: null, parties: null, settings: undefined, pending: {}, fromCache: {} };
  const emit = () => {
    if (state.entries === null || state.parties === null || state.settings === undefined) return;
    onData({ entries: state.entries, parties: state.parties, settings: state.settings });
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
  return () => { u1(); u2(); u3(); };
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
  // تحقّق نهائي من قواعد الرصيد قبل الكتابة
  const errors = [];
  let pool = data.entries;
  out.forEach((e) => {
    errors.push(...validateReduction(pool, e));
    pool = [...pool, e];
  });
  return { entries: out, newParty, errors };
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
        <div className={cx(sizes.hero, t.bigNum, 'mt-2 tabular-nums break-words')} dir="ltr" style={{ textAlign: 'right' }}><Money k={k} /></div>
        {hint && <div className="mt-1 text-sm font-semibold">{hint}</div>}
        {sub}
      </div>
    );
  }
  return (
    <Card>
      <div className={cx('flex items-center gap-2 text-sm font-bold', t.cardMuted)}>{Icon && <Icon size={18} aria-hidden="true" />}{label}</div>
      <div className={cx(sizes.md, t.bigNum, 'mt-1 tabular-nums')} style={{ textAlign: 'right' }}><Money k={k} /></div>
      {hint && <div className={cx('mt-1 text-xs font-semibold', t.cardMuted)}>{hint}</div>}
    </Card>
  );
}

function EmptyState({ icon: Icon = FileText, title, text, actionLabel = 'أضف أول قيد', onAction }) {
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
          <button type="button" onClick={onClose} className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center', t.btnSecondary)} aria-label="إغلاق"><X size={20} /></button>
        </div>
        <div className="p-4">{children}</div>
        {footer && <div className={cx('sticky bottom-0 p-4 border-t flex flex-wrap gap-2 justify-end bg-white', t.divider)}>{footer}</div>}
      </div>
    </div>
  );
}

function ConfirmDialog({ open, title, message, confirmLabel = 'تأكيد', danger, onConfirm, onCancel, children, confirmDisabled }) {
  return (
    <Modal open={open} onClose={onCancel} title={title} footer={(
      <>
        <Btn onClick={onCancel}>إلغاء</Btn>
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
        {flag && <Badge accent><AlertTriangle size={12} aria-hidden="true" />غير مؤكد</Badge>}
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

function Segmented({ options, value, onChange, flagged, suggestions = [], allowNone, noneLabel = 'بدون' }) {
  return (
    <div className="flex flex-wrap gap-2" role="group">
      {options.map((o) => (
        <Chip key={o.id} active={value === o.id} flagged={flagged} onClick={() => onChange(o.id)} title={o.title || o.label}>
          {o.label}
          {suggestions.includes(o.id) && value !== o.id && <span className="text-xs font-black">؟</span>}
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
      {p ? <>{p.name}{p.restriction && <> — <span className="font-black">{p.restriction}</span></>}</> : (suggestions.length ? `اقتراح: ${suggestions.map((s) => `${s} ${getPhase(s).short}`).join(' أو ')}` : 'القيد سيظهر في بند "غير مُخصَّص"')}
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

function FlagList({ flags }) {
  const { t } = useTheme();
  const list = Object.entries(flags || {});
  if (!list.length) return null;
  return (
    <ul className={cx('rounded-xl p-3 text-sm font-bold space-y-1', t.warnBox)}>
      {list.map(([k, v]) => <li key={k} className="flex items-start gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />{v}</li>)}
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
        <span className="flex-1 text-sm font-bold min-w-0">{toast.message}</span>
        {toast.undo && <button type="button" onClick={onUndo} className="min-h-11 px-3 rounded-xl bg-amber-500 text-slate-900 font-black flex items-center gap-1"><Undo2 size={18} aria-hidden="true" />تراجع ({left})</button>}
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
      rec.onerror = (ev) => { if (ev.error !== 'aborted') setError(SPEECH_ERRORS[ev.error] || 'حدث خطأ في التعرّف على الصوت. حاول مرة أخرى.'); };
      rec.onend = () => { setListening(false); setInterim(''); };
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch (e) {
      setError('تعذّر تشغيل الميكروفون. حاول مرة أخرى.');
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
        {allowNone && <option value="">— بدون طرف —</option>}
        {parties.map((p) => <option key={p.id} value={p.id}>{p.name} ({PARTY_KIND_LABEL[p.kind]})</option>)}
        <option value="__new">+ طرف جديد…</option>
      </Select>
      {adding && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <TextInput placeholder="اسم الطرف" value={name} onChange={(e) => setName(e.target.value)} className="sm:col-span-1" />
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            {PARTY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </Select>
          <div className="flex gap-2">
            <Btn variant="dark" size="sm" disabled={!name.trim()} onClick={() => { onChange({ newParty: { name: name.trim(), kind } }); setAdding(false); setName(''); }}>إضافة</Btn>
            <Btn size="sm" onClick={() => setAdding(false)}>إلغاء</Btn>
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
    <button type="button" onClick={onSelect} aria-pressed={selected} className={cx('w-full text-right rounded-xl p-3 min-h-11 border-2', selected ? 'border-slate-900 bg-slate-100' : 'border-slate-300 bg-white')}>
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <span className="font-extrabold flex items-center gap-2">
          <span className={cx('w-5 h-5 rounded-full border-2 border-slate-900 flex items-center justify-center', selected ? 'bg-slate-900' : '')}>{selected && <Check size={12} className="text-white" />}</span>
          {c.item}
        </span>
        {auto && <Badge accent>اختيار تلقائي</Badge>}
      </div>
      <div className={cx('mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-sm', t.cardMuted)}>
        <span><Calendar size={13} className="inline ml-1" aria-hidden="true" />{fmt.date(c.date)}</span>
        <span>{fmt.num(c.quantity)} {c.unit} × <Money k={c.unitPrice} /></span>
        <span>الرصيد: {c.balanceQty !== undefined ? `${fmt.num(c.balanceQty)} ${c.unit}` : ''} · <Money k={c.balanceValue} /></span>
        <span><User size={13} className="inline ml-1" aria-hidden="true" />{partyName || 'بدون مورد'}</span>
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
  const blockers = draftBlockers(draft);
  const isRed = draft.type !== 'expense';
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
    if (d.link.overflow && d.link.split) d.flags.link = d.link.splitShort ? 'الكمية أكبر من مجموع الأرصدة المتاحة' : 'الكمية تتجاوز رصيد أي فاتورة منفردة — يمكن تقسيم المرتجع';
  });

  const linked = draft.link && draft.link.selectedId ? entries.find((e) => e.id === draft.link.selectedId) : null;
  const autoId = draft.link ? draft.link.autoId : null;
  const expenseOptions = useMemo(() => entries.filter((e) => e.type === 'expense' && entryBalance(entries, e).value > 0).sort(sortNewestFirst), [entries]);
  const splitTotal = draft.link && draft.link.split ? draft.link.split.reduce((s, x) => s + x.value, 0) : 0;

  return (
    <Card className={cx('space-y-4', Object.keys(flags).length ? 'ring-4 ring-amber-500' : '')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {count > 1 && <Badge>سطر {fmt.num(index + 1)} من {fmt.num(count)}</Badge>}
            <TypeBadge type={draft.type} />
            {draft.type === 'expense' && <Badge>مصروف</Badge>}
          </div>
          {draft.rawText && <p className={cx('text-sm break-words', t.cardMuted)}>«{draft.rawText}»</p>}
        </div>
        {onDiscard && <button type="button" onClick={onDiscard} className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center shrink-0', t.btnSecondary)} aria-label="تجاهل هذا السطر"><X size={20} /></button>}
      </div>

      <div className={cx('p-3', t.inset)}>
        <div className="text-base font-extrabold break-words">{draft.item || <span className={t.warnText}>صنف غير محدد</span>}</div>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <Calculator size={18} aria-hidden="true" />
          <span className={cx('text-xl tabular-nums', t.bigNum)} dir="ltr">
            {draft.useSplit && draft.link?.split
              ? draft.link.split.map((s) => `${fmt.num(s.quantity)} × ${fmt.money(entries.find((e) => e.id === s.entryId)?.unitPrice, { currency: false })}`).join(' + ') + ` = ${fmt.money(splitTotal, { currency: false })}`
              : (draft.total !== null && draft.total !== undefined ? formatCalc(draft.quantity, draft.unitPrice, draft.total, fmt.numerals) : '؟')}
          </span>
          <span className="text-sm font-bold">ج.م {draft.unit && draft.quantity ? `· ${fmt.num(draft.quantity)} ${draft.unit}` : ''}</span>
        </div>
        {draft.notes && <div className={cx('text-sm mt-1', t.cardMuted)}>ملاحظة: {draft.notes}</div>}
      </div>

      <FlagList flags={flags} />

      {draft.amountAlt && (
        <div className="space-y-2">
          <div className="text-sm font-bold">المبلغ المذكور يعني:</div>
          <div className="flex flex-wrap gap-2">
            <Chip active onClick={() => update((d) => { delete d.flags.amount; d.amountAlt = null; })}>الإجمالي = <Money k={draft.total} /></Chip>
            <Chip flagged onClick={() => update((d) => { d.unitPrice = d.amountAlt.unitPrice; d.total = d.amountAlt.total; d.amountAlt = null; delete d.flags.amount; })}>سعر الوحدة ← إجمالي <Money k={draft.amountAlt.total} /></Chip>
          </div>
        </div>
      )}
      {draft.suggestions?.total?.length > 0 && draft.flags.total && (
        <div className="flex flex-wrap gap-2">
          {draft.suggestions.total.map((v) => <Chip key={v} flagged onClick={() => update((d) => { d.total = v; d.unitPrice = d.quantity ? Math.round(v / d.quantity) : v; delete d.flags.total; })}>الإجمالي <Money k={v} /></Chip>)}
        </div>
      )}

      {isRed && (
        <div className="space-y-2">
          <div className="text-sm font-bold flex items-center gap-2"><Link2 size={16} aria-hidden="true" />القيد المرتبط (يرث الفئة والمرحلة)</div>
          <Segmented options={[{ id: 'return', label: 'مرتجع' }, { id: 'discount', label: 'خصم' }]} value={draft.type} onChange={(v) => update((d) => { d.type = v; if (d.link) { d.link.request.quantity = v === 'return' ? d.link.request.quantity : null; } if (d.link?.selectedId) applyLinkSelection(d, d.link.selectedId, entries); })} />
          <div className="grid grid-cols-2 gap-2">
            {draft.type === 'return' && (
              <Field label={`الكمية المرتجعة${linked ? ` (${linked.unit})` : ''}`} flag={!draft.quantity}>
                <NumberInput value={draft.quantity} onChange={(q) => relink(draft.link?.selectedId, (r) => { r.quantity = q; r.unit = linked ? linked.unit : r.unit; r.amount = null; })} />
              </Field>
            )}
            {(draft.type === 'discount' || !draft.quantity) && (
              <Field label="القيمة (ج.م)" flag={!draft.total}>
                <MoneyInput k={draft.total} onChange={(v) => relink(draft.link?.selectedId, (r) => { r.amount = v; if (draft.type === 'return' && !r.quantity) r.quantity = null; })} />
              </Field>
            )}
          </div>
          {draft.link?.candidates?.length > 0 && (
            <div className="space-y-2">
              {draft.link.candidates.length > 1 && <div className={cx('text-xs font-bold', t.cardMuted)}>{fmt.num(draft.link.candidates.length)} فواتير مرشحة — المعلَّمة اختيار تلقائي ويمكن تغييرها بلمسة</div>}
              {draft.link.candidates.map((c) => (
                <LinkCandidate key={c.entryId} c={c} selected={!draft.useSplit && draft.link.selectedId === c.entryId} auto={c.entryId === autoId} partyName={partyById.get(c.partyId)?.name} onSelect={() => relink(c.entryId, null, (d) => { d.useSplit = false; })} />
              ))}
            </div>
          )}
          {draft.link?.overflow && draft.link.split && draft.link.split.length > 1 && (
            <div className={cx('rounded-xl p-3 space-y-2', t.warnBox)}>
              <div className="font-extrabold flex items-center gap-2"><Scissors size={16} aria-hidden="true" />تقسيم المرتجع على أكثر من فاتورة</div>
              {draft.link.split.map((s) => { const e = entries.find((x) => x.id === s.entryId); return (
                <div key={s.entryId} className="text-sm font-bold flex flex-wrap justify-between gap-2">
                  <span>{fmt.num(s.quantity)} {e?.unit} من فاتورة {fmt.date(e?.date)}</span><Money k={s.value} />
                </div>
              ); })}
              {draft.link.splitShort > 0 && <div className="text-sm font-black text-red-800">ينقص {fmt.num(draft.link.splitShort)} — لا يوجد رصيد كافٍ</div>}
              <Btn size="sm" variant={draft.useSplit ? 'dark' : 'primary'} icon={draft.useSplit ? Check : Scissors} onClick={() => update((d) => { d.useSplit = !d.useSplit; if (d.useSplit) d.total = splitTotal; })}>
                {draft.useSplit ? 'التقسيم مُفعَّل' : 'تقسيم المرتجع'}
              </Btn>
            </div>
          )}
          {(!draft.link?.candidates?.length || manualPick) ? (
            <Field label="اختيار القيد يدوياً" flag={!draft.link?.selectedId}>
              <Select value={draft.link?.selectedId || ''} flag={!draft.link?.selectedId} onChange={(e) => { if (e.target.value) relink(e.target.value); }}>
                <option value="">— اختر قيد مصروف —</option>
                {expenseOptions.map((e) => <option key={e.id} value={e.id}>{formatDateShort(e.date, fmt.numerals)} · {e.item} · {fmt.money(e.total)}</option>)}
              </Select>
            </Field>
          ) : (
            <button type="button" className={cx('text-sm font-bold underline min-h-11', t.cardMuted)} onClick={() => setManualPick(true)}>اختيار قيد آخر من كل القيود</button>
          )}
        </div>
      )}

      {!isRed && (
        <>
          <Field label="الفئة" flag={!!flags.category}>
            <Segmented options={CATEGORIES} value={draft.category} flagged={!!flags.category} onChange={(v) => update((d) => { d.category = v; delete d.flags.category; if (v === 'misc' && !d.phase) delete d.flags.phase; })} />
          </Field>
          <Field label="المرحلة" flag={!!flags.phase}>
            <PhaseButtons value={draft.phase} flagged={!!flags.phase} suggestions={draft.suggestions?.phase || []} onChange={(v) => update((d) => { d.phase = v; delete d.flags.phase; })} />
          </Field>
        </>
      )}
      {isRed && linked && (
        <div className="flex flex-wrap gap-2 items-center text-sm font-bold">موروث من القيد: <CategoryBadge category={linked.category} /> <PhaseBadge phase={linked.phase} withName /></div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="تاريخ الصرف">
          <TextInput type="date" value={draft.date} max="2100-12-31" onChange={(e) => update((d) => { d.date = e.target.value; })} />
        </Field>
        <Field label="الطرف" flag={!!flags.party}>
          {draft.partyIsNew && draft.partyName && !draft.createParty ? (
            <div className={cx('rounded-xl p-2 space-y-2', t.warnBox)}>
              <div className="text-sm font-extrabold">طرف جديد: {draft.partyName}</div>
              <div className="flex flex-wrap gap-1">
                {PARTY_KINDS.map((k) => <Chip key={k.id} onClick={() => update((d) => { d.createParty = true; d.newPartyKind = k.id; delete d.flags.party; })}>إنشاء {k.label}</Chip>)}
                <Chip onClick={() => update((d) => { d.partyName = null; d.partyIsNew = false; delete d.flags.party; })}>تجاهل</Chip>
              </div>
            </div>
          ) : draft.partyIsNew && draft.createParty ? (
            <div className="flex items-center gap-2 flex-wrap"><Badge accent>جديد</Badge><span className="font-bold">{draft.partyName}</span><span className={cx('text-sm', t.cardMuted)}>({PARTY_KIND_LABEL[draft.newPartyKind]})</span>
              <button type="button" className="underline text-sm min-h-11" onClick={() => update((d) => { d.createParty = false; d.flags.party = 'طرف جديد — يحتاج تأكيد'; })}>تغيير</button>
            </div>
          ) : (
            <PartyPicker value={draft.partyId} parties={data.parties} onChange={({ partyId, newParty }) => update((d) => {
              if (newParty) { d.partyId = null; d.partyName = newParty.name; d.partyIsNew = true; d.createParty = true; d.newPartyKind = newParty.kind; } else { d.partyId = partyId; d.partyName = null; d.partyIsNew = false; }
              delete d.flags.party;
            })} />
          )}
        </Field>
      </div>

      {!isRed && (
        <Field label="خصم فوري على الفاتورة (اختياري)" hint={draft.instantDiscount ? `الصافي بعد الخصم: ${fmt.money((draft.total || 0) - draft.instantDiscount)}` : 'يُسجَّل كقيد خصم مرتبط بهذا القيد'}>
          <MoneyInput k={draft.instantDiscount || null} onChange={(v) => update((d) => { d.instantDiscount = v || 0; })} placeholder="0" />
        </Field>
      )}

      {editing && !isRed && (
        <div className={cx('p-3 space-y-3', t.inset)}>
          <Field label="الصنف" flag={!!flags.item}>
            <TextInput value={draft.item || ''} list="bl-items" onChange={(e) => update((d) => { d.item = e.target.value; delete d.flags.item; })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="الكمية" flag={!!flags.quantity}><NumberInput value={draft.quantity} onChange={(q) => setQtyPrice(q, draft.unitPrice)} /></Field>
            <Field label="الوحدة">
              <Select value={draft.unit || ''} onChange={(e) => update((d) => { d.unit = e.target.value; })}>
                <option value="">—</option>
                {[...UNIT_IDS, 'عامل'].map((u) => <option key={u} value={u}>{u}</option>)}
              </Select>
            </Field>
            <Field label="سعر الوحدة"><MoneyInput k={draft.unitPrice} onChange={(p) => setQtyPrice(draft.quantity ?? 1, p)} /></Field>
            <Field label="الإجمالي" flag={!!flags.total}><MoneyInput k={draft.total} onChange={(v) => update((d) => { d.total = v; d.unitPrice = v !== null && d.quantity ? Math.round(v / d.quantity) : v; delete d.flags.total; delete d.flags.amount; d.amountAlt = null; })} /></Field>
          </div>
          <Field label="ملاحظات"><TextInput value={draft.notes || ''} onChange={(e) => update((d) => { d.notes = e.target.value; })} /></Field>
        </div>
      )}

      {blockers.length > 0 && <p className={cx('text-sm font-bold', t.dangerText)}>قبل الاعتماد: {blockers.join(' · ')}</p>}
      <div className="flex gap-2">
        <Btn variant="primary" size="lg" icon={Check} className="flex-1" disabled={blockers.length > 0} onClick={onApprove}>اعتماد</Btn>
        {!isRed && <Btn size="lg" icon={editing ? ChevronUp : Pencil} onClick={() => setEditing((v) => !v)}>{editing ? 'إخفاء' : 'تعديل'}</Btn>}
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
function EntryForm({ data, initial, onSubmit, onCancel, submitLabel = 'حفظ القيد' }) {
  const { t, fmt } = useTheme();
  const editingExisting = !!(initial && initial.id);
  const [f, setF] = useState(() => ({
    type: 'expense', date: todayISO(), item: '', quantity: 1, unit: '', unitPrice: null, total: null, totalManual: false,
    category: 'materials', phase: null, partyId: null, newParty: null, notes: '', linkedEntryId: null, instantDiscount: 0,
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
    if (!entry.item) errs.push('اكتب الصنف');
    if (!entry.date) errs.push('حدّد التاريخ');
    if (!(entry.total > 0)) errs.push('المبلغ يجب أن يكون أكبر من صفر');
    if (isRed && !entry.linkedEntryId) errs.push('اختر القيد المرتبط');
    if (isRed && entry.linkedEntryId) errs.push(...validateReduction(data.entries.filter((e) => e.id !== entry.id), entry));
    if (reductionsOnThis) {
      if (entry.total < reductionsOnThis.reducedValue) errs.push(`لا يمكن أن يقل الإجمالي عن مجموع المرتجعات والخصومات (${fmt.money(reductionsOnThis.reducedValue)})`);
      if ((entry.quantity || 0) + 1e-9 < reductionsOnThis.returnedQty) errs.push(`لا يمكن أن تقل الكمية عن المرتجع منها (${fmt.num(reductionsOnThis.returnedQty)})`);
    }
    setErrors(errs);
    if (errs.length) return;
    onSubmit(entry, f.newParty, f.type === 'expense' && !editingExisting ? Math.round(f.instantDiscount || 0) : 0);
  };

  const items = useMemo(() => [...new Set(data.entries.map((e) => e.item).filter(Boolean))], [data.entries]);

  return (
    <div className="space-y-4">
      <datalist id="bl-items-form">{items.map((i) => <option key={i} value={i} />)}</datalist>
      <Field label="نوع القيد">
        <Segmented options={ENTRY_TYPES} value={f.type} onChange={(v) => set({ type: v })} />
      </Field>
      {isRed && (
        <Field label="القيد المرتبط" flag={!f.linkedEntryId} hint={linked ? `الرصيد المتاح: ${fmt.num(entryBalance(data.entries.filter((e) => e.id !== f.id), linked).qty)} ${linked.unit} · ${fmt.money(entryBalance(data.entries.filter((e) => e.id !== f.id), linked).value)}` : 'المرتجع والخصم يرثان فئة ومرحلة القيد'}>
          <Select value={f.linkedEntryId || ''} flag={!f.linkedEntryId} onChange={(e) => { const l = data.entries.find((x) => x.id === e.target.value); set({ linkedEntryId: e.target.value || null, item: l ? l.item : f.item, unit: l ? l.unit : f.unit, partyId: f.partyId || (l ? l.partyId : null) }); }}>
            <option value="">— اختر قيد مصروف —</option>
            {expenseOptions.map((e) => <option key={e.id} value={e.id}>{formatDateShort(e.date, fmt.numerals)} · {e.item} · {fmt.num(e.quantity)} {e.unit} · {fmt.money(e.total)}</option>)}
          </Select>
        </Field>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="الصنف / البيان"><TextInput value={f.item} list="bl-items-form" onChange={(e) => set({ item: e.target.value })} placeholder="مثال: طوب أحمر" /></Field>
        <Field label="تاريخ الصرف"><TextInput type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
      </div>
      {f.type !== 'discount' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label={isRed ? 'الكمية المرتجعة' : 'الكمية'}><NumberInput value={f.quantity} onChange={(q) => set({ quantity: q, totalManual: isRed ? false : f.totalManual, ...(isRed && linked && q !== null ? { total: Math.round(q * linked.unitPrice) } : {}) })} /></Field>
          {!isRed && (
            <Field label="الوحدة">
              <Select value={f.unit} onChange={(e) => set({ unit: e.target.value })}>
                <option value="">—</option>
                {[...UNIT_IDS, 'عامل'].map((u) => <option key={u} value={u}>{u}</option>)}
              </Select>
            </Field>
          )}
          {!isRed && <Field label="سعر الوحدة (ج.م)"><MoneyInput k={f.unitPrice} onChange={(p) => set({ unitPrice: p, totalManual: false })} /></Field>}
          <Field label="الإجمالي (ج.م)" hint={!isRed && f.quantity && f.unitPrice !== null ? formatCalc(f.quantity, f.unitPrice, f.total, fmt.numerals) : ''}><MoneyInput k={f.total} onChange={(v) => set({ total: v, totalManual: true, unitPrice: !isRed && f.quantity ? Math.round((v || 0) / f.quantity) : f.unitPrice })} /></Field>
        </div>
      )}
      {f.type === 'discount' && <Field label="قيمة الخصم (ج.م)"><MoneyInput k={f.total} onChange={(v) => set({ total: v })} /></Field>}
      {!isRed && (
        <>
          <Field label="الفئة"><Segmented options={CATEGORIES} value={f.category} onChange={(v) => set({ category: v })} /></Field>
          <Field label="المرحلة"><PhaseButtons value={f.phase} onChange={(v) => set({ phase: v })} /></Field>
        </>
      )}
      <Field label="الطرف (مورد / مقاول / عامل)">
        {f.newParty ? (
          <div className="flex items-center gap-2 flex-wrap"><Badge accent>جديد</Badge><span className="font-bold">{f.newParty.name}</span><button type="button" className="underline text-sm min-h-11" onClick={() => set({ newParty: null })}>إلغاء</button></div>
        ) : (
          <PartyPicker value={f.partyId} parties={data.parties} onChange={({ partyId, newParty }) => set(newParty ? { newParty, partyId: null } : { partyId })} />
        )}
      </Field>
      {!isRed && !editingExisting && (
        <Field label="خصم فوري (اختياري)"><MoneyInput k={f.instantDiscount || null} onChange={(v) => set({ instantDiscount: v || 0 })} /></Field>
      )}
      <Field label="ملاحظات"><TextInput value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
      {errors.length > 0 && <ul className={cx('rounded-xl p-3 text-sm font-bold space-y-1', t.dangerBox)}>{errors.map((e) => <li key={e}>• {e}</li>)}</ul>}
      <div className="flex gap-2">
        <Btn variant="primary" size="lg" icon={Check} className="flex-1" onClick={submit}>{submitLabel}</Btn>
        {onCancel && <Btn size="lg" onClick={onCancel}>إلغاء</Btn>}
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
        {e.isDemo && <Badge>تجريبي</Badge>}
        {e.quantity && e.unit ? <span className={cx('text-xs font-semibold', t.cardMuted)} dir="rtl">{fmt.num(e.quantity)} {e.unit}{e.unitPrice !== null && e.quantity !== 1 ? ` × ${fmt.money(e.unitPrice, { currency: false })}` : ''}</span> : null}
      </div>
      {linked && <div className={cx('text-xs mt-1 font-semibold', t.cardMuted)}><Link2 size={12} className="inline ml-1" aria-hidden="true" />مرتبط بـ: {linked.item} ({fmt.date(linked.date)})</div>}
      {bal && bal.reducedValue > 0 && <div className={cx('text-xs mt-1 font-bold', t.warnText)}>عليه مرتجعات/خصومات: {fmt.money(bal.reducedValue)} · الصافي {fmt.money(e.total - bal.reducedValue)}</div>}
      {e.notes && <div className={cx('text-xs mt-1', t.cardMuted)}>ملاحظة: {e.notes}</div>}
      {!compact && (
        <div className="flex flex-wrap gap-2 mt-2">
          {onEdit && <Btn size="sm" icon={Pencil} onClick={() => onEdit(e)}>تعديل</Btn>}
          {onReduce && e.type === 'expense' && bal.value > 0 && <Btn size="sm" icon={RotateCcw} onClick={() => onReduce(e)}>مرتجع/خصم</Btn>}
          {onDelete && <Btn size="sm" icon={Trash2} onClick={() => onDelete(e)} aria-label="حذف">حذف</Btn>}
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
  { id: 'dashboard', label: 'الرئيسية', icon: Home, mobile: 'bar', component: DashboardPage },
  { id: 'entry', label: 'إدخال', icon: PlusCircle, mobile: 'bar', component: EntryPage },
  { id: 'ledger', label: 'السجل', icon: List, mobile: 'bar', component: LedgerPage },
  { id: 'phases', label: 'المراحل', icon: Layers, mobile: 'bar', component: PhasesPage },
  { id: 'materials', label: 'المواد', icon: Package, mobile: 'more', component: MaterialsPage },
  { id: 'labor', label: 'العمالة', icon: HardHat, mobile: 'more', component: LaborPage },
  { id: 'misc', label: 'النثريات', icon: Coffee, mobile: 'more', component: MiscPage },
  { id: 'export', label: 'التصدير والنسخ الاحتياطي', icon: Download, mobile: 'more', component: ExportPage },
  { id: 'settings', label: 'الإعدادات', icon: SettingsIcon, mobile: 'more', component: SettingsPage },
];
const MORE_ITEM = { id: 'more', label: 'المزيد', icon: MoreHorizontal, component: MorePage };

function PageHeader({ title, subtitle, icon: Icon, action }) {
  const { t } = useTheme();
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
  if (Math.abs(v) >= 1000000) s = `${roundTo(v / 1000000, 2)} م`;
  else if (Math.abs(v) >= 1000) s = `${roundTo(v / 1000, 1)} ألف`;
  else s = String(Math.round(v));
  return numerals === 'arabic' ? toArabicNumerals(s) : s;
};

// --- 8.1 لوحة التحكم ---
function DashboardPage() {
  const { data, go } = useApp();
  const { t, fmt } = useTheme();
  const totals = useMemo(() => selectTotals(data.entries, data.settings), [data]);
  const byCat = useMemo(() => selectByCategory(data.entries), [data.entries]);
  const byPhase = useMemo(() => selectByPhase(data.entries, data.settings), [data]);
  const series = useMemo(() => selectCumulativeSeries(data.entries), [data.entries]);
  const recent = useMemo(() => selectRecent(data.entries, 5), [data.entries]);
  const pieData = byCat.filter((c) => c.net > 0).map((c) => ({ ...c, value: c.net }));
  const barData = byPhase.filter((p) => p.id !== UNASSIGNED || p.net !== 0).map((p) => ({ id: p.id === UNASSIGNED ? 'غير مُخصَّص' : p.id, label: p.short, value: p.net }));

  return (
    <div className="space-y-4">
      <PageHeader title="لوحة التحكم" subtitle={`${PROJECT.name} · ${PROJECT.location} · ${PROJECT.building}`} icon={Building2}
        action={<Btn size="sm" icon={Pencil} onClick={() => go('settings')}>بيانات المشروع</Btn>} />
      <StatCard hero icon={Wallet} label="صافي تكلفة الاستكمال" k={totals.net} hint="إجمالي المصروفات ناقص المرتجعات والخصومات" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={FileText} label="إجمالي مصروفات الاستكمال" k={totals.gross} />
        <StatCard icon={RotateCcw} label="المرتجعات والخصومات" k={totals.reductions} />
        <StatCard icon={Building2} label="القيمة التأسيسية" k={totals.baseline} hint="الأرض + الهيكل الخرساني" />
        <StatCard icon={Layers} label="القيمة التراكمية للعمارة" k={totals.cumulative} hint="التأسيسية + صافي الاستكمال" />
      </div>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className={cx('text-sm font-bold', t.cardMuted)}>تكلفة الاستكمال لكل م²</div>
          <div className={cx('text-2xl tabular-nums', t.bigNum)}>{formatMoneyApprox(totals.costPerM2, fmt.numerals)}</div>
          <div className={cx('text-xs', t.cardMuted)}>الصافي ÷ مسطح الأدوار ({fmt.num(FLOORS_COUNT)} × {fmt.num(FLOOR_AREA_M2)} = {fmt.num(TOTAL_FLOOR_AREA_M2)} م²)</div>
        </div>
        <div className={cx('text-xs font-bold p-2 tabular-nums', t.inset)} dir="rtl">
          {fmt.money(totals.baseline)} + {fmt.money(totals.net)} = {fmt.money(totals.cumulative)}
          {' '}{totals.baseline + totals.net === totals.cumulative ? <CheckCircle2 size={14} className={cx('inline', t.okText)} aria-label="المعادلة متطابقة" /> : <XCircle size={14} className="inline text-red-700" />}
        </div>
      </Card>

      {data.entries.length === 0 ? (
        <EmptyState icon={Building2} title="لا توجد قيود بعد" text="ابدأ بتسجيل أول مصروف بالصوت أو بالكتابة، وستظهر الأرقام والرسوم هنا فوراً." onAction={() => go('entry')} />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <Card>
              <h3 className="font-extrabold mb-2">الصافي حسب الفئة</h3>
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
              <h3 className="font-extrabold mb-2">الصافي حسب المرحلة</h3>
              <div className="h-56" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="id" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#94a3b8' }} tickLine={false} />
                    <YAxis tickFormatter={(v) => compactEGP(v, fmt.numerals)} tick={{ fill: '#334155', fontSize: 11 }} width={56} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
                    <Bar dataKey="value" name="الصافي" fill="#1d6fc9" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className={cx('text-xs mt-1 font-semibold', t.cardMuted)}>P5 تشطيب الواجهة: جنبين فقط</p>
            </Card>
          </div>
          <Card>
            <h3 className="font-extrabold mb-2">الصرف التراكمي عبر الزمن</h3>
            <div className="h-56" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="date" tickFormatter={(d) => formatDateShort(d, fmt.numerals)} tick={{ fill: '#334155', fontSize: 11 }} axisLine={{ stroke: '#94a3b8' }} tickLine={false} minTickGap={16} />
                  <YAxis tickFormatter={(v) => compactEGP(v, fmt.numerals)} tick={{ fill: '#334155', fontSize: 11 }} width={56} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip labelFormatter={(d) => fmt.date(d)} />} />
                  <Line type="monotone" dataKey="net" name="الصافي التراكمي" stroke="#1d6fc9" strokeWidth={2} dot={{ r: 4, fill: '#1d6fc9', stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-extrabold">آخر 5 قيود</h3>
              <Btn size="sm" onClick={() => go('ledger')} icon={ChevronLeft}>السجل</Btn>
            </div>
            <div className="space-y-2">{recent.map((e) => <EntryCard key={e.id} e={e} data={data} compact />)}</div>
          </Card>
        </>
      )}
    </div>
  );
}

// --- 8.2 الإدخال ---
const ENTRY_EXAMPLES = ['30 ألف طوب أحمر سعر الألف 2100', 'نقلة رمل 1800 من الحاج سيد', 'يومية 3 عمال نظافة 400 للواحد', 'مرتجع 2000 طوبة'];

function EntryPage() {
  const { data, entryState, setEntryState, speech, commitDraft, addEntry, go } = useApp();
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
      <PageHeader title="إدخال قيد" subtitle="اكتب أو تكلّم بالعامية — كل سطر قيد مستقل" icon={PlusCircle} />
      <datalist id="bl-items">{items.map((i) => <option key={i} value={i} />)}</datalist>
      <div className="grid grid-cols-2 gap-2" role="tablist">
        <Chip active={tab === 'smart'} onClick={() => set({ tab: 'smart' })} className="min-h-12 text-base"><Mic size={18} aria-hidden="true" />إدخال ذكي</Chip>
        <Chip active={tab === 'manual'} onClick={() => set({ tab: 'manual' })} className="min-h-12 text-base"><Keyboard size={18} aria-hidden="true" />إدخال يدوي</Chip>
      </div>

      {tab === 'smart' ? (
        <>
          <Card className="space-y-3">
            <label htmlFor="smart-text" className="text-sm font-bold block">النص</label>
            <textarea
              id="smart-text" ref={textRef} rows={4} value={text}
              onChange={(e) => set({ text: e.target.value })}
              placeholder={'مثال:\n30 ألف طوب أحمر سعر الألف 2100\nاكرامية للعمال مية وخمسين'}
              className={cx(t.input, 'w-full p-3 text-lg leading-relaxed resize-y')}
            />
            {speech.listening && (
              <div className={cx('rounded-xl p-3 text-base font-bold flex items-center gap-2', t.warnBox)} aria-live="polite">
                <Mic size={18} className="animate-pulse" aria-hidden="true" />بنسمعك… {speech.interim && <span className="font-normal">«{speech.interim}»</span>}
              </div>
            )}
            {speech.error && <div className={cx('rounded-xl p-3 text-sm font-bold flex items-start gap-2', t.dangerBox)} role="alert"><MicOff size={18} className="shrink-0" aria-hidden="true" />{speech.error}</div>}
            {!speech.supported && (
              <div className={cx('rounded-xl p-3 text-sm font-semibold flex items-start gap-2', t.inset)}>
                <Info size={18} className="shrink-0" aria-hidden="true" />متصفحك لا يدعم التعرّف على الصوت داخل الصفحة. اضغط زر الميكروفون في لوحة مفاتيح الموبايل واتكلّم داخل خانة النص.
              </div>
            )}
            <div className="flex gap-2">
              <Btn variant="primary" size="lg" icon={Calculator} className="flex-1" onClick={analyze} disabled={!text.trim()}>تحليل</Btn>
              {speech.supported && (
                <Btn size="lg" variant={speech.listening ? 'danger' : 'dark'} icon={speech.listening ? MicOff : Mic} onClick={() => (speech.listening ? speech.stop() : speech.start())} aria-label={speech.listening ? 'إيقاف التسجيل' : 'تسجيل بالصوت'}>
                  {speech.listening ? 'إيقاف' : 'تكلّم'}
                </Btn>
              )}
              {text && <Btn size="lg" icon={X} onClick={() => set({ text: '', drafts: [] })} aria-label="مسح النص" />}
            </div>
            {!text && (
              <div className="flex flex-wrap gap-2">
                {ENTRY_EXAMPLES.map((ex) => <button key={ex} type="button" className={cx('min-h-11 px-3 rounded-xl text-sm font-semibold', t.btnSecondary)} onClick={() => set({ text: ex })}>{ex}</button>)}
              </div>
            )}
          </Card>
          {drafts.length > 1 && readyCount > 0 && (
            <Btn variant="primary" icon={Check} className="w-full" onClick={approveAll}>اعتماد الجاهز ({readyCount})</Btn>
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
          <EntryForm data={data} onSubmit={(entry, newParty, instant) => { addEntry(entry, newParty, instant); go('ledger'); }} />
        </Card>
      )}
    </div>
  );
}

// --- 8.3 السجل العام ---
const EMPTY_FILTERS = { search: '', category: '', phase: '', type: '', partyId: '', from: '', to: '' };
function LedgerPage() {
  const { data, openEdit, requestDelete, openReduce, go } = useApp();
  const { t, fmt } = useTheme();
  const [f, setF] = useState(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const list = useMemo(() => filterEntries(data.entries, f, data.parties), [data, f]);
  const net = sumKurush(list, signedTotal);
  const active = Object.entries(f).filter(([k, v]) => k !== 'search' && v).length;
  const partyName = (id) => data.parties.find((p) => p.id === id)?.name || '';

  return (
    <div className="space-y-4">
      <PageHeader title="السجل العام" subtitle={`${fmt.num(data.entries.length)} قيد`} icon={List} />
      <Card className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600" aria-hidden="true" />
            <TextInput value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} placeholder="ابحث: طوب، الحاج سيد، 2100…" className="pr-10" aria-label="بحث" />
          </div>
          <Btn icon={Filter} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>{active ? `فلاتر (${fmt.num(active)})` : 'فلاتر'}</Btn>
        </div>
        {(showFilters || active > 0) && (
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-2">
            <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} aria-label="الفئة">
              <option value="">كل الفئات</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
            <Select value={f.phase} onChange={(e) => setF({ ...f, phase: e.target.value })} aria-label="المرحلة">
              <option value="">كل المراحل</option>{PHASES.map((p) => <option key={p.id} value={p.id}>{p.id} {p.short}</option>)}<option value={UNASSIGNED}>{UNASSIGNED_LABEL}</option>
            </Select>
            <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} aria-label="النوع">
              <option value="">كل الأنواع</option>{ENTRY_TYPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
            </Select>
            <Select value={f.partyId} onChange={(e) => setF({ ...f, partyId: e.target.value })} aria-label="الطرف">
              <option value="">كل الأطراف</option>{data.parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
            <TextInput type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} aria-label="من تاريخ" />
            <TextInput type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} aria-label="إلى تاريخ" />
            {active > 0 && <Btn size="sm" icon={RotateCcw} className="col-span-2 lg:col-span-1" onClick={() => setF({ ...EMPTY_FILTERS, search: f.search })}>مسح الفلاتر</Btn>}
          </div>
        )}
        <div className={cx('flex justify-between text-sm font-bold', t.cardMuted)}>
          <span>{fmt.num(list.length)} نتيجة</span>
          <span>الصافي: <Money k={net} /></span>
        </div>
      </Card>

      {data.entries.length === 0 ? (
        <EmptyState icon={List} title="السجل فارغ" text="كل قيد تعتمده يظهر هنا مع إمكانية التعديل والحذف والمرتجع." onAction={() => go('entry')} />
      ) : list.length === 0 ? (
        <EmptyState icon={Search} title="لا توجد نتائج" text="جرّب كلمة بحث أخرى أو امسح الفلاتر." actionLabel="مسح البحث والفلاتر" onAction={() => setF(EMPTY_FILTERS)} />
      ) : (
        <>
          <div className="space-y-2 lg:hidden">
            {list.map((e) => <EntryCard key={e.id} e={e} data={data} onEdit={openEdit} onDelete={requestDelete} onReduce={openReduce} />)}
          </div>
          <Card className="hidden lg:block p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className={cx('text-right border-b-2', t.divider)}>
                <tr className="font-extrabold">
                  {['التاريخ', 'الصنف', 'الكمية', 'سعر الوحدة', 'الإجمالي', 'الفئة', 'المرحلة', 'الطرف', ''].map((h) => <th key={h} className="p-2 whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {list.map((e) => {
                  const bal = e.type === 'expense' ? entryBalance(data.entries, e) : null;
                  return (
                    <tr key={e.id} className={cx('border-b align-top', t.divider)}>
                      <td className="p-2">{fmt.date(e.date)}</td>
                      <td className="p-2"><div className="font-bold">{e.item}</div><div className="flex gap-1 mt-1"><TypeBadge type={e.type} />{e.isDemo && <Badge>تجريبي</Badge>}</div>{e.notes && <div className={cx('text-xs', t.cardMuted)}>{e.notes}</div>}</td>
                      <td className="p-2 whitespace-nowrap tabular-nums">{e.quantity ? `${fmt.num(e.quantity)} ${e.unit || ''}` : '—'}</td>
                      <td className="p-2 whitespace-nowrap tabular-nums">{e.unitPrice !== null && e.unitPrice !== undefined ? fmt.money(e.unitPrice) : '—'}</td>
                      <td className={cx('p-2 whitespace-nowrap tabular-nums font-extrabold', e.type !== 'expense' ? t.dangerText : '')}>{e.type !== 'expense' ? '−' : ''}{fmt.money(e.total)}{bal && bal.reducedValue > 0 && <div className={cx('text-xs', t.warnText)}>صافي {fmt.money(e.total - bal.reducedValue)}</div>}</td>
                      <td className="p-2"><CategoryBadge category={e.category} /></td>
                      <td className="p-2"><PhaseBadge phase={e.phase} /></td>
                      <td className="p-2">{partyName(e.partyId) || '—'}</td>
                      <td className="p-2">
                        <div className="flex gap-1 justify-end">
                          <button type="button" className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center', t.btnSecondary)} onClick={() => openEdit(e)} aria-label="تعديل" title="تعديل"><Pencil size={16} /></button>
                          {e.type === 'expense' && bal.value > 0 && <button type="button" className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center', t.btnSecondary)} onClick={() => openReduce(e)} aria-label="مرتجع أو خصم" title="مرتجع/خصم"><RotateCcw size={16} /></button>}
                          <button type="button" className={cx('min-h-11 min-w-11 rounded-xl flex items-center justify-center', t.btnSecondary)} onClick={() => requestDelete(e)} aria-label="حذف" title="حذف"><Trash2 size={16} /></button>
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
      <PageHeader title="المراحل والميزانية" subtitle="الميزانية تقديرية وقابلة للتعديل" icon={Layers} />
      <Card className="grid grid-cols-2 gap-3">
        <div><div className={cx('text-sm font-bold', t.cardMuted)}>إجمالي الميزانية</div><div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={totalBudget} /></div></div>
        <div><div className={cx('text-sm font-bold', t.cardMuted)}>إجمالي الصافي</div><div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={totalNet} /></div></div>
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
                    <AlertTriangle size={16} aria-hidden="true" />{r.restriction} (واجهتين) — لا تشمل باقي الجوانب
                  </div>
                )}
              </div>
              <div className="text-left shrink-0">
                <div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={r.net} /></div>
                <div className={cx('text-xs', t.cardMuted)}>{fmt.num(r.count)} قيد</div>
              </div>
            </div>
            {r.id !== UNASSIGNED && (
              <>
                <ProgressBar pct={r.pct} status={r.status} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
                  <span>
                    {r.pct === null ? 'لا توجد ميزانية' : `${fmt.num(Math.round(r.pct))}% من الميزانية`}
                    {r.status === 'warn' && <span className={cx('mr-2', t.warnText)}>· اقتربت من الحد</span>}
                  </span>
                  {r.over > 0 && <span className={cx('inline-flex items-center gap-1', t.dangerText)}><AlertTriangle size={16} aria-hidden="true" />تجاوز بـ <Money k={r.over} /></span>}
                </div>
                {editing === r.id ? (
                  <div className="flex gap-2 items-end">
                    <Field label="الميزانية (ج.م)" className="flex-1"><MoneyInput k={budgetK} onChange={setBudgetK} /></Field>
                    <Btn variant="primary" icon={Check} onClick={() => { updateSettings({ phaseBudgets: { ...data.settings.phaseBudgets, [r.id]: Math.max(0, budgetK || 0) } }); setEditing(null); }}>حفظ</Btn>
                    <Btn onClick={() => setEditing(null)}>إلغاء</Btn>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className={cx('text-sm', t.cardMuted)}>الميزانية: <Money k={r.budget} /></span>
                    <Btn size="sm" icon={Pencil} onClick={() => { setEditing(r.id); setBudgetK(r.budget); }}>تعديل الميزانية</Btn>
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
      {data.entries.length === 0 && <EmptyState icon={Layers} title="لا توجد مصروفات على المراحل" text="سجّل أول قيد وحدّد مرحلته لتتابع الميزانية." onAction={() => go('entry')} />}
    </div>
  );
}

// --- 8.5 المواد ---
function MaterialsPage() {
  const { data, go } = useApp();
  const { t, fmt } = useTheme();
  const groups = useMemo(() => selectMaterials(data.entries), [data.entries]);
  const tot = groups.reduce((s, g) => ({ gross: s.gross + g.gross, red: s.red + g.reductions, net: s.net + g.net }), { gross: 0, red: 0, net: 0 });
  if (!groups.length) return (<div className="space-y-4"><PageHeader title="المواد" icon={Package} /><EmptyState icon={Package} title="لا توجد مواد مسجّلة" text="سجّل مشتريات الطوب والأسمنت والرمل وستُجمَّع هنا حسب الصنف." onAction={() => go('entry')} /></div>);
  return (
    <div className="space-y-4">
      <PageHeader title="المواد" subtitle="مجمّعة حسب الصنف مع متوسط السعر المرجّح" icon={Package} />
      <Card className="grid grid-cols-3 gap-2 text-center">
        <div><div className={cx('text-xs font-bold', t.cardMuted)}>الإجمالي</div><div className="font-extrabold tabular-nums"><Money k={tot.gross} /></div></div>
        <div><div className={cx('text-xs font-bold', t.cardMuted)}>مرتجع/خصم</div><div className={cx('font-extrabold tabular-nums', t.dangerText)}><Money k={tot.red} /></div></div>
        <div><div className={cx('text-xs font-bold', t.cardMuted)}>الصافي</div><div className="font-extrabold tabular-nums"><Money k={tot.net} /></div></div>
      </Card>
      <div className="space-y-2 lg:hidden">
        {groups.map((g) => (
          <Card key={g.key} className="space-y-2">
            <div className="flex justify-between gap-2"><div className="font-extrabold break-words min-w-0">{g.item}</div><div className="font-extrabold tabular-nums shrink-0"><Money k={g.net} /></div></div>
            <div className="flex flex-wrap gap-1">{g.phases.map((p) => <PhaseBadge key={p} phase={p} />)}</div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className={t.cardMuted}>الكمية</dt><dd className="font-bold tabular-nums">{fmt.num(g.netQty)} {g.unit}{g.returnedQty > 0 && <span className={cx('text-xs', t.cardMuted)}> (اشترينا {fmt.num(g.qty)})</span>}</dd>
              <dt className={t.cardMuted}>متوسط سعر الوحدة</dt><dd className="font-bold tabular-nums">{g.avgPrice !== null ? formatMoneyApprox(g.avgPrice, fmt.numerals) : '—'}</dd>
              <dt className={t.cardMuted}>الإجمالي</dt><dd className="font-bold tabular-nums"><Money k={g.gross} /></dd>
              <dt className={t.cardMuted}>الخصم والمرتجع</dt><dd className={cx('font-bold tabular-nums', g.reductions ? t.dangerText : '')}><Money k={g.reductions} /></dd>
            </dl>
          </Card>
        ))}
      </div>
      <Card className="hidden lg:block p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className={cx('border-b-2 text-right', t.divider)}>
            <tr className="font-extrabold">{['الصنف', 'المراحل', 'الكمية', 'الوحدة', 'متوسط سعر الوحدة (مرجّح)', 'الإجمالي', 'الخصم والمرتجع', 'الصافي'].map((h) => <th key={h} className="p-3 whitespace-nowrap">{h}</th>)}</tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.key} className={cx('border-b', t.divider)}>
                <td className="p-3 font-bold">{g.item}</td>
                <td className="p-3"><div className="flex flex-wrap gap-1">{g.phases.map((p) => <PhaseBadge key={p} phase={p} />)}</div></td>
                <td className="p-3 tabular-nums">{fmt.num(g.netQty)}{g.returnedQty > 0 && <div className={cx('text-xs', t.cardMuted)}>اشترينا {fmt.num(g.qty)} · رجّعنا {fmt.num(g.returnedQty)}</div>}</td>
                <td className="p-3">{g.unit || '—'}</td>
                <td className="p-3 tabular-nums">{g.avgPrice !== null ? formatMoneyApprox(g.avgPrice, fmt.numerals) : '—'}</td>
                <td className="p-3 tabular-nums"><Money k={g.gross} /></td>
                <td className={cx('p-3 tabular-nums', g.reductions ? t.dangerText : '')}><Money k={g.reductions} /></td>
                <td className="p-3 tabular-nums font-extrabold"><Money k={g.net} /></td>
              </tr>
            ))}
            <tr className="font-black"><td className="p-3" colSpan={5}>المجموع</td><td className="p-3 tabular-nums"><Money k={tot.gross} /></td><td className="p-3 tabular-nums"><Money k={tot.red} /></td><td className="p-3 tabular-nums"><Money k={tot.net} /></td></tr>
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// --- 8.6 العمالة ---
function LaborPage() {
  const { data, go } = useApp();
  const { t, fmt } = useTheme();
  const lab = useMemo(() => selectLabor(data.entries, data.parties), [data]);
  const [open, setOpen] = useState(null);
  if (!lab.byPhase.length) return (<div className="space-y-4"><PageHeader title="العمالة" icon={HardHat} /><EmptyState icon={HardHat} title="لا توجد مصنعيات أو يوميات" text="سجّل دفعات المقاولين ويوميات العمال وستُجمَّع هنا." onAction={() => go('entry')} /></div>);
  return (
    <div className="space-y-4">
      <PageHeader title="العمالة" subtitle={`الإجمالي: ${fmt.money(lab.total)}`} icon={HardHat} />
      <SectionTitle icon={Layers}>حسب المرحلة</SectionTitle>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {lab.byPhase.map((r) => (
          <Card key={r.id}>
            <div className="flex justify-between gap-2 items-start">
              <div className="min-w-0"><div className="flex items-center gap-2 flex-wrap">{r.id !== UNASSIGNED && <Badge>{r.id}</Badge>}<span className="font-extrabold">{r.name}</span></div><div className={cx('text-xs mt-1', t.cardMuted)}>{fmt.num(r.count)} قيد</div></div>
              <div className="font-extrabold tabular-nums shrink-0"><Money k={r.net} /></div>
            </div>
          </Card>
        ))}
      </div>
      <SectionTitle icon={Users}>حسب المقاول / العامل</SectionTitle>
      <div className="space-y-2">
        {lab.byParty.map((r) => (
          <Card key={r.id}>
            <button type="button" className="w-full flex justify-between gap-2 items-center min-h-11 text-right" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
              <div className="min-w-0"><div className="font-extrabold">{r.name}</div><div className={cx('text-xs', t.cardMuted)}>{r.kind ? PARTY_KIND_LABEL[r.kind] : ''} · {fmt.num(r.count)} قيد · {r.phases.join('، ') || UNASSIGNED_LABEL}</div></div>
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
  const { data, go } = useApp();
  const { t, fmt, sizes } = useTheme();
  const m = useMemo(() => selectMisc(data.entries), [data.entries]);
  return (
    <div className="space-y-4">
      <PageHeader title="النثريات" subtitle="قائمة يومية مجمّعة بالتاريخ" icon={Coffee} />
      <div className="grid grid-cols-2 gap-3">
        <Card><div className={cx('text-sm font-bold', t.cardMuted)}>هذا الأسبوع</div><div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={m.weekTotal} /></div><div className={cx('text-xs', t.cardMuted)}>من السبت {formatDateShort(m.weekStart, fmt.numerals)}</div></Card>
        <Card><div className={cx('text-sm font-bold', t.cardMuted)}>هذا الشهر</div><div className={cx(sizes.sm, t.bigNum, 'tabular-nums')}><Money k={m.monthTotal} /></div><div className={cx('text-xs', t.cardMuted)}>الإجمالي الكلي: {fmt.money(m.total)}</div></Card>
      </div>
      {m.days.length === 0 ? (
        <EmptyState icon={Coffee} title="لا توجد نثريات" text="الشاي والإكراميات والمواصلات والعدّة تظهر هنا يوماً بيوم." onAction={() => go('entry')} />
      ) : m.days.map((d) => (
        <Card key={d.date}>
          <div className={cx('flex justify-between items-center pb-2 mb-2 border-b', t.divider)}>
            <span className="font-extrabold">{fmt.date(d.date, { weekday: true })}</span>
            <span className="font-extrabold tabular-nums"><Money k={d.net} /></span>
          </div>
          <ul className="space-y-1">
            {d.entries.map((e) => (
              <li key={e.id} className="flex justify-between gap-2 text-sm">
                <span className="min-w-0 break-words">{e.item}{e.notes ? <span className={t.cardMuted}> — {e.notes}</span> : null} {e.type !== 'expense' && <TypeBadge type={e.type} />}</span>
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
  const head = ['التاريخ', 'النوع', 'الصنف', 'الكمية', 'الوحدة', 'سعر الوحدة (ج.م)', 'الإجمالي (ج.م)', 'الأثر على الصافي (ج.م)', 'الفئة', 'المرحلة', 'الطرف', 'مرتبط بـ', 'ملاحظات', 'النص الأصلي', 'تجريبي'];
  const rows = [...data.entries].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt).map((e) => {
    const l = e.linkedEntryId ? byId.get(e.linkedEntryId) : null;
    return [
      e.date, TYPE_LABEL[e.type], e.item, e.quantity ?? '', e.unit || '',
      e.unitPrice !== null && e.unitPrice !== undefined ? fromKurush(e.unitPrice).toFixed(2) : '',
      fromKurush(e.total).toFixed(2), fromKurush(signedTotal(e)).toFixed(2),
      CATEGORY_LABEL[e.category], e.phase ? `${e.phase} ${getPhase(e.phase).short}` : UNASSIGNED_LABEL,
      partyName(e.partyId), l ? `${l.date} ${l.item}` : '', e.notes || '', e.rawText || '', e.isDemo ? 'نعم' : '',
    ];
  });
  const t = selectTotals(data.entries, data.settings);
  const summary = [[], ['الملخص'], ['القيمة التأسيسية', fromKurush(t.baseline).toFixed(2)], ['إجمالي المصروفات', fromKurush(t.gross).toFixed(2)], ['المرتجعات والخصومات', fromKurush(t.reductions).toFixed(2)], ['صافي الاستكمال', fromKurush(t.net).toFixed(2)], ['القيمة التراكمية', fromKurush(t.cumulative).toFixed(2)]];
  return `﻿${[head, ...rows, ...summary].map((r) => r.map(csvCell).join(',')).join('\r\n')}`;
}

function ExportPage() {
  const { data, restoreData, notify } = useApp();
  const { t, fmt } = useTheme();
  const fileRef = useRef(null);
  const [pending, setPending] = useState(null);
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
        setError(null); setPending(migrate(parsed));
      } catch (e) {
        setError(['الملف ليس JSON صالحاً']);
      }
    };
    reader.onerror = () => setError(['تعذّرت قراءة الملف']);
    reader.readAsText(file, 'utf-8');
  };
  return (
    <div className="space-y-4">
      <PageHeader title="التصدير والنسخ الاحتياطي" icon={Download} />
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><FileText size={18} aria-hidden="true" />ملف Excel (CSV)</h3>
        <p className={cx('text-sm', t.cardMuted)}>كل القيود بترميز UTF-8 مع BOM حتى يظهر العربي سليماً عند فتحه في Excel مباشرة.</p>
        <Btn variant="primary" icon={Download} onClick={() => { downloadFile(`حسابات-العمارة-${stamp}.csv`, buildCSV(data), 'text/csv;charset=utf-8'); notify('تم تصدير ملف CSV'); }} disabled={!data.entries.length}>تصدير CSV</Btn>
      </Card>
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><Database size={18} aria-hidden="true" />نسخة احتياطية كاملة (JSON)</h3>
        <p className={cx('text-sm', t.cardMuted)}>تشمل القيود والأطراف والإعدادات. احفظها على Google Drive أو واتساب بشكل دوري.</p>
        <div className="flex flex-wrap gap-2">
          <Btn variant="dark" icon={Download} onClick={() => { downloadFile(`نسخة-احتياطية-العمارة-${stamp}.json`, JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2), 'application/json'); notify('تم حفظ النسخة الاحتياطية'); }}>حفظ نسخة احتياطية</Btn>
          <Btn icon={Upload} onClick={() => fileRef.current && fileRef.current.click()}>استعادة من ملف</Btn>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
        </div>
        {error && <ul className={cx('rounded-xl p-3 text-sm font-bold', t.dangerBox)} role="alert"><li>لم تتم الاستعادة — الملف غير صالح:</li>{error.map((e) => <li key={e}>• {e}</li>)}</ul>}
      </Card>
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><Printer size={18} aria-hidden="true" />تقرير PDF</h3>
        <p className={cx('text-sm', t.cardMuted)}>اطبع التقرير أو اختر "حفظ كـ PDF" من نافذة الطباعة: ترويسة المشروع، الملخص المالي، وجدول لكل مرحلة.</p>
        <Btn icon={Printer} onClick={() => window.print()}>طباعة التقرير</Btn>
      </Card>
      <ConfirmDialog
        open={!!pending} title="استعادة النسخة الاحتياطية" danger confirmLabel="استبدال البيانات"
        message={pending ? `سيتم استبدال كل البيانات الحالية (${fmt.num(data.entries.length)} قيد) بالنسخة المختارة (${fmt.num(pending.entries.length)} قيد، ${fmt.num(pending.parties.length)} طرف). يُنصح بحفظ نسخة من البيانات الحالية أولاً.` : ''}
        onCancel={() => setPending(null)} onConfirm={() => { restoreData(pending); setPending(null); }}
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
      <Btn variant="dark" icon={FlaskConical} onClick={() => setResults(runParserTests())}>اختبار المحلل</Btn>
      {results && (
        <div className="space-y-2">
          <div className={cx('font-black text-lg', passed === results.length ? t.okText : t.dangerText)}>{passed} / {results.length} نجحت</div>
          {results.map((r) => (
            <div key={r.name} className={cx('rounded-xl p-3 border-2', r.pass ? 'border-emerald-700' : 'border-red-700')}>
              <div className="font-bold flex items-start gap-2">
                <span className={cx('text-lg leading-none', r.pass ? t.okText : t.dangerText)} aria-label={r.pass ? 'نجحت' : 'فشلت'}>{r.pass ? '✓' : '✗'}</span>
                <span className="min-w-0 break-words">{r.input}{r.fixture && <span className={cx('text-xs font-semibold', t.cardMuted)}> (مع قيود: {r.fixture === 'bricks' ? 'فاتورتَي طوب' : 'طوب + أسمنت'})</span>}</span>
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

function SettingsPage() {
  const { data, updateSettings, clearDemo, clearAll, mode, updateParty, deleteParty } = useApp();
  const { t, fmt } = useTheme();
  const [baselineK, setBaselineK] = useState(data.settings.baseline);
  const [confirmBaseline, setConfirmBaseline] = useState(false);
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [clearStep, setClearStep] = useState(0);
  const [clearText, setClearText] = useState('');
  const integrity = useMemo(() => selectIntegrity(data), [data]);
  const demoCount = data.entries.filter((e) => e.isDemo).length + data.parties.filter((p) => p.isDemo).length;

  return (
    <div className="space-y-4">
      <PageHeader title="الإعدادات" icon={SettingsIcon} />
      <AccountCard />
      <ProjectCard />
      <Card className="space-y-3">
        <h3 className="font-extrabold">القيمة التأسيسية</h3>
        <p className={cx('text-sm', t.cardMuted)}>قيمة الأرض والهيكل الخرساني فقط — منفصلة محاسبياً عن مصروفات الاستكمال.</p>
        <div className="flex gap-2 items-end">
          <Field label="القيمة (ج.م)" className="flex-1"><MoneyInput k={baselineK} onChange={setBaselineK} /></Field>
          <Btn variant="primary" disabled={!baselineK || baselineK === data.settings.baseline} onClick={() => setConfirmBaseline(true)}>حفظ</Btn>
        </div>
      </Card>
      <Card className="space-y-4">
        <h3 className="font-extrabold">العرض</h3>
        <Field label="نوع الأرقام">
          <Segmented options={[{ id: 'latin', label: '1,234' }, { id: 'arabic', label: '١٬٢٣٤' }]} value={data.settings.numerals} onChange={(v) => updateSettings({ numerals: v })} />
        </Field>
        <Field label="وضع الإضاءة العالية (للشمس)">
          <Segmented options={[{ id: false, label: 'عادي' }, { id: true, label: 'إضاءة عالية' }]} value={data.settings.highContrast} onChange={(v) => updateSettings({ highContrast: v })} />
        </Field>
      </Card>
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><FlaskConical size={18} aria-hidden="true" />اختبار المحلل</h3>
        <ParserTestPanel />
        <div className={cx('text-sm font-bold p-3 space-y-1', t.inset)}>
          <div>فحص سلامة الحسابات:</div>
          {[['التأسيسية + الصافي = التراكمية', integrity.equation], ['مجموع المراحل = الصافي', integrity.phasesMatch], ['مجموع الفئات = الصافي', integrity.categoriesMatch], ['كل المبالغ أعداد صحيحة بالقروش', integrity.allInteger]].map(([l, ok]) => (
            <div key={l} className={ok ? t.okText : t.dangerText}>{ok ? '✓' : '✗'} {l}</div>
          ))}
        </div>
      </Card>
      <Card className="space-y-3">
        <h3 className="font-extrabold flex items-center gap-2"><Users size={18} aria-hidden="true" />الأطراف</h3>
        {data.parties.length === 0 ? <p className={cx('text-sm', t.cardMuted)}>لا توجد أطراف بعد — تُضاف من بطاقة التأكيد أو الإدخال اليدوي.</p> : (
          <ul className="space-y-2">
            {data.parties.map((p) => {
              const used = data.entries.some((e) => e.partyId === p.id);
              return (
                <li key={p.id} className={cx('p-2 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center', t.inset)}>
                  <TextInput value={p.name} onChange={(e) => updateParty(p.id, { name: e.target.value })} aria-label="اسم الطرف" />
                  <Select value={p.kind} onChange={(e) => updateParty(p.id, { kind: e.target.value })} aria-label="نوع الطرف">{PARTY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</Select>
                  <TextInput value={p.phone || ''} inputMode="tel" dir="ltr" placeholder="الموبايل" onChange={(e) => updateParty(p.id, { phone: e.target.value })} aria-label="رقم الموبايل" />
                  <Btn size="sm" icon={Trash2} disabled={used} title={used ? 'مرتبط بقيود' : ''} onClick={() => deleteParty(p.id)}>{used ? 'مرتبط بقيود' : 'حذف'}</Btn>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card className="space-y-3">
        <h3 className="font-extrabold">البيانات</h3>
        <p className={cx('text-sm', t.cardMuted)}>التخزين: {mode === 'storage' ? 'على هذا الجهاز (localStorage)' : 'في الذاكرة فقط — صدّر نسخة احتياطية'}</p>
        <div className="flex flex-wrap gap-2">
          <Btn icon={Trash2} disabled={!demoCount} onClick={() => setConfirmDemo(true)}>مسح البيانات التجريبية{demoCount ? ` (${fmt.num(demoCount)})` : ''}</Btn>
          <Btn variant="danger" icon={Trash2} onClick={() => { setClearStep(1); setClearText(''); }}>مسح الكل</Btn>
        </div>
      </Card>
      <p className={cx('text-xs text-center', t.pageMuted)}>{PROJECT.name} · {PROJECT.location} · أرض {fmt.num(PROJECT.plotArea)} م² · الدور {fmt.num(FLOOR_AREA_M2)} م² × {fmt.num(FLOORS_COUNT)}{PROJECT.details ? ` · ${PROJECT.details}` : ''}</p>

      <ConfirmDialog open={confirmBaseline} title="تعديل القيمة التأسيسية" confirmLabel="تأكيد التعديل"
        message={`سيتم تغيير القيمة التأسيسية من ${fmt.money(data.settings.baseline)} إلى ${fmt.money(baselineK)}. هذا يغيّر القيمة التراكمية للعمارة ولا يمسّ مصروفات الاستكمال.`}
        onCancel={() => setConfirmBaseline(false)} onConfirm={() => { updateSettings({ baseline: Math.round(baselineK) }); setConfirmBaseline(false); }} />
      <ConfirmDialog open={confirmDemo} title="مسح البيانات التجريبية" danger confirmLabel="مسح التجريبي"
        message="سيتم حذف القيود والأطراف التجريبية فقط. قيودك أنت لن تتأثر."
        onCancel={() => setConfirmDemo(false)} onConfirm={() => { clearDemo(); setConfirmDemo(false); }} />
      <ConfirmDialog open={clearStep === 1} title="مسح كل البيانات؟" danger confirmLabel="متابعة"
        message="سيتم حذف كل القيود والأطراف وإعادة الإعدادات للوضع الافتراضي. لا يمكن التراجع بعد ذلك إلا من نسخة احتياطية."
        onCancel={() => setClearStep(0)} onConfirm={() => setClearStep(2)} />
      <ConfirmDialog open={clearStep === 2} title="تأكيد نهائي" danger confirmLabel="مسح الكل نهائياً" confirmDisabled={clearText.trim() !== 'مسح الكل'}
        onCancel={() => setClearStep(0)} onConfirm={() => { clearAll(); setClearStep(0); }}>
        <Field label='اكتب "مسح الكل" للتأكيد'><TextInput value={clearText} onChange={(e) => setClearText(e.target.value)} /></Field>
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
    if (!String(p.name || '').trim()) errs.push('اكتب اسم المشروع');
    if (!(Number(p.floorArea) > 0)) errs.push('مساحة الدور يجب أن تكون أكبر من صفر');
    if (!(Number(p.floors) > 0)) errs.push('عدد الأدوار يجب أن يكون أكبر من صفر');
    if (!p.phases.length) errs.push('أضف مرحلة واحدة على الأقل');
    if (p.phases.some((ph) => !String(ph.name || '').trim())) errs.push('اكتب اسم كل مرحلة');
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
    setMsg({ err: false, text: 'تم حفظ بيانات المشروع' });
  };
  const numField = (label, key, suffix) => (
    <Field label={label}><NumberInput value={p[key] === '' ? null : p[key]} onChange={(v) => set({ [key]: v ?? '' })} placeholder={suffix} /></Field>
  );
  return (
    <Card className="space-y-3">
      <button type="button" className="w-full flex items-center justify-between gap-2 min-h-11 text-right" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="min-w-0">
          <span className="font-extrabold flex items-center gap-2"><Building2 size={18} aria-hidden="true" />بيانات المشروع</span>
          <span className={cx('block text-sm', t.cardMuted)}>{saved.name} · {saved.location} · {fmt.num(saved.floors)} × {fmt.num(saved.floorArea)} م² · {fmt.num(saved.phases.length)} مراحل</span>
        </span>
        {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
      </button>
      {open && (
        <div className="space-y-4">
          <p className={cx('text-sm', t.cardMuted)}>كل حساب له بيانات مشروعه. المساحة وعدد الأدوار يدخلان في حساب تكلفة المتر، والمراحل وكلماتها يستخدمها المحلّل الذكي لتحديد مرحلة كل قيد.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="اسم المشروع"><TextInput value={p.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="العنوان"><TextInput value={p.location} onChange={(e) => set({ location: e.target.value })} /></Field>
            <Field label="وصف المبنى"><TextInput value={p.building} onChange={(e) => set({ building: e.target.value })} placeholder="مثال: أرضي + 3 أدوار" /></Field>
            <Field label="تفاصيل أخرى (اختياري)"><TextInput value={p.details || ''} onChange={(e) => set({ details: e.target.value })} /></Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {numField('مساحة الدور (م²)', 'floorArea', '136')}
            {numField('عدد الأدوار', 'floors', '5')}
            {numField('مساحة الأرض (م²)', 'plotArea', '310')}
          </div>
          <div className={cx('text-sm font-bold p-2', t.inset)}>إجمالي المسطح: {fmt.num((Number(p.floorArea) || 0) * (Number(p.floors) || 0))} م²</div>
          <div className="space-y-3">
            <div className="font-extrabold">المراحل</div>
            {p.phases.map((ph, i) => (
              <div key={ph.id} className={cx('p-3 space-y-2', t.inset)}>
                <div className="flex items-center justify-between gap-2">
                  <Badge>{ph.id}</Badge>
                  <Btn size="sm" icon={Trash2} disabled={used.has(ph.id) || p.phases.length <= 1} title={used.has(ph.id) ? 'عليها قيود' : ''} onClick={() => removePhase(i)}>{used.has(ph.id) ? 'عليها قيود' : 'حذف'}</Btn>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Field label="اسم المرحلة"><TextInput value={ph.name} onChange={(e) => setPhase(i, { name: e.target.value })} /></Field>
                  <Field label="اسم مختصر"><TextInput value={ph.short || ''} onChange={(e) => setPhase(i, { short: e.target.value })} /></Field>
                  <Field label="ملاحظة ظاهرة (اختياري)"><TextInput value={ph.restriction || ''} onChange={(e) => setPhase(i, { restriction: e.target.value })} placeholder="مثال: جنبين فقط" /></Field>
                </div>
                <Field label="كلمات تدل على المرحلة (مفصولة بفاصلة)" hint={typeof ph.keywords === 'string' ? '' : 'القاموس الافتراضي مُفعَّل — عدّله لتخصيصه'}>
                  <textarea rows={2} className={cx(t.input, 'w-full p-2 text-sm')} value={typeof ph.keywords === 'string' ? ph.keywords : builtinKeywordsText(ph.id)}
                    onChange={(e) => setPhase(i, { keywords: e.target.value })} placeholder="مثال: سباكة، مواسير، خلاطات" />
                </Field>
              </div>
            ))}
            <Btn icon={Plus} onClick={addPhase}>إضافة مرحلة</Btn>
          </div>
          {msg && <p className={cx('text-sm font-bold', msg.err ? t.dangerText : t.okText)} role="status">{msg.text}</p>}
          <div className="flex gap-2">
            <Btn variant="primary" icon={Check} className="flex-1" onClick={save}>حفظ بيانات المشروع</Btn>
            <Btn onClick={() => { setP(JSON.parse(JSON.stringify(saved))); setMsg(null); }}>إلغاء التعديل</Btn>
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
      <PageHeader title="المزيد" icon={MoreHorizontal} />
      <div className="grid grid-cols-1 gap-2">
        {NAV_ITEMS.filter((n) => n.mobile === 'more').map((n) => (
          <button key={n.id} type="button" onClick={() => go(n.id)} className={cx(t.card, 'p-4 min-h-14 flex items-center justify-between gap-3 text-right')}>
            <span className="flex items-center gap-3 font-extrabold text-lg"><n.icon size={22} aria-hidden="true" />{n.label}</span>
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

// --- 8.11 تقرير الطباعة (يظهر فقط عند الطباعة) ---
function PrintReport({ data }) {
  const n = data.settings.numerals;
  const totals = selectTotals(data.entries, data.settings);
  const phases = selectByPhase(data.entries, data.settings);
  const partyName = (id) => data.parties.find((p) => p.id === id)?.name || '';
  const m = (k) => formatMoney(k, n);
  return (
    <div className="hidden print:block bg-white text-black p-6 text-sm" dir="rtl" style={{ fontFamily: "'Cairo','Tajawal',sans-serif" }}>
      <div className="border-b-2 border-black pb-3 mb-4">
        <h1 className="text-2xl font-black">تقرير حسابات {PROJECT.name}</h1>
        <div>{PROJECT.location} · {PROJECT.building} · الدور {formatNumber(FLOOR_AREA_M2, n)} م² · أرض {formatNumber(PROJECT.plotArea, n)} م²</div>
        <div>تاريخ الطباعة: {formatDate(todayISO(), n, { weekday: true })}</div>
      </div>
      <h2 className="text-lg font-black mb-2">الملخص المالي</h2>
      <table className="w-full mb-4 border-collapse">
        <tbody>
          {[['القيمة التأسيسية (الأرض + الهيكل)', totals.baseline], ['إجمالي مصروفات الاستكمال', totals.gross], ['المرتجعات والخصومات', totals.reductions], ['صافي تكلفة الاستكمال', totals.net], ['القيمة التراكمية للعمارة', totals.cumulative]].map(([l, v]) => (
            <tr key={l}><td className="border border-black p-1 font-bold">{l}</td><td className="border border-black p-1">{m(v)}</td></tr>
          ))}
          <tr><td className="border border-black p-1 font-bold">تكلفة الاستكمال لكل م² ({formatNumber(TOTAL_FLOOR_AREA_M2, n)} م²)</td><td className="border border-black p-1">{formatMoneyApprox(totals.costPerM2, n)}</td></tr>
        </tbody>
      </table>
      {phases.filter((p) => p.count > 0).map((p) => {
        const list = data.entries.filter((e) => (p.id === UNASSIGNED ? !e.phase : e.phase === p.id)).sort((a, b) => a.date.localeCompare(b.date));
        return (
          <div key={p.id} className="mb-4" style={{ breakInside: 'avoid-page' }}>
            <h3 className="font-black">{p.id !== UNASSIGNED ? `${p.id} — ` : ''}{p.name}{p.restriction ? ` (${p.restriction})` : ''} · الصافي {m(p.net)}{p.budget ? ` من ميزانية ${m(p.budget)}` : ''}</h3>
            <table className="w-full border-collapse text-xs">
              <thead><tr>{['التاريخ', 'النوع', 'الصنف', 'الكمية', 'سعر الوحدة', 'الإجمالي', 'الطرف'].map((h) => <th key={h} className="border border-black p-1 text-right">{h}</th>)}</tr></thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e.id}>
                    <td className="border border-black p-1">{formatDateShort(e.date, n)}</td>
                    <td className="border border-black p-1">{TYPE_LABEL[e.type]}</td>
                    <td className="border border-black p-1">{e.item}</td>
                    <td className="border border-black p-1">{e.quantity ? `${formatNumber(e.quantity, n)} ${e.unit || ''}` : ''}</td>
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

// --- 8.12 المزامنة: شارة الحالة، شاشة الدخول، بطاقة الحساب ---
const AUTH_ERRORS = {
  'auth/unauthorized-domain': 'هذا الموقع غير مضاف في Firebase ← Authentication ← Settings ← Authorized domains.',
  'auth/popup-closed-by-user': 'تم إغلاق نافذة الدخول قبل الإكمال.',
  'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت. أول تسجيل دخول يحتاج إنترنت.',
  'auth/operation-not-allowed': 'تسجيل الدخول بـ Google غير مفعّل في Firebase ← Authentication ← Sign-in method.',
  'permission-denied': 'Firestore رفض الوصول — راجع قواعد الأمان (Rules).',
};
const authErrorText = (code) => (code ? (AUTH_ERRORS[code] || `حدث خطأ (${code}). حاول مرة أخرى.`) : null);

function SyncBadge() {
  const app = useApp();
  if (!app || !app.cloudEnabled) return null;
  const { cloudUid, sync } = app;
  let label; let cls; let Icon;
  if (!cloudUid) { label = 'على الجهاز فقط'; cls = 'bg-slate-200 text-slate-900'; Icon = Database; }
  else if (sync.error) { label = 'خطأ مزامنة'; cls = 'bg-red-700 text-white'; Icon = AlertTriangle; }
  else if (sync.pending || sync.fromCache) { label = 'بانتظار النت'; cls = 'bg-amber-500 text-slate-900'; Icon = RotateCcw; }
  else { label = 'متزامن'; cls = 'bg-emerald-700 text-white'; Icon = CheckCircle2; }
  // التباين: slate-900/slate-200 = 14.5:1، white/red-700 = 6.47:1، slate-900/amber-500 = 8.31:1، white/emerald-700 = 5.48:1
  return <span className={cx('inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold whitespace-nowrap', cls)} role="status"><Icon size={12} aria-hidden="true" />{label}</span>;
}

function GateScreen({ mode, slow, error, onSignIn, onLocal }) {
  const { t } = useTheme();
  return (
    <div dir="rtl" lang="ar" className={cx(t.page, 'min-h-screen w-full flex items-center justify-center p-4')} style={{ fontFamily: "'Cairo','Tajawal',system-ui,sans-serif" }}>
      <div className={cx(t.card, 'w-full max-w-md p-6 space-y-4 text-center')}>
        <div className={cx('mx-auto w-16 h-16 rounded-full flex items-center justify-center', t.inset)}><Building2 size={32} aria-hidden="true" /></div>
        <h1 className="text-2xl font-black">حسابات استكمال العمارة</h1>
        {mode === 'signin' ? (
          <>
            <p className={cx('text-base', t.cardMuted)}>سجّل الدخول بنفس حساب Google على الموبايل والكمبيوتر، وكل قيد تسجّله يظهر على الجهازين. التطبيق يشتغل من غير نت ويزامن أول ما النت يرجع.</p>
            <Btn variant="primary" size="lg" icon={User} className="w-full" onClick={onSignIn}>الدخول بحساب Google</Btn>
            <button type="button" className={cx('min-h-11 text-sm font-bold underline', t.cardMuted)} onClick={onLocal}>استخدام بدون حساب (على هذا الجهاز فقط)</button>
          </>
        ) : (
          <>
            <p className="text-base font-bold flex items-center justify-center gap-2"><RotateCcw size={18} className="animate-spin" aria-hidden="true" />جاري تحميل بياناتك…</p>
            {slow && <p className={cx('text-sm', t.cardMuted)}>التحميل بياخد وقت أطول من المعتاد. أول فتح على أي جهاز محتاج إنترنت؛ بعد كده يشتغل أوفلاين.</p>}
            {slow && <button type="button" className={cx('min-h-11 text-sm font-bold underline', t.cardMuted)} onClick={onLocal}>متابعة بدون مزامنة</button>}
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
      <h3 className="font-extrabold flex items-center gap-2"><Users size={18} aria-hidden="true" />المزامنة بين الأجهزة <SyncBadge /></h3>
      {cloudUid ? (
        <>
          <p className="text-sm">مسجّل باسم: <span className="font-bold" dir="ltr">{user.email || user.displayName}</span></p>
          <p className={cx('text-sm', t.cardMuted)}>افتح الموقع على أي جهاز وسجّل بنفس الحساب لتظهر نفس البيانات. القيود المسجّلة بدون نت تُرفع تلقائياً عند رجوع الاتصال.</p>
          {sync.error && <p className={cx('text-sm font-bold', t.dangerText)}>{authErrorText(sync.error)}</p>}
          <Btn icon={X} onClick={doSignOut}>تسجيل الخروج</Btn>
        </>
      ) : (
        <>
          <p className={cx('text-sm', t.cardMuted)}>البيانات الآن على هذا الجهاز فقط. سجّل الدخول بحساب Google لربط الموبايل والكمبيوتر؛ أول دخول يرفع بيانات هذا الجهاز للحساب.</p>
          <Btn variant="primary" icon={User} onClick={() => { chooseLocalOnly(false); doSignIn(); }}>الدخول بحساب Google</Btn>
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
    document.documentElement.setAttribute('dir', 'rtl');
    document.documentElement.setAttribute('lang', 'ar');
  }, []);
}

export default function App() {
  useFonts();
  const [boot] = useState(() => (typeof window === 'undefined' ? { data: createEmptyData(), mode: 'memory', error: null } : loadData()));
  const [data, setData] = useState(boot.data);
  const dataRef = useRef(boot.data);
  const [mode, setMode] = useState(boot.mode);
  const [storageMsg, setStorageMsg] = useState(boot.error || (boot.mode === 'memory' ? 'التخزين غير متاح في هذا المتصفح — البيانات في الذاكرة فقط وستضيع عند إغلاق الصفحة. صدّر نسخة احتياطية.' : null));
  const [page, setPage] = useState('dashboard');
  const [toast, setToast] = useState(null);
  const undoRef = useRef(null);
  const [editEntry, setEditEntry] = useState(null);
  const [reduceDraft, setReduceDraft] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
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
        writeCloudDiff(user.uid, { entries: [], parties: [], settings: null }, local).catch((e) => setSync((s) => ({ ...s, error: e && e.code })));
        return;
      }
      clearTimeout(timer);
      const next = migrate({ schemaVersion: SCHEMA_VERSION, entries: cloud.entries, parties: cloud.parties, settings: cloud.settings });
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
      setStorageMsg('تعذّر الحفظ على الجهاز (المساحة ممتلئة أو التخزين معطّل) — البيانات في الذاكرة فقط. صدّر نسخة احتياطية.');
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
    t: hc ? TOKENS.hc : TOKENS.normal,
    sizes: hc ? NUM_SIZES.hc : NUM_SIZES.normal,
    fmt: {
      numerals,
      money: (k, o) => formatMoney(k, numerals, o),
      num: (v, d) => formatNumber(v, numerals, d ?? 3),
      date: (iso, o) => formatDate(iso, numerals, o),
    },
  }), [hc, numerals]);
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
    mutate((d) => ({ ...d, entries: [...d.entries, ...res.entries], parties: res.newParty ? [...d.parties, res.newParty] : d.parties }),
      silent ? 'تم اعتماد القيود' : `تم اعتماد: ${draft.item || TYPE_LABEL[draft.type]}`);
    return { ok: true };
  };
  const addEntry = (entry, newParty, instantDiscount = 0) => {
    const party = newParty ? { id: uid('p'), name: newParty.name, kind: newParty.kind, phone: '', isDemo: false } : null;
    const e = { ...entry, partyId: party ? party.id : entry.partyId };
    const extra = instantDiscount > 0 ? [{ ...e, id: uid('e'), createdAt: e.createdAt + 1, type: 'discount', linkedEntryId: e.id, quantity: null, unit: '', unitPrice: null, total: instantDiscount, notes: 'خصم فوري', rawText: '' }] : [];
    mutate((d) => ({ ...d, entries: [...d.entries, e, ...extra], parties: party ? [...d.parties, party] : d.parties }), `تم حفظ: ${e.item}`);
  };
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
    }), 'تم حفظ التعديل');
    setEditEntry(null);
  };
  const deleteEntries = (ids, message) => mutate((d) => ({ ...d, entries: d.entries.filter((e) => !ids.includes(e.id)) }), message);
  const unlinkAndDelete = (id) => mutate((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id).map((e) => (e.linkedEntryId === id ? { ...e, linkedEntryId: null, notes: [e.notes, 'فُكّ ربطه بعد حذف القيد الأصلي'].filter(Boolean).join(' — ') } : e)) }), 'تم الحذف وفك الربط');
  const updateSettings = (patch) => mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }), patch.baseline !== undefined ? 'تم تعديل القيمة التأسيسية' : patch.project ? 'تم حفظ بيانات المشروع' : patch.phaseBudgets ? 'تم حفظ الميزانية' : null);
  const clearDemo = () => mutate((d) => {
    const demoIds = new Set(d.entries.filter((e) => e.isDemo).map((e) => e.id));
    return {
      ...d,
      entries: d.entries.filter((e) => !e.isDemo).map((e) => (demoIds.has(e.linkedEntryId) ? { ...e, linkedEntryId: null } : e)),
      parties: d.parties.filter((p) => !p.isDemo || d.entries.some((e) => !e.isDemo && e.partyId === p.id)),
    };
  }, 'تم مسح البيانات التجريبية');
  const clearAll = () => mutate(() => createEmptyData(), 'تم مسح كل البيانات');
  const restoreData = (d) => mutate(() => migrate(d), 'تمت استعادة النسخة الاحتياطية');
  const updateParty = (id, patch) => mutate((d) => ({ ...d, parties: d.parties.map((p) => (p.id === id ? { ...p, ...patch } : p)) }), null);
  const deleteParty = (id) => mutate((d) => ({ ...d, parties: d.parties.filter((p) => p.id !== id) }), 'تم حذف الطرف');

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
    if (speech.supported) { if (speech.listening) speech.stop(); else speech.start(); } else {
      setTimeout(() => { const el = document.getElementById('smart-text'); if (el) el.focus(); }, 50);
    }
  };

  const appValue = {
    data, mode, go, notify, cloudEnabled, user, cloudUid, sync, doSignIn, doSignOut, chooseLocalOnly, entryState, setEntryState, speech, commitDraft, addEntry, updateEntry,
    openEdit, openReduce, requestDelete, updateSettings, clearDemo, clearAll, restoreData, updateParty, deleteParty,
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
        <div dir="rtl" lang="ar" className={cx(t.page, 'min-h-screen w-full overflow-x-hidden print:hidden')} style={{ fontFamily: "'Cairo','Tajawal',system-ui,sans-serif" }}>
          {/* القائمة الجانبية — من 1024px */}
          <aside className={cx('hidden lg:flex fixed top-0 right-0 bottom-0 w-64 flex-col z-30 border-l', t.nav, t.navBorder)}>
            <div className="p-5">
              <div className="font-black text-lg leading-tight">حسابات العمارة</div>
              <div className="mt-2"><SyncBadge /></div>
              <div className="text-xs mt-1">{PROJECT.location}</div>
            </div>
            <nav className="flex-1 px-3 space-y-1 overflow-y-auto" aria-label="القائمة الرئيسية">
              {NAV_ITEMS.map((n) => (
                <button key={n.id} type="button" onClick={() => go(n.id)} aria-current={page === n.id ? 'page' : undefined}
                  className={cx('w-full min-h-11 px-3 rounded-xl flex items-center gap-3 font-bold text-right', page === n.id ? t.navActive : 'hover:bg-slate-800 hover:text-white')}>
                  <n.icon size={20} aria-hidden="true" />{n.label}
                </button>
              ))}
            </nav>
            <div className="p-3">
              <Btn variant={hc ? 'dark' : 'primary'} icon={hc ? Moon : Sun} className="w-full" onClick={() => updateSettings({ highContrast: !hc })}>{hc ? 'الوضع العادي' : 'إضاءة عالية'}</Btn>
            </div>
          </aside>

          <div className="lg:mr-64">
            {/* ترويسة الموبايل */}
            <header className={cx('lg:hidden sticky top-0 z-20 flex items-center justify-between gap-2 px-3 py-2 border-b', t.nav, t.navBorder)}>
              <div className="min-w-0">
                <div className="font-black leading-tight flex items-center gap-2">حسابات العمارة <SyncBadge /></div>
                <div className="text-xs truncate">صافي الاستكمال: <span className="font-bold tabular-nums">{theme.fmt.money(selectTotals(data.entries, data.settings).net)}</span></div>
              </div>
              <button type="button" onClick={() => updateSettings({ highContrast: !hc })} className={cx('min-h-11 min-w-11 px-3 rounded-xl flex items-center gap-1 font-bold text-sm shrink-0', t.navActive)} aria-label={hc ? 'الوضع العادي' : 'وضع الإضاءة العالية'}>
                {hc ? <Moon size={18} /> : <Sun size={18} />}{hc ? 'عادي' : 'شمس'}
              </button>
            </header>

            {storageMsg && (
              <div className="mx-3 mt-3 lg:mx-6 rounded-xl px-3 py-2 text-sm font-bold flex items-start gap-2 bg-amber-500 text-slate-900" role="alert">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" aria-hidden="true" /><span className="flex-1">{storageMsg}</span>
                <button type="button" className="min-h-11 min-w-11 -my-2 flex items-center justify-center" onClick={() => setStorageMsg(null)} aria-label="إخفاء التنبيه"><X size={16} /></button>
              </div>
            )}

            <main className="max-w-6xl mx-auto px-3 lg:px-6 pt-4 pb-40 lg:pb-12">
              <PageComp />
            </main>
          </div>

          {/* زر الميكروفون العائم — يعمل من أي شاشة */}
          <button type="button" onClick={onFab}
            className={cx('fixed z-30 left-4 bottom-24 lg:bottom-8 lg:left-8 w-16 h-16 rounded-full flex items-center justify-center shadow-xl border-4',
              speech.listening ? 'bg-red-700 text-white border-white animate-pulse' : 'bg-amber-500 text-slate-900 border-slate-900')}
            aria-label={speech.listening ? 'إيقاف التسجيل' : 'تسجيل قيد بالصوت'}>
            {speech.listening ? <MicOff size={28} /> : speech.supported ? <Mic size={28} /> : <PlusCircle size={28} />}
          </button>

          {/* الشريط السفلي — موبايل */}
          <nav className={cx('lg:hidden fixed bottom-0 inset-x-0 z-30 border-t grid grid-cols-5', t.nav, t.navBorder)} aria-label="التنقل">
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

          <Modal open={!!editEntry} onClose={() => setEditEntry(null)} title="تعديل القيد" wide>
            {editEntry && <EntryForm key={editEntry.id} data={data} initial={{ ...editEntry, totalManual: true }} submitLabel="حفظ التعديل" onCancel={() => setEditEntry(null)} onSubmit={(e, np) => updateEntry(e, np)} />}
          </Modal>

          <Modal open={!!reduceDraft} onClose={() => setReduceDraft(null)} title="مرتجع / خصم" wide>
            {reduceDraft && (
              <ConfirmCard draft={reduceDraft} data={data} index={0} total={1} onChange={setReduceDraft}
                onApprove={() => { const r = commitDraft(reduceDraft); if (r.ok) setReduceDraft(null); else setReduceDraft({ ...reduceDraft, flags: { ...reduceDraft.flags, commit: r.errors.join(' · ') } }); }} />
            )}
          </Modal>

          <ConfirmDialog
            open={!!deleteTarget && deps.length === 0} title="حذف القيد" danger confirmLabel="حذف"
            message={deleteTarget ? `هل تريد حذف "${deleteTarget.item}" بقيمة ${theme.fmt.money(deleteTarget.total)}؟ يمكنك التراجع خلال 5 ثوانٍ.` : ''}
            onCancel={() => setDeleteTarget(null)} onConfirm={() => { deleteEntries([deleteTarget.id], 'تم حذف القيد'); setDeleteTarget(null); }}
          />
          <Modal open={!!deleteTarget && deps.length > 0} onClose={() => setDeleteTarget(null)} title="القيد عليه مرتجعات أو خصومات">
            {deleteTarget && deps.length > 0 && (
              <div className="space-y-3">
                <p>لا يمكن حذف "{deleteTarget.item}" مباشرة لأن عليه {theme.fmt.num(deps.length)} قيد مرتجع/خصم. اختر:</p>
                <div className="space-y-2">{deps.map((e) => <EntryCard key={e.id} e={e} data={data} compact />)}</div>
                <div className="flex flex-col gap-2">
                  <Btn variant="danger" icon={Trash2} onClick={() => { deleteEntries([deleteTarget.id, ...deps.map((e) => e.id)], 'تم حذف القيد ومرتجعاته'); setDeleteTarget(null); }}>حذف القيد مع مرتجعاته وخصوماته</Btn>
                  <Btn icon={Unlink} onClick={() => { unlinkAndDelete(deleteTarget.id); setDeleteTarget(null); }}>فك الربط ثم حذف القيد فقط</Btn>
                  <Btn onClick={() => setDeleteTarget(null)}>إلغاء</Btn>
                </div>
              </div>
            )}
          </Modal>
        </div>
        <PrintReport data={data} />
      </AppCtx.Provider>
    </ThemeCtx.Provider>
  );
}

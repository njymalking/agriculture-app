import type {
  ReportAttachmentDraft,
  ReportFieldSpec,
  SurveyFieldSpec,
  TechnicalReportFields,
} from '../types/agri';

export const SURVEY_GROUPS = [
  'البيانات الأساسية ومصدر الري',
  'المحصول النموذجي الأول',
  'المحصول النموذجي الثاني',
  'الثروة الحيوانية',
  'النحل والعسل',
  'الفواكه',
  'المعوقات وبيانات المسؤولين',
] as const;

export const BASE_SURVEY_FIELDS: SurveyFieldSpec[] = [
  { k: '1', label: 'رقم الاستمارة', group: 0, typ: 'number', integer: true, options: null, other: false, sql: 'surveys.id', source: 'B3' },
  { k: '2', label: 'المحافظة', group: 0, typ: 'text', integer: false, options: null, other: false, sql: 'locations.governorate', source: 'B4' },
  { k: '3', label: 'المديرية', group: 0, typ: 'text', integer: false, options: null, other: false, sql: 'locations.district', source: 'B5' },
  { k: '4', label: 'اسم المزارع الرباعي', group: 0, typ: 'text', integer: false, options: null, other: false, sql: 'surveys.farmer_name', source: 'B6' },
  { k: '5', label: 'رقم الهاتف', group: 0, typ: 'text', integer: false, options: null, other: false, sql: 'surveys.farmer_phone', source: 'B7' },
  { k: '6', label: 'العزلة', group: 0, typ: 'text', integer: false, options: null, other: false, sql: 'locations.isolation', source: 'B8' },
  { k: '7', label: 'القرية / الحي', group: 0, typ: 'text', integer: false, options: null, other: false, sql: 'locations.village', source: 'B9' },
  { k: '8', label: 'المساحة الكلية تحت حيازة المزارع', group: 0, typ: 'number', integer: false, options: null, other: false, sql: 'surveys.holding_area', source: 'B10' },
  {
    k: '9',
    label: 'وحدة القياس',
    group: 0,
    typ: 'text',
    integer: false,
    options: ['قصبة عشارية', 'قصبة اثنى عشرية', 'قصبة ستعشرية', 'هكتار', 'معاد', 'لبنة', 'حبلة'],
    other: true,
    sql: 'surveys.area_unit',
    source: 'B11',
  },
  { k: '10', label: 'المحاصيل،السلاسل التي يعمل فيها المزارع', group: 0, typ: 'text', integer: false, options: null, other: false, sql: 'surveys.crops_chains', source: 'B12' },
  {
    k: 'irrigation',
    label: 'مصدر الري',
    group: 0,
    typ: 'text',
    integer: false,
    options: ['بئر ارتوازي', 'بئر سطحي', 'سد', 'حاجز', 'غيل', 'موسمي على الامطار'],
    other: false,
    sql: 'surveys.irrigation_source',
    source: 'B20',
  },
  {
    k: '11',
    label: 'المحصول النموذجي (1) نباتي',
    group: 1,
    typ: 'text',
    integer: false,
    options: ['الذرة الشامية', 'الذرة الرفيعة', 'الغرب', 'الفاصوليا', 'فول الصوياء', 'السمسم', 'الذرة البيضاء', 'الذرة الحمراء'],
    other: true,
    sql: 'crops.crop_name',
    source: 'B13',
  },
  { k: '12', label: 'المساحة المزروعة سابقاً', group: 1, typ: 'number', integer: false, options: null, other: false, sql: 'crops.area_previous', source: 'B14' },
  { k: '13', label: 'المساحة المزروعة حالياً', group: 1, typ: 'number', integer: false, options: null, other: false, sql: 'crops.area_current', source: 'B15' },
  {
    k: '14',
    label: 'وحدة قياس المساحة',
    group: 1,
    typ: 'text',
    integer: false,
    options: ['قصبة عشارية', 'قصبة اثنى عشرية', 'قصبة ستعشرية', 'هكتار', 'معاد', 'لبنة', 'حبلة'],
    other: true,
    sql: 'crops.area_unit',
    source: 'B16',
  },
  { k: '15', label: 'الإنتاجية السابقة', group: 1, typ: 'number', integer: false, options: null, other: false, sql: 'crops.output_previous', source: 'B17' },
  { k: '16', label: 'الإنتاجية المطلوبة بعد التدخل(المتوقع)', group: 1, typ: 'number', integer: false, options: null, other: false, sql: 'crops.output_target', source: 'B18' },
  { k: '17', label: 'وحدة قياس الإنتاج', group: 1, typ: 'text', integer: false, options: ['كجم', 'طن'], other: false, sql: 'crops.output_unit', source: 'B19' },
  {
    k: '18',
    label: 'المحصول النموذجي (2) نباتي',
    group: 2,
    typ: 'text',
    integer: false,
    options: ['الذرة الشامية', 'الذرة الرفيعة', 'الغرب', 'الفاصوليا', 'فول الصوياء', 'السمسم', 'الذرة البيضاء', 'الذرة الحمراء'],
    other: true,
    sql: 'crops.crop_name',
    source: 'B21',
  },
  { k: '19', label: 'المساحة المزروعة سابقاً', group: 2, typ: 'number', integer: false, options: null, other: false, sql: 'crops.area_previous', source: 'B22' },
  { k: '20', label: 'المساحة المزروعة حالياً', group: 2, typ: 'number', integer: false, options: null, other: false, sql: 'crops.area_current', source: 'B23' },
  {
    k: '21',
    label: 'وحدة قياس المساحة',
    group: 2,
    typ: 'text',
    integer: false,
    options: ['قصبة عشارية', 'قصبة اثنى عشرية', 'قصبة ستعشرية', 'هكتار', 'معاد', 'لبنة', 'حبلة'],
    other: true,
    sql: 'crops.area_unit',
    source: 'B24',
  },
  { k: '22', label: 'الإنتاجية السابقة', group: 2, typ: 'number', integer: false, options: null, other: false, sql: 'crops.output_previous', source: 'B25' },
  { k: '23', label: 'الإنتاجية المطلوبة بعد التدخل(المتوقع)', group: 2, typ: 'number', integer: false, options: null, other: false, sql: 'crops.output_target', source: 'B26' },
  { k: '24', label: 'وحدة قياس الإنتاج', group: 2, typ: 'text', integer: false, options: ['كجم', 'طن'], other: false, sql: 'crops.output_unit', source: 'B27' },
  { k: '25', label: 'عدد الابقار التي يمتلكها', group: 3, typ: 'number', integer: true, options: null, other: false, sql: 'livestock.cattle_count', source: 'B28' },
  { k: '26', label: 'عدد الأغنام التي يمتلكها', group: 3, typ: 'number', integer: true, options: null, other: false, sql: 'livestock.sheep_count', source: 'B29' },
  { k: '27', label: 'عدد الماعز', group: 3, typ: 'number', integer: true, options: null, other: false, sql: 'livestock.goat_count', source: 'B30' },
  { k: '28', label: 'ثروة حيونية اخرا', group: 3, typ: 'text', integer: false, options: null, other: false, sql: 'livestock.other_description', source: 'B31' },
  { k: 'other_count', label: 'عدد الثروة الحيوانية الأخرى (اختياري)', group: 3, typ: 'number', integer: true, options: null, other: false, sql: 'livestock.other_count', source: 'إضافة مقترحة' },
  { k: '29', label: 'وحدة القياس', group: 3, typ: 'text', integer: false, options: ['راس'], other: false, sql: 'livestock.unit', source: 'B32' },
  { k: '30', label: 'المحصول النموذجي (3) النحل والعسل', group: 4, typ: 'text', integer: false, options: null, other: false, sql: 'beekeeping.model_name', source: 'B33' },
  { k: '31', label: 'عدد خليا النحل التي يمتلكها', group: 4, typ: 'number', integer: true, options: null, other: false, sql: 'beekeeping.hive_count', source: 'B34' },
  { k: '32', label: 'كمية الإنتاجية من العسل سابقاً', group: 4, typ: 'number', integer: false, options: null, other: false, sql: 'beekeeping.output_previous', source: 'B35' },
  { k: '33', label: 'وحدة قياس الإنتاج', group: 4, typ: 'text', integer: false, options: ['لتر', 'طن'], other: false, sql: 'beekeeping.previous_unit', source: 'B36' },
  { k: '34', label: 'الكمية الإنتاجية المطلوبة بعد التدخل(المتوقع)', group: 4, typ: 'number', integer: false, options: null, other: false, sql: 'beekeeping.output_target', source: 'B37' },
  { k: '35', label: 'وحدة قياس الإنتاج', group: 4, typ: 'text', integer: false, options: ['لتر', 'طن'], other: false, sql: 'beekeeping.target_unit', source: 'B38' },
  { k: '36', label: 'المحصول النموذجي (4) فواكة', group: 5, typ: 'text', integer: false, options: ['الجوافة', 'المنجا'], other: true, sql: 'fruits.fruit_name', source: 'B39' },
  { k: '37', label: 'عدد الشتلات التي يمتلكها', group: 5, typ: 'number', integer: true, options: null, other: false, sql: 'fruits.seedling_count', source: 'B40' },
  { k: '38', label: 'كمية الإنتاجية السنوية', group: 5, typ: 'number', integer: false, options: null, other: false, sql: 'fruits.output_annual', source: 'B41' },
  { k: '39', label: 'الكمية المطلوب انتاجها بعد التدخل', group: 5, typ: 'number', integer: false, options: null, other: false, sql: 'fruits.output_target', source: 'B42' },
  { k: '40', label: 'وحدة قياس الإنتاجية', group: 5, typ: 'text', integer: false, options: null, other: false, sql: 'fruits.output_unit', source: 'B43' },
  { k: '41', label: 'معوقات ومشاكل الزراعة', group: 6, typ: 'text', integer: false, options: null, other: false, sql: 'challenges.agriculture', source: 'B44' },
  { k: '42', label: 'معوقات ومشاكل الثروة الحيوانية', group: 6, typ: 'text', integer: false, options: null, other: false, sql: 'challenges.livestock', source: 'B45' },
  { k: '43', label: 'معوقات ومشاكل النحل والعسل', group: 6, typ: 'text', integer: false, options: null, other: false, sql: 'challenges.beekeeping', source: 'B46' },
  { k: '44', label: 'معوقات ومشاكل الفواكة', group: 6, typ: 'text', integer: false, options: null, other: false, sql: 'challenges.fruits', source: 'B47' },
  { k: '45', label: 'اسم الماسح', group: 6, typ: 'text', integer: false, options: null, other: false, sql: 'surveys.surveyor_name', source: 'B48' },
  { k: '46', label: 'المدير التنفيذي للجمعية', group: 6, typ: 'text', integer: false, options: null, other: false, sql: 'surveys.executive_director_name', source: 'B49' },
];

export const REFERENCE_SURVEY_FIELDS: SurveyFieldSpec[] = BASE_SURVEY_FIELDS
  .filter((f) => f.k !== 'other_count')
  .slice()
  .sort((a, b) => {
    const rowA = Number.parseInt(a.source.replace(/\D/g, ''), 10);
    const rowB = Number.parseInt(b.source.replace(/\D/g, ''), 10);
    return rowA - rowB;
  });

export const REPORT_FIELDS: ReportFieldSpec[] = [
  { key: 'activity_date', label: 'التاريخ الميلادي (YYYY-MM-DD)', type: 'date' },
  { key: 'display_hijri_date', label: 'التاريخ الهجري (اختياري)', type: 'text' },
  { key: 'governorate', label: 'المحافظة', type: 'text' },
  { key: 'district', label: 'المديرية', type: 'text' },
  { key: 'isolation', label: 'العزلة', type: 'text' },
  { key: 'village', label: 'القرية', type: 'text' },
  { key: 'description', label: 'وصف النشاط', type: 'textarea' },
  { key: 'indicator', label: 'المؤشر', type: 'text' },
  { key: 'unit', label: 'وحدة القياس', type: 'text' },
  { key: 'achieved', label: 'المنجز', type: 'number' },
  { key: 'executor', label: 'منفذ النشاط', type: 'text' },
  { key: 'director_role', label: 'دور مدير المديرية', type: 'textarea' },
  { key: 'coordinator_role', label: 'دور المنسق', type: 'textarea' },
  { key: 'association_role', label: 'دور الجمعية', type: 'textarea' },
  { key: 'challenges', label: 'المشاكل والمعوقات', type: 'textarea' },
  { key: 'outcomes', label: 'المخرج والنتائج من النشاط المنفذ', type: 'textarea' },
];

export const MAX_IMAGE_BYTES = 500_000;
export const MAX_ATTACHMENTS = 24;
export const MAX_BENEFICIARIES = 200;
export const MAX_FIELD_LENGTH = 6000;

export function cleanStr(v: unknown): string {
  return v == null ? '' : String(v).trim();
}

export function nullableStr(v: unknown): string | null {
  const s = cleanStr(v);
  return s.length === 0 ? null : s;
}

export function normalizeDigits(value: string): string {
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  let out = value;
  for (let i = 0; i < 10; i++) {
    out = out.replaceAll(arabic[i], String(i)).replaceAll(persian[i], String(i));
  }
  return out.replaceAll('٫', '.');
}

export function parseSurveyField(f: SurveyFieldSpec, raw: string): string | number | null {
  const t = raw.trim();
  if (!t) return null;
  if (f.typ !== 'number') {
    if (f.options && !f.other && !f.options.includes(t)) {
      throw new Error('اختر قيمة من القائمة');
    }
    return t;
  }
  const n = normalizeDigits(t);
  const pattern = f.integer ? /^\d+$/ : /^(?:\d+(?:\.\d*)?|\.\d+)$/;
  if (!pattern.test(n)) {
    throw new Error(f.integer ? 'أدخل عددًا صحيحًا غير سالب' : 'أدخل رقمًا غير سالب');
  }
  if (f.integer) {
    const v = Number.parseInt(n, 10);
    if (!Number.isSafeInteger(v) || v < 0) throw new Error('العدد خارج النطاق');
    return v;
  }
  const v = Number.parseFloat(n);
  if (!Number.isFinite(v) || v < 0) throw new Error('الرقم خارج النطاق');
  return v;
}

export function validateSurvey(values: Record<string, string>, approved: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  const has = (k: string) => (values[k] ?? '').trim().length > 0;
  const need = (k: string, msg: string) => {
    if (!has(k) && !errors[k]) errors[k] = msg;
  };

  for (const f of BASE_SURVEY_FIELDS) {
    if (f.k === '1') continue;
    try {
      parseSurveyField(f, values[f.k] ?? '');
    } catch (e) {
      errors[f.k] = e instanceof Error ? e.message : 'قيمة غير صالحة';
    }
  }

  if (approved) {
    need('2', 'المحافظة مطلوبة للاعتماد');
    need('4', 'اسم المزارع مطلوب للاعتماد');
  }
  if (has('3') || has('6') || has('7')) need('2', 'حدد المحافظة أولًا');
  if (has('6') || has('7')) need('3', 'حدد المديرية أولًا');

  const unitPairs: Array<[string, string]> = [
    ['8', '9'], ['12', '14'], ['13', '14'], ['15', '17'], ['16', '17'],
    ['19', '21'], ['20', '21'], ['22', '24'], ['23', '24'],
    ['32', '33'], ['34', '35'], ['38', '40'], ['39', '40'],
  ];
  for (const [amountKey, unitKey] of unitPairs) {
    if (has(amountKey)) need(unitKey, 'حدد وحدة القياس للكمية المسجلة');
  }

  if (has('other_count')) need('28', 'حدد نوع الثروة الحيوانية الأخرى');
  return errors;
}

export function parseReportDate(raw: string): string | null {
  const t = normalizeDigits(raw.trim());
  if (!t) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new Error('التاريخ بصيغة YYYY-MM-DD');
  const [y, m, d] = t.split('-').map((n) => Number.parseInt(n, 10));
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    y < 1 ||
    Number.isNaN(check.getTime()) ||
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    throw new Error('تاريخ غير صحيح');
  }
  return t;
}

export function parseReportAmount(raw: string): number | null {
  const t = normalizeDigits(raw.trim());
  if (!t) return null;
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(t)) throw new Error('أدخل رقمًا غير سالب');
  const v = Number.parseFloat(t);
  if (!Number.isFinite(v) || v < 0) throw new Error('أدخل رقمًا غير سالب');
  return v;
}

export function validateReport(
  data: TechnicalReportFields,
  approved: boolean,
): Partial<Record<keyof TechnicalReportFields, string>> {
  const errors: Partial<Record<keyof TechnicalReportFields, string>> = {};
  const has = (k: keyof TechnicalReportFields) => cleanStr(data[k]).length > 0;

  for (const f of REPORT_FIELDS) {
    if (cleanStr(data[f.key]).length > MAX_FIELD_LENGTH) {
      errors[f.key] = `الحد الأقصى ${MAX_FIELD_LENGTH} حرفًا`;
    }
  }
  try {
    parseReportDate(data.activity_date);
  } catch (e) {
    errors.activity_date = e instanceof Error ? e.message : 'تاريخ غير صحيح';
  }
  try {
    parseReportAmount(data.achieved);
  } catch (e) {
    errors.achieved = e instanceof Error ? e.message : 'قيمة غير صالحة';
  }
  if (approved) {
    const required: Array<keyof TechnicalReportFields> = [
      'activity_date', 'governorate', 'district', 'description', 'indicator', 'unit', 'achieved',
    ];
    for (const k of required) {
      if (!has(k)) errors[k] = 'مطلوب للاعتماد';
    }
  }
  if (has('achieved') && !has('unit')) errors.unit = 'حدد وحدة القياس';
  if ((has('district') || has('isolation') || has('village')) && !has('governorate')) {
    errors.governorate = 'حدد المحافظة أولًا';
  }
  if ((has('isolation') || has('village')) && !has('district')) {
    errors.district = 'حدد المديرية أولًا';
  }
  return errors;
}

export function decodeBeneficiaries(raw: unknown): Record<number, string> {
  if (raw == null) return {};
  if (typeof raw !== 'string' || raw.length > 150000) {
    throw new Error('بيانات المستفيدين غير صالحة');
  }
  if (!raw.trim()) return {};
  const decoded: unknown = JSON.parse(raw);
  if (!Array.isArray(decoded) || decoded.length > MAX_BENEFICIARIES) {
    throw new Error('قائمة المستفيدين غير صالحة');
  }
  const result: Record<number, string> = {};
  for (const item of decoded) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('بيانات مستفيد غير صالحة');
    }
    const keys = Object.keys(item);
    const id = (item as { id?: unknown }).id;
    const name = (item as { name?: unknown }).name;
    if (
      keys.length !== 2 ||
      typeof id !== 'number' ||
      !Number.isInteger(id) ||
      typeof name !== 'string' ||
      id <= 0 ||
      !name.trim() ||
      name.length > 500 ||
      result[id] !== undefined
    ) {
      throw new Error('بيانات مستفيد غير صالحة');
    }
    result[id] = name;
  }
  return result;
}

export function encodeBeneficiaries(names: Map<number, string>): string | null {
  if (names.size === 0) return null;
  const list = Array.from(names.entries()).map(([id, name]) => ({ id, name }));
  const raw = JSON.stringify(list);
  decodeBeneficiaries(raw);
  return raw;
}

export function imageMime(bytes: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  return null;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function imageDataUri(bytes: Uint8Array): string {
  const mime = imageMime(bytes);
  if (!mime || bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) {
    throw new Error('صورة غير صالحة');
  }
  return `data:${mime};base64,${bytesToBase64(bytes)}`;
}

export async function prepareUploadedImage(file: File): Promise<ReportAttachmentDraft> {
  if (!file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة (JPEG أو PNG).');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر قراءة الصورة المختارة.'));
      el.src = url;
    });

    const rawBytes = new Uint8Array(await file.arrayBuffer());
    const directMime = imageMime(rawBytes);
    if (directMime && rawBytes.length <= MAX_IMAGE_BYTES && img.naturalWidth <= 1600 && img.naturalHeight <= 1600) {
      return { name: file.name, bytes: rawBytes, mime: directMime, caption: '' };
    }

    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر ضغط الصورة في المتصفح.');
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.8, 0.65, 0.5];
    const targetMime: 'image/jpeg' | 'image/png' = directMime === 'image/png' ? 'image/png' : 'image/jpeg';

    if (targetMime === 'image/png') {
      const pngBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (pngBlob && pngBlob.size <= MAX_IMAGE_BYTES) {
        const bytes = new Uint8Array(await pngBlob.arrayBuffer());
        return { name: file.name, bytes, mime: 'image/png', caption: '' };
      }
    }

    for (const q of qualities) {
      const jpgBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q));
      if (jpgBlob && jpgBlob.size <= MAX_IMAGE_BYTES) {
        const bytes = new Uint8Array(await jpgBlob.arrayBuffer());
        return { name: file.name, bytes, mime: 'image/jpeg', caption: '' };
      }
    }
    throw new Error('الصورة أكبر من 500 كيلوبايت حتى بعد الضغط. اختر صورة أصغر.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function getImageDimensions(bytes: Uint8Array): Promise<{ width: number; height: number }> {
  const mime = imageMime(bytes);
  if (!mime) return Promise.reject(new Error('صيغة صورة غير مدعومة'));
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime });
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تعذر فك ترميز الصورة'));
    };
    img.src = url;
  });
}

export function utcNowSql(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export function sqlTimestampToLocalDate(ts: string): string {
  const trimmed = ts.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // SQLite CURRENT_TIMESTAMP format is "YYYY-MM-DD HH:MM:SS" in UTC
  const iso = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T') + (trimmed.endsWith('Z') ? '' : 'Z');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return trimmed.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

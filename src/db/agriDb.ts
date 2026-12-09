import type {
  BackupSnapshot,
  BackupTablesMap,
  BeekeepingRow,
  ChallengesRow,
  CropRow,
  DashboardCounts,
  FarmerRow,
  FarmerSummary,
  FruitsRow,
  LivestockRow,
  LocationRow,
  OfficeSettingsRow,
  RecordStatus,
  ReportAttachmentDraft,
  ReportAttachmentRow,
  ReportFullData,
  ReportListItem,
  StatisticsChallengeAgg,
  StatisticsFilter,
  StatisticsMetricAgg,
  StatisticsReportAgg,
  StatisticsSnapshot,
  SurveyListItem,
  SurveyRow,
  TechnicalReportFields,
  TechnicalReportRow,
} from '../types/agri';
import {
  BASE_SURVEY_FIELDS,
  MAX_ATTACHMENTS,
  MAX_IMAGE_BYTES,
  cleanStr,
  decodeBeneficiaries,
  encodeBeneficiaries,
  imageMime,
  nullableStr,
  parseReportAmount,
  parseReportDate,
  parseSurveyField,
  sqlTimestampToLocalDate,
  utcNowSql,
  validateReport,
  validateSurvey,
} from '../data/fieldSpec';

const DB_NAME = 'agriculture_field_web_v1';
const DB_VERSION = 1;

export const BACKUP_TABLES = [
  'locations',
  'farmers',
  'lookup_values',
  'surveys',
  'crops',
  'livestock',
  'beekeeping',
  'fruits',
  'challenges',
  'office_settings',
  'technical_reports',
  'report_attachments',
  'monthly_reports',
] as const;

export const SEQUENCE_TABLES = [
  'farmers',
  'surveys',
  'technical_reports',
  'report_attachments',
  'monthly_reports',
] as const;

const STORE_NAMES = [...BACKUP_TABLES, 'sequences'] as const;

const DEFAULT_LOOKUP_VALUES: Array<{ category: string; label: string; active: number }> = [
  ...['قصبة عشارية', 'قصبة اثنى عشرية', 'قصبة ستعشرية', 'هكتار', 'معاد', 'لبنة', 'حبلة'].map((label) => ({
    category: 'area',
    label,
    active: 1,
  })),
  ...['الذرة الشامية', 'الذرة الرفيعة', 'الغرب', 'الفاصوليا', 'فول الصوياء', 'السمسم', 'الذرة البيضاء', 'الذرة الحمراء'].map((label) => ({
    category: 'crop',
    label,
    active: 1,
  })),
  ...['بئر ارتوازي', 'بئر سطحي', 'سد', 'حاجز', 'غيل', 'موسمي على الامطار'].map((label) => ({
    category: 'irrigation',
    label,
    active: 1,
  })),
  ...['كجم', 'طن'].map((label) => ({ category: 'plant_output', label, active: 1 })),
  { category: 'livestock_unit', label: 'راس', active: 1 },
  ...['لتر', 'طن'].map((label) => ({ category: 'honey_output', label, active: 1 })),
  ...['الجوافة', 'المنجا'].map((label) => ({ category: 'fruit', label, active: 1 })),
];

const DEFAULT_OFFICE_SETTINGS: OfficeSettingsRow = {
  id: 1,
  left_header: null,
  right_header: null,
  left_logo: null,
  center_logo: null,
  right_logo: null,
  default_surveyor: null,
  default_executive_director: null,
};

let dbPromise: Promise<IDBDatabase> | null = null;

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function idbTransactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

async function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const create = (name: string, keyPath: string | string[], autoIncrement = false) => {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath, autoIncrement });
        }
      };
      create('locations', 'id');
      create('farmers', 'id');
      create('lookup_values', ['category', 'label']);
      create('surveys', 'id');
      create('crops', ['survey_id', 'slot']);
      create('livestock', 'survey_id');
      create('beekeeping', 'survey_id');
      create('fruits', 'survey_id');
      create('challenges', 'survey_id');
      create('office_settings', 'id');
      create('technical_reports', 'id');
      create('report_attachments', 'id');
      create('monthly_reports', 'id');
      create('sequences', 'name');
    };
    req.onsuccess = async () => {
      const db = req.result;
      try {
        await seedDefaults(db);
        resolve(db);
      } catch (err) {
        reject(err);
      }
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('تعذر فتح قاعدة البيانات المحلية'));
    };
  });
  return dbPromise;
}

async function seedDefaults(db: IDBDatabase): Promise<void> {
  const tx = db.transaction(['office_settings', 'lookup_values', 'sequences'], 'readwrite');
  const officeStore = tx.objectStore('office_settings');
  const existingOffice = await idbRequest(officeStore.get(1));
  if (!existingOffice) {
    officeStore.put(DEFAULT_OFFICE_SETTINGS);
  }
  const lookupStore = tx.objectStore('lookup_values');
  const lookupCount = await idbRequest(lookupStore.count());
  if (lookupCount === 0) {
    for (const row of DEFAULT_LOOKUP_VALUES) {
      lookupStore.put(row);
    }
  }
  const seqStore = tx.objectStore('sequences');
  for (const name of SEQUENCE_TABLES) {
    const cur = await idbRequest(seqStore.get(name));
    if (!cur) {
      seqStore.put({ name, seq: 0 });
    }
  }
  await idbTransactionDone(tx);
}

async function nextSequence(tx: IDBTransaction, name: (typeof SEQUENCE_TABLES)[number]): Promise<number> {
  const store = tx.objectStore('sequences');
  const row = (await idbRequest(store.get(name))) as { name: string; seq: number } | undefined;
  const next = (row?.seq ?? 0) + 1;
  store.put({ name, seq: next });
  return next;
}

function getAll<T>(store: IDBObjectStore): Promise<T[]> {
  return idbRequest(store.getAll()) as Promise<T[]>;
}

async function ensureLocation(
  tx: IDBTransaction,
  loc: { governorate: string; district: string; isolation: string; village: string },
): Promise<number | null> {
  if (!loc.governorate) return null;
  const store = tx.objectStore('locations');
  const all = await getAll<LocationRow>(store);
  const match = all.find(
    (l) =>
      l.governorate === loc.governorate &&
      l.district === loc.district &&
      l.isolation === loc.isolation &&
      l.village === loc.village,
  );
  if (match) return match.id;
  const maxId = all.reduce((m, l) => Math.max(m, l.id), 0);
  const id = maxId + 1;
  store.put({
    id,
    governorate: loc.governorate,
    district: loc.district,
    isolation: loc.isolation,
    village: loc.village,
  });
  return id;
}

export async function getDashboardCounts(): Promise<DashboardCounts> {
  const db = await openDb();
  const tx = db.transaction(['farmers', 'surveys', 'technical_reports'], 'readonly');
  const [farmers, surveys, reports] = await Promise.all([
    getAll<FarmerRow>(tx.objectStore('farmers')),
    getAll<SurveyRow>(tx.objectStore('surveys')),
    getAll<TechnicalReportRow>(tx.objectStore('technical_reports')),
  ]);
  return {
    farmers: farmers.length,
    approvedSurveys: surveys.filter((s) => s.status === 'approved').length,
    draftSurveys: surveys.filter((s) => s.status === 'draft').length,
    approvedReports: reports.filter((r) => r.status === 'approved').length,
    draftReports: reports.filter((r) => r.status === 'draft').length,
  };
}

export async function getOfficeSettings(): Promise<OfficeSettingsRow> {
  const db = await openDb();
  const tx = db.transaction('office_settings', 'readwrite');
  const store = tx.objectStore('office_settings');
  let row = (await idbRequest(store.get(1))) as OfficeSettingsRow | undefined;
  if (!row) {
    row = { ...DEFAULT_OFFICE_SETTINGS };
    store.put(row);
  }
  await idbTransactionDone(tx);
  return row;
}

export async function saveOfficeSettings(input: {
  left_header: string;
  right_header: string;
  default_surveyor: string;
  default_executive_director: string;
  left_logo: Uint8Array | null;
  center_logo: Uint8Array | null;
  right_logo: Uint8Array | null;
}): Promise<void> {
  for (const k of ['left_header', 'right_header', 'default_surveyor', 'default_executive_director'] as const) {
    if (cleanStr(input[k]).length > 500) {
      throw new Error('الحد الأقصى للنص 500 حرف');
    }
  }
  for (const logo of [input.left_logo, input.center_logo, input.right_logo]) {
    if (logo && logo.length > 0 && (logo.length > MAX_IMAGE_BYTES || imageMime(logo) == null)) {
      throw new Error('اختر شعار JPEG أو PNG بحجم لا يتجاوز 500 كيلوبايت.');
    }
  }
  const db = await openDb();
  const tx = db.transaction('office_settings', 'readwrite');
  const row: OfficeSettingsRow = {
    id: 1,
    left_header: nullableStr(input.left_header),
    right_header: nullableStr(input.right_header),
    default_surveyor: nullableStr(input.default_surveyor),
    default_executive_director: nullableStr(input.default_executive_director),
    left_logo: input.left_logo && input.left_logo.length > 0 ? input.left_logo : null,
    center_logo: input.center_logo && input.center_logo.length > 0 ? input.center_logo : null,
    right_logo: input.right_logo && input.right_logo.length > 0 ? input.right_logo : null,
  };
  tx.objectStore('office_settings').put(row);
  await idbTransactionDone(tx);
}

export async function listFarmers(): Promise<FarmerSummary[]> {
  const db = await openDb();
  const tx = db.transaction(['farmers', 'locations'], 'readonly');
  const [farmers, locations] = await Promise.all([
    getAll<FarmerRow>(tx.objectStore('farmers')),
    getAll<LocationRow>(tx.objectStore('locations')),
  ]);
  const locMap = new Map(locations.map((l) => [l.id, l]));
  return farmers
    .map((f) => {
      const loc = f.location_id != null ? locMap.get(f.location_id) : undefined;
      return {
        ...f,
        governorate: loc?.governorate ?? null,
        district: loc?.district ?? null,
        isolation: loc?.isolation ?? null,
        village: loc?.village ?? null,
      };
    })
    .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar') || a.id - b.id);
}

export async function listSurveys(search = '', status: RecordStatus | null = null): Promise<SurveyListItem[]> {
  const db = await openDb();
  const tx = db.transaction(['surveys', 'locations'], 'readonly');
  const [surveys, locations] = await Promise.all([
    getAll<SurveyRow>(tx.objectStore('surveys')),
    getAll<LocationRow>(tx.objectStore('locations')),
  ]);
  const locMap = new Map(locations.map((l) => [l.id, l]));
  const q = search.trim();
  return surveys
    .filter((s) => status == null || s.status === status)
    .map((s) => {
      const loc = s.location_id != null ? locMap.get(s.location_id) : undefined;
      return {
        id: s.id,
        farmer_id: s.farmer_id,
        farmer_name: s.farmer_name,
        farmer_phone: s.farmer_phone,
        status: s.status,
        created_at: s.created_at,
        governorate: loc?.governorate ?? null,
        district: loc?.district ?? null,
        isolation: loc?.isolation ?? null,
        village: loc?.village ?? null,
      };
    })
    .filter((item) => {
      if (!q) return true;
      return (
        String(item.id).includes(q) ||
        cleanStr(item.farmer_name).includes(q) ||
        cleanStr(item.farmer_phone).includes(q) ||
        cleanStr(item.governorate).includes(q) ||
        cleanStr(item.district).includes(q) ||
        cleanStr(item.isolation).includes(q) ||
        cleanStr(item.village).includes(q)
      );
    })
    .sort((a, b) => b.id - a.id);
}

export async function getSurveyDefaults(): Promise<Record<string, string>> {
  const office = await getOfficeSettings();
  return {
    '45': office.default_surveyor ?? '',
    '46': office.default_executive_director ?? '',
  };
}

export async function loadSurveyValues(id: number): Promise<{
  values: Record<string, string>;
  farmerId: number | null;
  status: RecordStatus;
}> {
  const db = await openDb();
  const tx = db.transaction(
    ['surveys', 'locations', 'crops', 'livestock', 'beekeeping', 'fruits', 'challenges'],
    'readonly',
  );
  const survey = (await idbRequest(tx.objectStore('surveys').get(id))) as SurveyRow | undefined;
  if (!survey) throw new Error('الاستمارة غير موجودة');

  const location =
    survey.location_id != null
      ? ((await idbRequest(tx.objectStore('locations').get(survey.location_id))) as LocationRow | undefined)
      : undefined;
  const allCrops = await getAll<CropRow>(tx.objectStore('crops'));
  const crop1 = allCrops.find((c) => c.survey_id === id && c.slot === 1);
  const crop2 = allCrops.find((c) => c.survey_id === id && c.slot === 2);
  const livestock = (await idbRequest(tx.objectStore('livestock').get(id))) as LivestockRow | undefined;
  const beekeeping = (await idbRequest(tx.objectStore('beekeeping').get(id))) as BeekeepingRow | undefined;
  const fruits = (await idbRequest(tx.objectStore('fruits').get(id))) as FruitsRow | undefined;
  const challenges = (await idbRequest(tx.objectStore('challenges').get(id))) as ChallengesRow | undefined;

  const tables: Record<string, Record<string, unknown> | undefined> = {
    surveys: survey as unknown as Record<string, unknown>,
    locations: location as unknown as Record<string, unknown>,
    crops1: crop1 as unknown as Record<string, unknown>,
    crops2: crop2 as unknown as Record<string, unknown>,
    livestock: livestock as unknown as Record<string, unknown>,
    beekeeping: beekeeping as unknown as Record<string, unknown>,
    fruits: fruits as unknown as Record<string, unknown>,
    challenges: challenges as unknown as Record<string, unknown>,
  };

  const values: Record<string, string> = {};
  for (const f of BASE_SURVEY_FIELDS) {
    const [tbl, col] = f.sql.split('.');
    const tableKey = tbl === 'crops' ? `crops${f.group === 1 ? 1 : 2}` : tbl;
    const rawVal = tables[tableKey]?.[col];
    values[f.k] = rawVal == null ? '' : String(rawVal);
  }
  return { values, farmerId: survey.farmer_id, status: survey.status };
}

export async function saveSurvey(
  values: Record<string, string>,
  opts: { id?: number; selectedFarmerId?: number | null; approved: boolean },
): Promise<number> {
  const errors = validateSurvey(values, opts.approved);
  if (Object.keys(errors).length > 0) {
    throw new Error(Object.values(errors)[0]);
  }

  const parsed: Record<string, Record<string, string | number | null>> = {};
  for (const f of BASE_SURVEY_FIELDS) {
    if (f.k === '1') continue;
    const [tbl, col] = f.sql.split('.');
    const tableKey = tbl === 'crops' ? `crops${f.group === 1 ? 1 : 2}` : tbl;
    parsed[tableKey] ??= {};
    parsed[tableKey][col] = parseSurveyField(f, values[f.k] ?? '');
  }

  const db = await openDb();
  const tx = db.transaction(
    ['locations', 'farmers', 'surveys', 'crops', 'livestock', 'beekeeping', 'fruits', 'challenges', 'sequences'],
    'readwrite',
  );

  const previous =
    opts.id != null
      ? ((await idbRequest(tx.objectStore('surveys').get(opts.id))) as SurveyRow | undefined)
      : undefined;
  if (opts.id != null && !previous) throw new Error('الاستمارة غير موجودة');

  const locFields = parsed.locations ?? {};
  const locationId = await ensureLocation(tx, {
    governorate: cleanStr(locFields.governorate),
    district: cleanStr(locFields.district),
    isolation: cleanStr(locFields.isolation),
    village: cleanStr(locFields.village),
  });

  const sFields = parsed.surveys ?? {};
  let farmerId = opts.selectedFarmerId ?? previous?.farmer_id ?? null;
  const farmerStore = tx.objectStore('farmers');
  if (farmerId != null) {
    const existingFarmer = await idbRequest(farmerStore.get(farmerId));
    if (!existingFarmer) throw new Error('سجل المزارع المحدد غير موجود');
  } else if (sFields.farmer_name != null) {
    farmerId = await nextSequence(tx, 'farmers');
    const newFarmer: FarmerRow = {
      id: farmerId,
      full_name: String(sFields.farmer_name),
      phone: nullableStr(sFields.farmer_phone),
      location_id: locationId,
      created_at: utcNowSql(),
    };
    farmerStore.put(newFarmer);
  }

  const surveyId = opts.id ?? (await nextSequence(tx, 'surveys'));
  const surveyRow: SurveyRow = {
    id: surveyId,
    farmer_id: farmerId,
    location_id: locationId,
    farmer_name: nullableStr(sFields.farmer_name),
    farmer_phone: nullableStr(sFields.farmer_phone),
    holding_area: (sFields.holding_area as number | null) ?? null,
    area_unit: nullableStr(sFields.area_unit),
    crops_chains: nullableStr(sFields.crops_chains),
    irrigation_source: nullableStr(sFields.irrigation_source),
    surveyor_name: nullableStr(sFields.surveyor_name),
    executive_director_name: nullableStr(sFields.executive_director_name),
    status: opts.approved ? 'approved' : 'draft',
    created_at: previous?.created_at ?? utcNowSql(),
  };
  tx.objectStore('surveys').put(surveyRow);

  // Clean and rewrite child sections
  const cropsStore = tx.objectStore('crops');
  cropsStore.delete([surveyId, 1]);
  cropsStore.delete([surveyId, 2]);
  for (const slot of [1, 2] as const) {
    const cData = parsed[`crops${slot}`];
    if (cData && Object.values(cData).some((v) => v != null)) {
      const row: CropRow = {
        survey_id: surveyId,
        slot,
        crop_name: nullableStr(cData.crop_name),
        area_previous: (cData.area_previous as number | null) ?? null,
        area_current: (cData.area_current as number | null) ?? null,
        area_unit: nullableStr(cData.area_unit),
        output_previous: (cData.output_previous as number | null) ?? null,
        output_target: (cData.output_target as number | null) ?? null,
        output_unit: nullableStr(cData.output_unit),
      };
      cropsStore.put(row);
    }
  }

  const syncChild = <T extends { survey_id: number }>(
    storeName: 'livestock' | 'beekeeping' | 'fruits' | 'challenges',
    data: Record<string, string | number | null> | undefined,
    buildRow: (d: Record<string, string | number | null>) => T,
  ) => {
    const store = tx.objectStore(storeName);
    store.delete(surveyId);
    if (data && Object.values(data).some((v) => v != null)) {
      store.put(buildRow(data));
    }
  };

  syncChild<LivestockRow>('livestock', parsed.livestock, (d) => ({
    survey_id: surveyId,
    cattle_count: (d.cattle_count as number | null) ?? null,
    sheep_count: (d.sheep_count as number | null) ?? null,
    goat_count: (d.goat_count as number | null) ?? null,
    other_description: nullableStr(d.other_description),
    other_count: (d.other_count as number | null) ?? null,
    unit: nullableStr(d.unit),
  }));

  syncChild<BeekeepingRow>('beekeeping', parsed.beekeeping, (d) => ({
    survey_id: surveyId,
    model_name: nullableStr(d.model_name),
    hive_count: (d.hive_count as number | null) ?? null,
    output_previous: (d.output_previous as number | null) ?? null,
    previous_unit: nullableStr(d.previous_unit),
    output_target: (d.output_target as number | null) ?? null,
    target_unit: nullableStr(d.target_unit),
  }));

  syncChild<FruitsRow>('fruits', parsed.fruits, (d) => ({
    survey_id: surveyId,
    fruit_name: nullableStr(d.fruit_name),
    seedling_count: (d.seedling_count as number | null) ?? null,
    output_annual: (d.output_annual as number | null) ?? null,
    output_target: (d.output_target as number | null) ?? null,
    output_unit: nullableStr(d.output_unit),
  }));

  syncChild<ChallengesRow>('challenges', parsed.challenges, (d) => ({
    survey_id: surveyId,
    agriculture: nullableStr(d.agriculture),
    livestock: nullableStr(d.livestock),
    beekeeping: nullableStr(d.beekeeping),
    fruits: nullableStr(d.fruits),
  }));

  await idbTransactionDone(tx);
  return surveyId;
}

export async function deleteSurveyDraft(id: number): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(['surveys', 'crops', 'livestock', 'beekeeping', 'fruits', 'challenges'], 'readwrite');
  const survey = (await idbRequest(tx.objectStore('surveys').get(id))) as SurveyRow | undefined;
  if (!survey || survey.status !== 'draft') {
    throw new Error('يسمح بحذف المسودات فقط');
  }
  tx.objectStore('surveys').delete(id);
  tx.objectStore('crops').delete([id, 1]);
  tx.objectStore('crops').delete([id, 2]);
  tx.objectStore('livestock').delete(id);
  tx.objectStore('beekeeping').delete(id);
  tx.objectStore('fruits').delete(id);
  tx.objectStore('challenges').delete(id);
  await idbTransactionDone(tx);
}

export async function listReports(search = '', status: RecordStatus | null = null): Promise<ReportListItem[]> {
  const db = await openDb();
  const tx = db.transaction(['technical_reports', 'locations'], 'readonly');
  const [reports, locations] = await Promise.all([
    getAll<TechnicalReportRow>(tx.objectStore('technical_reports')),
    getAll<LocationRow>(tx.objectStore('locations')),
  ]);
  const locMap = new Map(locations.map((l) => [l.id, l]));
  const q = search.trim();
  return reports
    .filter((r) => status == null || r.status === status)
    .map((r) => {
      const loc = r.location_id != null ? locMap.get(r.location_id) : undefined;
      return {
        id: r.id,
        activity_date: r.activity_date,
        display_hijri_date: r.display_hijri_date,
        description: r.description,
        indicator: r.indicator,
        achieved: r.achieved,
        unit: r.unit,
        status: r.status,
        governorate: loc?.governorate ?? null,
        district: loc?.district ?? null,
        isolation: loc?.isolation ?? null,
        village: loc?.village ?? null,
      };
    })
    .filter((item) => {
      if (!q) return true;
      return (
        String(item.id).includes(q) ||
        cleanStr(item.description).includes(q) ||
        cleanStr(item.indicator).includes(q) ||
        cleanStr(item.governorate).includes(q) ||
        cleanStr(item.district).includes(q) ||
        cleanStr(item.activity_date).includes(q)
      );
    })
    .sort((a, b) => (b.activity_date ?? '').localeCompare(a.activity_date ?? '') || b.id - a.id);
}

export async function loadReport(id: number): Promise<ReportFullData> {
  const db = await openDb();
  const tx = db.transaction(['technical_reports', 'locations', 'report_attachments'], 'readonly');
  const report = (await idbRequest(tx.objectStore('technical_reports').get(id))) as TechnicalReportRow | undefined;
  if (!report) throw new Error('التقرير غير موجود');
  const loc =
    report.location_id != null
      ? ((await idbRequest(tx.objectStore('locations').get(report.location_id))) as LocationRow | undefined)
      : undefined;
  const allAttachments = await getAll<ReportAttachmentRow>(tx.objectStore('report_attachments'));
  const images = allAttachments
    .filter((a) => a.report_id === id)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((a) => ({
      name: a.file_name,
      bytes: a.content,
      mime: (a.mime_type === 'image/png' ? 'image/png' : 'image/jpeg') as 'image/jpeg' | 'image/png',
      caption: a.caption ?? '',
    }));

  return {
    id,
    values: {
      ...report,
      governorate: loc?.governorate ?? null,
      district: loc?.district ?? null,
      isolation: loc?.isolation ?? null,
      village: loc?.village ?? null,
    },
    images,
  };
}

export async function saveReport(
  data: TechnicalReportFields,
  images: ReportAttachmentDraft[],
  opts: { id?: number; approved: boolean; beneficiaryIds?: number[] },
): Promise<number> {
  const errors = validateReport(data, opts.approved);
  const firstError = Object.values(errors)[0];
  if (firstError) throw new Error(firstError);
  if (images.length > MAX_ATTACHMENTS) throw new Error('تجاوز الحد الأقصى للصور');
  for (const img of images) {
    if (img.bytes.length > MAX_IMAGE_BYTES || imageMime(img.bytes) == null) {
      throw new Error('اختر صورة JPEG أو PNG بحجم لا يتجاوز 500 كيلوبايت.');
    }
    if (img.caption.length > 500) throw new Error('وصف الصورة طويل');
  }

  const db = await openDb();
  const tx = db.transaction(
    ['locations', 'farmers', 'office_settings', 'technical_reports', 'report_attachments', 'sequences'],
    'readwrite',
  );

  const locationId = await ensureLocation(tx, {
    governorate: cleanStr(data.governorate),
    district: cleanStr(data.district),
    isolation: cleanStr(data.isolation),
    village: cleanStr(data.village),
  });

  const existingReport =
    opts.id != null
      ? ((await idbRequest(tx.objectStore('technical_reports').get(opts.id))) as TechnicalReportRow | undefined)
      : undefined;
  if (opts.id != null && !existingReport) throw new Error('التقرير غير موجود');

  let beneficiariesJson = existingReport?.beneficiaries_json ?? null;
  if (opts.beneficiaryIds !== undefined) {
    const unique = new Set(opts.beneficiaryIds);
    if (unique.size !== opts.beneficiaryIds.length) {
      throw new Error('الحد الأقصى 200 مستفيد دون تكرار');
    }
    const previous = decodeBeneficiaries(existingReport?.beneficiaries_json);
    const resolved = new Map<number, string>();
    const farmerStore = tx.objectStore('farmers');
    for (const fid of opts.beneficiaryIds) {
      if (previous[fid]) {
        resolved.set(fid, previous[fid]);
      } else {
        const farmer = (await idbRequest(farmerStore.get(fid))) as FarmerRow | undefined;
        if (!farmer) throw new Error('أحد سجلات المزارعين غير موجود');
        resolved.set(fid, farmer.full_name);
      }
    }
    beneficiariesJson = encodeBeneficiaries(resolved);
  }

  let headers = {
    left_header: existingReport?.left_header ?? null,
    right_header: existingReport?.right_header ?? null,
    left_logo: existingReport?.left_logo ?? null,
    center_logo: existingReport?.center_logo ?? null,
    right_logo: existingReport?.right_logo ?? null,
  };
  if (opts.id == null) {
    const office = ((await idbRequest(tx.objectStore('office_settings').get(1))) as OfficeSettingsRow | undefined) ??
      DEFAULT_OFFICE_SETTINGS;
    headers = {
      left_header: office.left_header,
      right_header: office.right_header,
      left_logo: office.left_logo,
      center_logo: office.center_logo,
      right_logo: office.right_logo,
    };
  }

  const reportId = opts.id ?? (await nextSequence(tx, 'technical_reports'));
  const row: TechnicalReportRow = {
    id: reportId,
    activity_date: parseReportDate(data.activity_date),
    display_hijri_date: nullableStr(data.display_hijri_date),
    location_id: locationId,
    description: nullableStr(data.description),
    indicator: nullableStr(data.indicator),
    unit: nullableStr(data.unit),
    achieved: parseReportAmount(data.achieved),
    executor: nullableStr(data.executor),
    director_role: nullableStr(data.director_role),
    coordinator_role: nullableStr(data.coordinator_role),
    association_role: nullableStr(data.association_role),
    challenges: nullableStr(data.challenges),
    outcomes: nullableStr(data.outcomes),
    left_header: headers.left_header,
    right_header: headers.right_header,
    left_logo: headers.left_logo,
    center_logo: headers.center_logo,
    right_logo: headers.right_logo,
    status: opts.approved ? 'approved' : 'draft',
    created_at: existingReport?.created_at ?? utcNowSql(),
    beneficiaries_json: beneficiariesJson,
  };
  tx.objectStore('technical_reports').put(row);

  const attachStore = tx.objectStore('report_attachments');
  const existingAttachments = (await getAll<ReportAttachmentRow>(attachStore)).filter((a) => a.report_id === reportId);
  for (const old of existingAttachments) {
    attachStore.delete(old.id);
  }
  for (let i = 0; i < images.length; i++) {
    const attId = await nextSequence(tx, 'report_attachments');
    const att = images[i];
    attachStore.put({
      id: attId,
      report_id: reportId,
      sort_order: i + 1,
      file_name: att.name,
      mime_type: att.mime,
      content: att.bytes,
      caption: nullableStr(att.caption),
    } satisfies ReportAttachmentRow);
  }

  await idbTransactionDone(tx);
  return reportId;
}

export async function deleteReportDraft(id: number): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(['technical_reports', 'report_attachments'], 'readwrite');
  const report = (await idbRequest(tx.objectStore('technical_reports').get(id))) as TechnicalReportRow | undefined;
  if (!report || report.status !== 'draft') {
    throw new Error('يسمح بحذف المسودات فقط');
  }
  tx.objectStore('technical_reports').delete(id);
  const attachStore = tx.objectStore('report_attachments');
  const attachments = (await getAll<ReportAttachmentRow>(attachStore)).filter((a) => a.report_id === id);
  for (const a of attachments) {
    attachStore.delete(a.id);
  }
  await idbTransactionDone(tx);
}

export async function getSurveyRowsForExport(scope: {
  farmerId?: number;
  surveyId?: number;
  periodStart?: string;
  periodEnd?: string;
}): Promise<Array<Record<string, unknown>>> {
  const db = await openDb();
  const tx = db.transaction(
    ['surveys', 'locations', 'crops', 'livestock', 'beekeeping', 'fruits', 'challenges'],
    'readonly',
  );
  const [surveys, locations, crops, livestock, beekeeping, fruits, challenges] = await Promise.all([
    getAll<SurveyRow>(tx.objectStore('surveys')),
    getAll<LocationRow>(tx.objectStore('locations')),
    getAll<CropRow>(tx.objectStore('crops')),
    getAll<LivestockRow>(tx.objectStore('livestock')),
    getAll<BeekeepingRow>(tx.objectStore('beekeeping')),
    getAll<FruitsRow>(tx.objectStore('fruits')),
    getAll<ChallengesRow>(tx.objectStore('challenges')),
  ]);

  const locMap = new Map(locations.map((l) => [l.id, l]));
  const cropMap = new Map<string, CropRow>(crops.map((c) => [`${c.survey_id}:${c.slot}`, c]));
  const liveMap = new Map(livestock.map((r) => [r.survey_id, r]));
  const beeMap = new Map(beekeeping.map((r) => [r.survey_id, r]));
  const fruitMap = new Map(fruits.map((r) => [r.survey_id, r]));
  const chalMap = new Map(challenges.map((r) => [r.survey_id, r]));

  const filtered = surveys.filter((s) => {
    if (scope.farmerId !== undefined) return s.farmer_id === scope.farmerId;
    if (scope.surveyId !== undefined) return s.id === scope.surveyId;
    if (scope.periodStart && scope.periodEnd) {
      const localDay = sqlTimestampToLocalDate(s.created_at);
      return localDay >= scope.periodStart && localDay < scope.periodEnd;
    }
    return false;
  });

  filtered.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'approved' ? -1 : 1;
    return b.created_at.localeCompare(a.created_at) || b.id - a.id;
  });

  return filtered.map((s) => {
    const l = s.location_id != null ? locMap.get(s.location_id) : undefined;
    const c1 = cropMap.get(`${s.id}:1`);
    const c2 = cropMap.get(`${s.id}:2`);
    const a = liveMap.get(s.id);
    const b = beeMap.get(s.id);
    const f = fruitMap.get(s.id);
    const h = chalMap.get(s.id);
    const row: Record<string, unknown> = {
      farmer_id: s.farmer_id,
      status: s.status,
      created_at: s.created_at,
      other_count: a?.other_count ?? null,
    };
    const lookup: Record<string, Record<string, unknown> | undefined> = {
      surveys: s as unknown as Record<string, unknown>,
      locations: l as unknown as Record<string, unknown>,
      crops1: c1 as unknown as Record<string, unknown>,
      crops2: c2 as unknown as Record<string, unknown>,
      livestock: a as unknown as Record<string, unknown>,
      beekeeping: b as unknown as Record<string, unknown>,
      fruits: f as unknown as Record<string, unknown>,
      challenges: h as unknown as Record<string, unknown>,
    };
    for (const field of BASE_SURVEY_FIELDS) {
      if (field.k === 'other_count') continue;
      const [tbl, col] = field.sql.split('.');
      const key = tbl === 'crops' ? `crops${field.group === 1 ? 1 : 2}` : tbl;
      row[`v_${field.k}`] = lookup[key]?.[col] ?? null;
    }
    return row;
  });
}

export async function getMonthlyBeneficiaryRows(periodStart: string, periodEnd: string): Promise<(string | number | null)[][]> {
  const db = await openDb();
  const tx = db.transaction(['technical_reports', 'locations'], 'readonly');
  const [reports, locations] = await Promise.all([
    getAll<TechnicalReportRow>(tx.objectStore('technical_reports')),
    getAll<LocationRow>(tx.objectStore('locations')),
  ]);
  const locMap = new Map(locations.map((l) => [l.id, l]));
  const approvedInMonth = reports
    .filter((r) => r.status === 'approved' && r.activity_date && r.activity_date >= periodStart && r.activity_date < periodEnd)
    .sort((a, b) => (a.activity_date ?? '').localeCompare(b.activity_date ?? '') || a.id - b.id);

  const table: (string | number | null)[][] = [
    ['رقم التقرير', 'تاريخ النشاط', 'المحافظة', 'المديرية', 'العزلة', 'القرية', 'وصف النشاط', 'المؤشر', 'عدد المستفيدين في النشاط (غير قابل للجمع)', 'معرف المزارع', 'اسم المزارع المستفيد'],
  ];
  for (const r of approvedInMonth) {
    const loc = r.location_id != null ? locMap.get(r.location_id) : undefined;
    const names = decodeBeneficiaries(r.beneficiaries_json);
    const entries = Object.entries(names);
    const prefix: (string | number | null)[] = [
      r.id,
      r.activity_date,
      loc?.governorate ?? null,
      loc?.district ?? null,
      loc?.isolation ?? null,
      loc?.village ?? null,
      r.description,
      r.indicator,
      entries.length,
    ];
    if (entries.length === 0) {
      table.push([...prefix, null, null]);
    } else {
      for (const [fid, fname] of entries) {
        table.push([...prefix, Number(fid), fname]);
      }
    }
  }
  return table;
}

export function periodBounds(year: number, month: number): { period: string; start: string; end: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const period = `${String(year).padStart(4, '0')}-${pad(month)}`;
  const next = new Date(year, month, 1); // JS Date month is 0-indexed, so month = next month!
  const start = `${period}-01`;
  const end = `${String(next.getFullYear()).padStart(4, '0')}-${pad(next.getMonth() + 1)}-01`;
  return { period, start, end };
}

export async function loadStatisticsMetadata(): Promise<{
  governorates: string[];
  districtsByGov: Record<string, string[]>;
  indicators: string[];
}> {
  const db = await openDb();
  const tx = db.transaction(['locations', 'technical_reports'], 'readonly');
  const [locations, reports] = await Promise.all([
    getAll<LocationRow>(tx.objectStore('locations')),
    getAll<TechnicalReportRow>(tx.objectStore('technical_reports')),
  ]);
  const govSet = new Set<string>();
  const distMap = new Map<string, Set<string>>();
  for (const l of locations) {
    if (l.governorate) {
      govSet.add(l.governorate);
      if (l.district) {
        let set = distMap.get(l.governorate);
        if (!set) {
          set = new Set();
          distMap.set(l.governorate, set);
        }
        set.add(l.district);
      }
    }
  }
  const indSet = new Set<string>();
  for (const r of reports) {
    if (r.status === 'approved' && r.indicator) indSet.add(r.indicator);
  }
  const sortAr = (arr: Iterable<string>) => Array.from(arr).sort((a, b) => a.localeCompare(b, 'ar'));
  const districtsByGov: Record<string, string[]> = {};
  for (const [gov, set] of distMap.entries()) {
    districtsByGov[gov] = sortAr(set);
  }
  return {
    governorates: sortAr(govSet),
    districtsByGov,
    indicators: sortAr(indSet),
  };
}

export async function loadStatistics(filter: StatisticsFilter): Promise<StatisticsSnapshot> {
  const db = await openDb();
  const tx = db.transaction(
    ['technical_reports', 'locations', 'surveys', 'crops', 'livestock', 'beekeeping', 'fruits', 'challenges'],
    'readonly',
  );
  const [reports, locations, surveys, crops, livestock, beekeeping, fruits, challenges] = await Promise.all([
    getAll<TechnicalReportRow>(tx.objectStore('technical_reports')),
    getAll<LocationRow>(tx.objectStore('locations')),
    getAll<SurveyRow>(tx.objectStore('surveys')),
    getAll<CropRow>(tx.objectStore('crops')),
    getAll<LivestockRow>(tx.objectStore('livestock')),
    getAll<BeekeepingRow>(tx.objectStore('beekeeping')),
    getAll<FruitsRow>(tx.objectStore('fruits')),
    getAll<ChallengesRow>(tx.objectStore('challenges')),
  ]);

  const locMap = new Map(locations.map((l) => [l.id, l]));
  const { start, end } = periodBounds(filter.year, filter.month);

  // 1. Technical reports aggregation
  const reportGroups = new Map<string, StatisticsReportAgg>();
  for (const r of reports) {
    if (r.status !== 'approved' || !r.activity_date || r.activity_date < start || r.activity_date >= end) continue;
    const loc = r.location_id != null ? locMap.get(r.location_id) : undefined;
    if (!loc) continue;
    if (filter.governorate && loc.governorate !== filter.governorate) continue;
    if (filter.district && loc.district !== filter.district) continue;
    if (filter.indicator && r.indicator !== filter.indicator) continue;

    const indicator = r.indicator ?? '';
    const unit = r.unit ?? '';
    const key = [loc.governorate, loc.district, loc.isolation, loc.village, indicator, unit].join('\u0000');
    const existing = reportGroups.get(key) ?? {
      governorate: loc.governorate,
      district: loc.district,
      isolation: loc.isolation,
      village: loc.village,
      indicator,
      unit,
      report_count: 0,
      total: 0,
    };
    existing.report_count += 1;
    existing.total += r.achieved ?? 0;
    reportGroups.set(key, existing);
  }
  const aggReports = Array.from(reportGroups.values()).sort(
    (a, b) =>
      a.governorate.localeCompare(b.governorate, 'ar') ||
      a.district.localeCompare(b.district, 'ar') ||
      a.indicator.localeCompare(b.indicator, 'ar') ||
      a.unit.localeCompare(b.unit, 'ar'),
  );

  // 2. Selected latest approved survey per farmer up to end of selected month (localtime!)
  const latestPerFarmer = new Map<number, SurveyRow>();
  for (const s of surveys) {
    if (s.status !== 'approved' || s.farmer_id == null || s.location_id == null) continue;
    const localDay = sqlTimestampToLocalDate(s.created_at);
    if (localDay >= end) continue;
    const loc = locMap.get(s.location_id);
    if (!loc) continue;
    const cur = latestPerFarmer.get(s.farmer_id);
    if (!cur || s.created_at > cur.created_at || (s.created_at === cur.created_at && s.id > cur.id)) {
      latestPerFarmer.set(s.farmer_id, s);
    }
  }
  // Apply geographic filter AFTER selecting latest per farmer (matches stats_queries.json: WHERE NOT EXISTS(...) AND (p.gov='' OR l.governorate=p.gov))
  const selectedSurveys = Array.from(latestPerFarmer.values()).filter((s) => {
    const loc = locMap.get(s.location_id!)!;
    if (filter.governorate && loc.governorate !== filter.governorate) return false;
    if (filter.district && loc.district !== filter.district) return false;
    return true;
  });

  const holdingCount = selectedSurveys.filter((s) => s.holding_area != null).length;

  // 3. Metrics aggregation
  const metricGroups = new Map<string, { metric: string; category: string; unit: string; total: number; count: number; farmers: Set<number> }>();
  const addMeasure = (metric: string, category: string, unit: string, value: number | null | undefined, farmerId: number) => {
    if (value == null) return;
    const key = `${metric}\u0000${category}\u0000${unit}`;
    let g = metricGroups.get(key);
    if (!g) {
      g = { metric, category, unit, total: 0, count: 0, farmers: new Set() };
      metricGroups.set(key, g);
    }
    g.total += value;
    g.count += 1;
    g.farmers.add(farmerId);
  };

  const cropsBySurvey = new Map<number, CropRow[]>();
  for (const c of crops) {
    const arr = cropsBySurvey.get(c.survey_id) ?? [];
    arr.push(c);
    cropsBySurvey.set(c.survey_id, arr);
  }
  const liveMap = new Map(livestock.map((r) => [r.survey_id, r]));
  const beeMap = new Map(beekeeping.map((r) => [r.survey_id, r]));
  const fruitMap = new Map(fruits.map((r) => [r.survey_id, r]));
  const chalMap = new Map(challenges.map((r) => [r.survey_id, r]));

  const challengeFarmers: Record<string, number> = {
    'الزراعة': 0,
    'الثروة الحيوانية': 0,
    'النحل والعسل': 0,
    'الفواكه': 0,
  };

  for (const s of selectedSurveys) {
    const fid = s.farmer_id!;
    addMeasure('الحيازة الزراعية', 'المساحة الكلية', cleanStr(s.area_unit) || 'غير محدد', s.holding_area, fid);

    for (const c of cropsBySurvey.get(s.id) ?? []) {
      const cat = cleanStr(c.crop_name) || 'غير محدد';
      const areaUnit = cleanStr(c.area_unit) || 'غير محدد';
      const outUnit = cleanStr(c.output_unit) || 'غير محدد';
      addMeasure('مساحة المحصول السابقة', cat, areaUnit, c.area_previous, fid);
      addMeasure('مساحة المحصول الحالية', cat, areaUnit, c.area_current, fid);
      addMeasure('إنتاجية المحصول السابقة', cat, outUnit, c.output_previous, fid);
      addMeasure('إنتاجية المحصول المستهدفة', cat, outUnit, c.output_target, fid);
    }

    const a = liveMap.get(s.id);
    if (a) {
      addMeasure('الثروة الحيوانية', 'الأبقار', 'راس', a.cattle_count, fid);
      addMeasure('الثروة الحيوانية', 'الأغنام', 'راس', a.sheep_count, fid);
      addMeasure('الثروة الحيوانية', 'الماعز', 'راس', a.goat_count, fid);
      addMeasure('الثروة الحيوانية', `أخرى: ${cleanStr(a.other_description) || 'غير محدد'}`, 'راس', a.other_count, fid);
    }

    const b = beeMap.get(s.id);
    if (b) {
      addMeasure('عدد خلايا النحل', 'النحل والعسل', 'خلية', b.hive_count, fid);
      addMeasure('إنتاج العسل السابق', 'النحل والعسل', cleanStr(b.previous_unit) || 'غير محدد', b.output_previous, fid);
      addMeasure('إنتاج العسل المستهدف', 'النحل والعسل', cleanStr(b.target_unit) || 'غير محدد', b.output_target, fid);
    }

    const f = fruitMap.get(s.id);
    if (f) {
      const cat = cleanStr(f.fruit_name) || 'غير محدد';
      const outUnit = cleanStr(f.output_unit) || 'غير محدد';
      addMeasure('عدد الشتلات', cat, 'شتلة', f.seedling_count, fid);
      addMeasure('إنتاج الفواكه السنوي', cat, outUnit, f.output_annual, fid);
      addMeasure('إنتاج الفواكه المستهدف', cat, outUnit, f.output_target, fid);
    }

    const ch = chalMap.get(s.id);
    if (ch) {
      if (cleanStr(ch.agriculture)) challengeFarmers['الزراعة'] += 1;
      if (cleanStr(ch.livestock)) challengeFarmers['الثروة الحيوانية'] += 1;
      if (cleanStr(ch.beekeeping)) challengeFarmers['النحل والعسل'] += 1;
      if (cleanStr(ch.fruits)) challengeFarmers['الفواكه'] += 1;
    }
  }

  const metrics: StatisticsMetricAgg[] = Array.from(metricGroups.values())
    .map((g) => ({
      metric: g.metric,
      category: g.category,
      unit: g.unit,
      total: g.total,
      value_count: g.count,
      farmer_count: g.farmers.size,
    }))
    .sort(
      (a, b) =>
        a.metric.localeCompare(b.metric, 'ar') ||
        a.category.localeCompare(b.category, 'ar') ||
        a.unit.localeCompare(b.unit, 'ar'),
    );

  const aggChallenges: StatisticsChallengeAgg[] = Object.entries(challengeFarmers)
    .filter(([, count]) => count > 0)
    .map(([category, farmer_count]) => ({ category, farmer_count }))
    .sort((a, b) => a.category.localeCompare(b.category, 'ar'));

  return {
    filter,
    reports: aggReports,
    metrics,
    challenges: aggChallenges,
    farmers: selectedSurveys.length,
    holdingCount,
    reportCount: aggReports.reduce((sum, r) => sum + r.report_count, 0),
    generatedAt: new Date(),
  };
}

// --- Full Snapshot & Atomic Restore for .agribak Compatibility ---

export async function exportFullDatabaseSnapshot(): Promise<BackupSnapshot> {
  const db = await openDb();
  const tx = db.transaction([...STORE_NAMES], 'readonly');
  const rawTables = await Promise.all(BACKUP_TABLES.map((name) => getAll<unknown>(tx.objectStore(name))));
  const tables = {} as BackupTablesMap;
  BACKUP_TABLES.forEach((name, idx) => {
    (tables as unknown as Record<string, unknown[]>)[name] = rawTables[idx];
  });

  const seqRows = await getAll<{ name: string; seq: number }>(tx.objectStore('sequences'));
  const sequences: Record<string, number> = {};
  for (const r of seqRows) {
    sequences[r.name] = r.seq;
  }
  for (const t of SEQUENCE_TABLES) {
    let maxId = sequences[t] ?? 0;
    for (const r of tables[t] as Array<{ id?: unknown }>) {
      if (typeof r.id === 'number' && r.id > maxId) maxId = r.id;
    }
    if (maxId > 0) sequences[t] = maxId;
  }

  return {
    createdAt: new Date().toISOString(),
    tables,
    sequences,
  };
}

export async function restoreDatabaseSnapshot(snapshot: BackupSnapshot): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([...STORE_NAMES], 'readwrite');

  // Preserve high-water marks of sequences just like BackupRepository.restore
  const prevSeqRows = await getAll<{ name: string; seq: number }>(tx.objectStore('sequences'));
  const prevSeq: Record<string, number> = {};
  for (const r of prevSeqRows) prevSeq[r.name] = r.seq;

  for (const table of BACKUP_TABLES) {
    const store = tx.objectStore(table);
    store.clear();
    for (const row of snapshot.tables[table]) {
      store.put(row);
    }
  }

  const seqStore = tx.objectStore('sequences');
  seqStore.clear();
  for (const name of SEQUENCE_TABLES) {
    const target = Math.max(snapshot.sequences[name] ?? 0, prevSeq[name] ?? 0);
    seqStore.put({ name, seq: target });
  }

  await idbTransactionDone(tx);
}

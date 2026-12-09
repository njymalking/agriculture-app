export type RecordStatus = 'draft' | 'approved';

export interface SurveyFieldSpec {
  k: string;
  label: string;
  group: number;
  typ: 'text' | 'number';
  integer: boolean;
  options: string[] | null;
  other: boolean;
  sql: string;
  source: string;
}

export interface ReportFieldSpec {
  key: keyof TechnicalReportFields;
  label: string;
  type: 'date' | 'text' | 'textarea' | 'number';
}

export interface LocationRow {
  id: number;
  governorate: string;
  district: string;
  isolation: string;
  village: string;
}

export interface FarmerRow {
  id: number;
  full_name: string;
  phone: string | null;
  location_id: number | null;
  created_at: string;
}

export interface FarmerSummary extends FarmerRow {
  governorate: string | null;
  district: string | null;
  isolation: string | null;
  village: string | null;
}

export interface SurveyRow {
  id: number;
  farmer_id: number | null;
  location_id: number | null;
  farmer_name: string | null;
  farmer_phone: string | null;
  holding_area: number | null;
  area_unit: string | null;
  crops_chains: string | null;
  irrigation_source: string | null;
  surveyor_name: string | null;
  executive_director_name: string | null;
  status: RecordStatus;
  created_at: string;
}

export interface CropRow {
  survey_id: number;
  slot: 1 | 2;
  crop_name: string | null;
  area_previous: number | null;
  area_current: number | null;
  area_unit: string | null;
  output_previous: number | null;
  output_target: number | null;
  output_unit: string | null;
}

export interface LivestockRow {
  survey_id: number;
  cattle_count: number | null;
  sheep_count: number | null;
  goat_count: number | null;
  other_description: string | null;
  other_count: number | null;
  unit: string | null;
}

export interface BeekeepingRow {
  survey_id: number;
  model_name: string | null;
  hive_count: number | null;
  output_previous: number | null;
  previous_unit: string | null;
  output_target: number | null;
  target_unit: string | null;
}

export interface FruitsRow {
  survey_id: number;
  fruit_name: string | null;
  seedling_count: number | null;
  output_annual: number | null;
  output_target: number | null;
  output_unit: string | null;
}

export interface ChallengesRow {
  survey_id: number;
  agriculture: string | null;
  livestock: string | null;
  beekeeping: string | null;
  fruits: string | null;
}

export interface SurveyListItem {
  id: number;
  farmer_id: number | null;
  farmer_name: string | null;
  farmer_phone: string | null;
  status: RecordStatus;
  created_at: string;
  governorate: string | null;
  district: string | null;
  isolation: string | null;
  village: string | null;
}

export interface OfficeSettingsRow {
  id: 1;
  left_header: string | null;
  right_header: string | null;
  left_logo: Uint8Array | null;
  center_logo: Uint8Array | null;
  right_logo: Uint8Array | null;
  default_surveyor: string | null;
  default_executive_director: string | null;
}

export interface TechnicalReportFields {
  activity_date: string;
  display_hijri_date: string;
  governorate: string;
  district: string;
  isolation: string;
  village: string;
  description: string;
  indicator: string;
  unit: string;
  achieved: string;
  executor: string;
  director_role: string;
  coordinator_role: string;
  association_role: string;
  challenges: string;
  outcomes: string;
}

export interface TechnicalReportRow {
  id: number;
  activity_date: string | null;
  display_hijri_date: string | null;
  location_id: number | null;
  description: string | null;
  indicator: string | null;
  unit: string | null;
  achieved: number | null;
  executor: string | null;
  director_role: string | null;
  coordinator_role: string | null;
  association_role: string | null;
  challenges: string | null;
  outcomes: string | null;
  left_header: string | null;
  right_header: string | null;
  left_logo: Uint8Array | null;
  center_logo: Uint8Array | null;
  right_logo: Uint8Array | null;
  status: RecordStatus;
  created_at: string;
  beneficiaries_json: string | null;
}

export interface ReportAttachmentRow {
  id: number;
  report_id: number;
  sort_order: number;
  file_name: string;
  mime_type: string;
  content: Uint8Array;
  caption: string | null;
}

export interface ReportAttachmentDraft {
  name: string;
  bytes: Uint8Array;
  mime: 'image/jpeg' | 'image/png';
  caption: string;
}

export interface ReportFullData {
  id: number;
  values: TechnicalReportRow & {
    governorate?: string | null;
    district?: string | null;
    isolation?: string | null;
    village?: string | null;
  };
  images: ReportAttachmentDraft[];
}

export interface ReportListItem {
  id: number;
  activity_date: string | null;
  display_hijri_date: string | null;
  description: string | null;
  indicator: string | null;
  achieved: number | null;
  unit: string | null;
  status: RecordStatus;
  governorate: string | null;
  district: string | null;
  isolation: string | null;
  village: string | null;
}

export interface StatisticsFilter {
  year: number;
  month: number;
  governorate: string;
  district: string;
  indicator: string;
}

export interface StatisticsReportAgg {
  governorate: string;
  district: string;
  isolation: string;
  village: string;
  indicator: string;
  unit: string;
  report_count: number;
  total: number;
}

export interface StatisticsMetricAgg {
  metric: string;
  category: string;
  unit: string;
  total: number;
  value_count: number;
  farmer_count: number;
}

export interface StatisticsChallengeAgg {
  category: string;
  farmer_count: number;
}

export interface StatisticsSnapshot {
  filter: StatisticsFilter;
  reports: StatisticsReportAgg[];
  metrics: StatisticsMetricAgg[];
  challenges: StatisticsChallengeAgg[];
  farmers: number;
  holdingCount: number;
  reportCount: number;
  generatedAt: Date;
}

export interface DashboardCounts {
  farmers: number;
  approvedSurveys: number;
  draftSurveys: number;
  approvedReports: number;
  draftReports: number;
}

export type BackupTablesMap = {
  locations: LocationRow[];
  farmers: FarmerRow[];
  lookup_values: Array<{ category: string; label: string; active: number }>;
  surveys: SurveyRow[];
  crops: CropRow[];
  livestock: LivestockRow[];
  beekeeping: BeekeepingRow[];
  fruits: FruitsRow[];
  challenges: ChallengesRow[];
  office_settings: OfficeSettingsRow[];
  technical_reports: TechnicalReportRow[];
  report_attachments: ReportAttachmentRow[];
  monthly_reports: Array<{ id: number; month: string; notes: string | null; created_at: string }>;
};

export interface BackupSnapshot {
  createdAt: string;
  tables: BackupTablesMap;
  sequences: Record<string, number>;
}

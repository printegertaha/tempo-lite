import { getDefaultTimezone, parseLocalDateTimeToUtc } from "@/lib/dates";
import { PRAYER_NAMES_ARABIC, type PrayerKey } from "@/lib/validations/prayer";

export const PRAYER_ORDER: readonly PrayerKey[] = [
  "fajr",
  "dhuhr",
  "asr",
  "maghrib",
  "isha",
] as const;

export const PRAYER_LEAD_MINUTES = 15;

export interface PrayerScheduleEntry {
  name: string;
  scheduledTime: string; // "HH:MM"
}

export type PrayerScheduleMap = Record<PrayerKey, PrayerScheduleEntry>;

export type PrayerOutcomeStatus = "prayed" | "missed" | "pending";

export interface EvaluatedPrayerItem {
  prayerKey: PrayerKey;
  nameArabic: string;
  scheduledTime: string;
  scheduledMinutes: number;
  hasEntered: boolean;
  isApproaching: boolean;
  minutesUntil: number;
  status: PrayerOutcomeStatus;
  record?: any;
}

export interface EvaluatedPrayersSummary {
  currentMinutes: number;
  eligiblePrayers: EvaluatedPrayerItem[];
  pendingPrayers: EvaluatedPrayerItem[];
  completedCount: number;
  missedCount: number;
  eligibleCount: number;
  nextUpcomingPrayer: {
    prayerKey: PrayerKey;
    nameArabic: string;
    scheduledTime: string;
    minutesUntil: number;
  } | null;
}

export const FALLBACK_PRAYER_SCHEDULE: PrayerScheduleMap = {
  fajr: { name: PRAYER_NAMES_ARABIC.fajr, scheduledTime: "04:52" },
  dhuhr: { name: PRAYER_NAMES_ARABIC.dhuhr, scheduledTime: "11:48" },
  asr: { name: PRAYER_NAMES_ARABIC.asr, scheduledTime: "14:52" },
  maghrib: { name: PRAYER_NAMES_ARABIC.maghrib, scheduledTime: "17:10" },
  isha: { name: PRAYER_NAMES_ARABIC.isha, scheduledTime: "18:28" },
};

export function isPrayerMissed(rec: any): boolean {
  return Boolean(rec && !rec.isCompleted && rec.location === "missed");
}

export function isPrayerDecided(rec: any): boolean {
  return Boolean(rec && (rec.isCompleted || isPrayerMissed(rec)));
}

export function getPrayerStatus(rec: any): PrayerOutcomeStatus {
  if (rec?.isCompleted) return "prayed";
  if (isPrayerMissed(rec)) return "missed";
  return "pending";
}

export function parseHHMMToMinutes(timeStr?: string | null): number | null {
  if (!timeStr || typeof timeStr !== "string") return null;
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

export function getSecondsUntilPrayerAdhan(params: {
  dateStr: string;
  scheduledTime?: string | null;
  timezone?: string;
  nowMs?: number;
}): number {
  const {
    dateStr,
    scheduledTime,
    timezone = getDefaultTimezone(),
    nowMs = Date.now(),
  } = params;
  if (
    !dateStr ||
    parseHHMMToMinutes(scheduledTime) === null ||
    !Number.isFinite(nowMs) ||
    nowMs <= 0
  ) {
    return 0;
  }
  const targetUtc = parseLocalDateTimeToUtc(
    dateStr,
    String(scheduledTime).trim(),
    timezone,
  );
  const diffSeconds = Math.ceil((targetUtc.getTime() - nowMs) / 1000);
  return diffSeconds > 0 ? diffSeconds : 0;
}

export function formatAdhanCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function getCurrentLocalMinutes(
  now: Date = new Date(),
  timezone: string = getDefaultTimezone(),
): number {
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const map: Record<string, number> = {};
    for (const part of parts) {
      if (part.type !== "literal") {
        map[part.type] = Number(part.value);
      }
    }
    const rawHour = Number.isFinite(map.hour) ? map.hour : now.getHours();
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number.isFinite(map.minute) ? map.minute : now.getMinutes();
    return Math.max(0, Math.min(1439, hour * 60 + minute));
  } catch {
    return now.getHours() * 60 + now.getMinutes();
  }
}

function formatMinutesToHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// Curated coordinates for countries & governorates
const COUNTRY_COORDS: Record<string, { lat: number; lng: number }> = {
  EG: { lat: 30.0444, lng: 31.2357 },
  SA: { lat: 24.7136, lng: 46.6753 },
  AE: { lat: 25.2048, lng: 55.2708 },
  QA: { lat: 25.2854, lng: 51.531 },
  KW: { lat: 29.3759, lng: 47.9774 },
  BH: { lat: 26.2285, lng: 50.586 },
  OM: { lat: 23.588, lng: 58.3829 },
  JO: { lat: 31.9454, lng: 35.9284 },
  PS: { lat: 31.7683, lng: 35.2137 },
  LB: { lat: 33.8938, lng: 35.5018 },
  IQ: { lat: 33.3152, lng: 44.3661 },
  MA: { lat: 33.9716, lng: -6.8498 },
  DZ: { lat: 36.7538, lng: 3.0588 },
  TN: { lat: 36.8065, lng: 10.1815 },
  LY: { lat: 32.8872, lng: 13.1913 },
  SD: { lat: 15.5007, lng: 32.5599 },
  SY: { lat: 33.5138, lng: 36.2765 },
  YE: { lat: 15.3694, lng: 44.191 },
  TR: { lat: 41.0082, lng: 28.9784 },
  GB: { lat: 51.5072, lng: -0.1276 },
  DE: { lat: 52.52, lng: 13.405 },
  FR: { lat: 48.8566, lng: 2.3522 },
  ES: { lat: 40.4168, lng: -3.7038 },
  IT: { lat: 41.9028, lng: 12.4964 },
  NL: { lat: 52.3676, lng: 4.9041 },
  CH: { lat: 47.3769, lng: 8.5417 },
  US: { lat: 40.7128, lng: -74.006 },
  CA: { lat: 43.6532, lng: -79.3832 },
  AU: { lat: -33.8688, lng: 151.2093 },
  MY: { lat: 3.139, lng: 101.6869 },
  ID: { lat: -6.2088, lng: 106.8456 },
  PK: { lat: 33.6844, lng: 73.0479 },
};

const GOVERNORATE_COORDS: Array<{
  country?: string;
  keywords: string[];
  lat: number;
  lng: number;
}> = [
  // Egypt governorates
  { country: "EG", keywords: ["القاهرة", "cairo"], lat: 30.0444, lng: 31.2357 },
  { country: "EG", keywords: ["الجيزة", "giza"], lat: 30.0131, lng: 31.2089 },
  { country: "EG", keywords: ["الإسكندرية", "الاسكندرية", "alexandria"], lat: 31.2001, lng: 29.9187 },
  { country: "EG", keywords: ["المنوفية", "monufia"], lat: 30.5972, lng: 30.9876 },
  { country: "EG", keywords: ["الشرقية", "sharqia"], lat: 30.5765, lng: 31.5041 },
  { country: "EG", keywords: ["القليوبية", "qalyubia"], lat: 30.1792, lng: 31.2156 },
  { country: "EG", keywords: ["الدقهلية", "dakahlia"], lat: 31.0409, lng: 31.3785 },
  { country: "EG", keywords: ["البحيرة", "beheira"], lat: 31.0379, lng: 30.4726 },
  { country: "EG", keywords: ["الغربية", "gharbia"], lat: 30.7865, lng: 31.0004 },
  { country: "EG", keywords: ["كفر الشيخ", "kafr el sheikh"], lat: 31.1107, lng: 30.9388 },
  { country: "EG", keywords: ["دمياط", "damietta"], lat: 31.4175, lng: 31.8144 },
  { country: "EG", keywords: ["بورسعيد", "port said"], lat: 31.2653, lng: 32.3019 },
  { country: "EG", keywords: ["الإسماعيلية", "الاسماعيلية", "ismailia"], lat: 30.5965, lng: 32.2715 },
  { country: "EG", keywords: ["السويس", "suez"], lat: 29.9668, lng: 32.5498 },
  { country: "EG", keywords: ["الفيوم", "faiyum"], lat: 29.3084, lng: 30.8428 },
  { country: "EG", keywords: ["بني سويف", "beni suef"], lat: 29.0661, lng: 31.0994 },
  { country: "EG", keywords: ["المنيا", "minya"], lat: 28.0871, lng: 30.7618 },
  { country: "EG", keywords: ["أسيوط", "اسيوط", "asyut"], lat: 27.1783, lng: 31.1859 },
  { country: "EG", keywords: ["سوهاج", "sohag"], lat: 26.5591, lng: 31.6957 },
  { country: "EG", keywords: ["قنا", "qena"], lat: 26.1551, lng: 32.716 },
  { country: "EG", keywords: ["الأقصر", "الاقصر", "luxor"], lat: 25.6872, lng: 32.6396 },
  { country: "EG", keywords: ["أسوان", "اسوان", "aswan"], lat: 24.0889, lng: 32.8998 },
  { country: "EG", keywords: ["البحر الأحمر", "red sea"], lat: 27.2579, lng: 33.8116 },
  { country: "EG", keywords: ["مطروح", "matrouh"], lat: 31.3543, lng: 27.2373 },
  // Saudi Arabia
  { country: "SA", keywords: ["الرياض", "riyadh"], lat: 24.7136, lng: 46.6753 },
  { country: "SA", keywords: ["مكة", "جدة", "makkah", "jeddah"], lat: 21.3891, lng: 39.8579 },
  { country: "SA", keywords: ["المدينة", "madinah"], lat: 24.5247, lng: 39.5692 },
  { country: "SA", keywords: ["الشرقية", "الدمام", "eastern province", "dammam"], lat: 26.4207, lng: 50.0888 },
  { country: "SA", keywords: ["عسير", "أبها", "asir", "abha"], lat: 18.2164, lng: 42.5053 },
  { country: "SA", keywords: ["تبوك", "tabuk"], lat: 28.3835, lng: 36.5662 },
  { country: "SA", keywords: ["القصيم", "qassim"], lat: 26.326, lng: 43.975 },
  // UAE
  { keywords: ["دبي", "dubai"], lat: 25.2048, lng: 55.2708 },
  { keywords: ["أبوظبي", "ابوظبي", "abu dhabi"], lat: 24.4539, lng: 54.3773 },
  { keywords: ["الشارقة", "sharjah"], lat: 25.3463, lng: 55.4209 },
  // Other major Arab & global cities
  { keywords: ["الدوحة", "doha"], lat: 25.2854, lng: 51.531 },
  { keywords: ["عمّان", "عمان", "amman"], lat: 31.9454, lng: 35.9284 },
  { keywords: ["القدس", "jerusalem"], lat: 31.7683, lng: 35.2137 },
  { keywords: ["غزة", "gaza"], lat: 31.5017, lng: 34.4668 },
  { keywords: ["بيروت", "beirut"], lat: 33.8938, lng: 35.5018 },
  { keywords: ["بغداد", "baghdad"], lat: 33.3152, lng: 44.3661 },
  { keywords: ["الدار البيضاء", "casablanca"], lat: 33.5731, lng: -7.5898 },
  { keywords: ["الرباط", "rabat"], lat: 34.0209, lng: -6.8416 },
  { keywords: ["الجزائر", "algiers"], lat: 36.7538, lng: 3.0588 },
  { keywords: ["تونس", "tunis"], lat: 36.8065, lng: 10.1815 },
  { keywords: ["طرابلس", "tripoli"], lat: 32.8872, lng: 13.1913 },
  { keywords: ["الخرطوم", "khartoum"], lat: 15.5007, lng: 32.5599 },
  { keywords: ["دمشق", "damascus"], lat: 33.5138, lng: 36.2765 },
  { keywords: ["صنعاء", "sanaa"], lat: 15.3694, lng: 44.191 },
  { keywords: ["إسطنبول", "اسطنبول", "istanbul"], lat: 41.0082, lng: 28.9784 },
  { keywords: ["لندن", "london"], lat: 51.5072, lng: -0.1276 },
  { keywords: ["برلين", "berlin"], lat: 52.52, lng: 13.405 },
  { keywords: ["باريس", "paris"], lat: 48.8566, lng: 2.3522 },
  { keywords: ["نيويورك", "new york"], lat: 40.7128, lng: -74.006 },
  { keywords: ["كاليفورنيا", "california"], lat: 34.0522, lng: -118.2437 },
  { keywords: ["تورونتو", "toronto"], lat: 43.6532, lng: -79.3832 },
  { keywords: ["كوالالمبور", "kuala lumpur"], lat: 3.139, lng: 101.6869 },
  { keywords: ["جاكرتا", "jakarta"], lat: -6.2088, lng: 106.8456 },
  { keywords: ["كراتشي", "karachi"], lat: 24.8607, lng: 67.0011 },
];

const TIMEZONE_COORDS: Record<string, { lat: number; lng: number }> = {
  "Africa/Cairo": COUNTRY_COORDS.EG,
  "Asia/Riyadh": COUNTRY_COORDS.SA,
  "Asia/Dubai": COUNTRY_COORDS.AE,
  "Asia/Qatar": COUNTRY_COORDS.QA,
  "Asia/Kuwait": COUNTRY_COORDS.KW,
  "Asia/Bahrain": COUNTRY_COORDS.BH,
  "Asia/Muscat": COUNTRY_COORDS.OM,
  "Asia/Amman": COUNTRY_COORDS.JO,
  "Asia/Hebron": COUNTRY_COORDS.PS,
  "Asia/Gaza": COUNTRY_COORDS.PS,
  "Asia/Beirut": COUNTRY_COORDS.LB,
  "Asia/Baghdad": COUNTRY_COORDS.IQ,
  "Africa/Casablanca": COUNTRY_COORDS.MA,
  "Africa/Algiers": COUNTRY_COORDS.DZ,
  "Africa/Tunis": COUNTRY_COORDS.TN,
  "Africa/Tripoli": COUNTRY_COORDS.LY,
  "Africa/Khartoum": COUNTRY_COORDS.SD,
  "Asia/Damascus": COUNTRY_COORDS.SY,
  "Asia/Aden": COUNTRY_COORDS.YE,
  "Europe/Istanbul": COUNTRY_COORDS.TR,
  "Europe/London": COUNTRY_COORDS.GB,
  "Europe/Berlin": COUNTRY_COORDS.DE,
  "Europe/Paris": COUNTRY_COORDS.FR,
  "America/New_York": COUNTRY_COORDS.US,
  "America/Toronto": COUNTRY_COORDS.CA,
  "Australia/Sydney": COUNTRY_COORDS.AU,
  "Asia/Kuala_Lumpur": COUNTRY_COORDS.MY,
  "Asia/Jakarta": COUNTRY_COORDS.ID,
  "Asia/Karachi": COUNTRY_COORDS.PK,
};

function resolveCoordinates(params: {
  countryCode?: string | null;
  governorate?: string | null;
  timezone?: string;
}): { lat: number; lng: number } {
  const code = String(params.countryCode || "")
    .trim()
    .toUpperCase();
  const govNorm = String(params.governorate || "")
    .trim()
    .toLowerCase();

  if (govNorm) {
    if (code) {
      for (const entry of GOVERNORATE_COORDS) {
        if (
          entry.country === code &&
          entry.keywords.some((kw) => govNorm.includes(kw.toLowerCase()))
        ) {
          return { lat: entry.lat, lng: entry.lng };
        }
      }
    }
    for (const entry of GOVERNORATE_COORDS) {
      if (
        (!entry.country || !code) &&
        entry.keywords.some((kw) => govNorm.includes(kw.toLowerCase()))
      ) {
        return { lat: entry.lat, lng: entry.lng };
      }
    }
  }

  if (code && COUNTRY_COORDS[code]) {
    return COUNTRY_COORDS[code];
  }

  if (params.timezone && TIMEZONE_COORDS[params.timezone]) {
    return TIMEZONE_COORDS[params.timezone];
  }

  return COUNTRY_COORDS.EG;
}

interface MethodParams {
  fajrAngle: number;
  ishaAngle?: number;
  ishaMinutesAfterMaghrib?: number;
}

function resolveMethodParams(prayerCalc?: string | null): MethodParams {
  const norm = String(prayerCalc || "").trim();
  if (norm.includes("أم القرى")) {
    return { fajrAngle: 18.5, ishaMinutesAfterMaghrib: 90 };
  }
  if (norm.includes("رابطة العالم الإسلامي")) {
    return { fajrAngle: 18, ishaAngle: 17 };
  }
  if (norm.includes("كراتشي")) {
    return { fajrAngle: 18, ishaAngle: 18 };
  }
  if (norm.includes("ISNA") || norm.includes("أمريكا الشمالية")) {
    return { fajrAngle: 15, ishaAngle: 15 };
  }
  if (norm.includes("دبي")) {
    return { fajrAngle: 18.2, ishaAngle: 18.2 };
  }
  // Default: الهيئة المصرية العامة للمساحة
  return { fajrAngle: 19.5, ishaAngle: 17.5 };
}

function toJulianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    B -
    1524.5
  );
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function fixAngle(deg: number): number {
  const a = deg - 360 * Math.floor(deg / 360);
  return a < 0 ? a + 360 : a;
}

function fixHour(hr: number): number {
  const h = hr - 24 * Math.floor(hr / 24);
  return h < 0 ? h + 24 : h;
}

function sunPosition(jd: number): { decl: number; eqTime: number } {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(
    q + 1.915 * Math.sin(g * DEG2RAD) + 0.02 * Math.sin(2 * g * DEG2RAD),
  );
  const e = 23.439 - 0.00000036 * D;
  const RA =
    Math.atan2(
      Math.cos(e * DEG2RAD) * Math.sin(L * DEG2RAD),
      Math.cos(L * DEG2RAD),
    ) *
    RAD2DEG /
    15;
  const decl =
    Math.asin(Math.sin(e * DEG2RAD) * Math.sin(L * DEG2RAD)) * RAD2DEG;
  const eqTime = q / 15 - fixHour(RA);
  return { decl, eqTime };
}

function computeTimezoneOffsetHours(dateStr: string, timezone: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return 2;
  const noonLocalAsUtcMs = Date.UTC(y, m - 1, d, 12, 0, 0, 0);
  const actualUtcDate = parseLocalDateTimeToUtc(dateStr, "12:00", timezone);
  return (noonLocalAsUtcMs - actualUtcDate.getTime()) / 3_600_000;
}

function computeSunAngleHourOffset(
  lat: number,
  decl: number,
  angleDeg: number,
): number | null {
  const num =
    -Math.sin(angleDeg * DEG2RAD) -
    Math.sin(lat * DEG2RAD) * Math.sin(decl * DEG2RAD);
  const den = Math.cos(lat * DEG2RAD) * Math.cos(decl * DEG2RAD);
  if (den === 0) return null;
  const cosH = num / den;
  if (cosH < -1 || cosH > 1) return null;
  return (Math.acos(cosH) * RAD2DEG) / 15;
}

function computeAsrHourOffset(
  lat: number,
  decl: number,
  shadowFactor: number,
): number | null {
  const altAngleRad = Math.atan(
    1 / (shadowFactor + Math.tan(Math.abs(lat - decl) * DEG2RAD)),
  );
  const num =
    Math.sin(altAngleRad) -
    Math.sin(lat * DEG2RAD) * Math.sin(decl * DEG2RAD);
  const den = Math.cos(lat * DEG2RAD) * Math.cos(decl * DEG2RAD);
  if (den === 0) return null;
  const cosH = num / den;
  if (cosH < -1 || cosH > 1) return null;
  return (Math.acos(cosH) * RAD2DEG) / 15;
}

/**
 * Pure offline solar calculation for the 5 daily prayers based on date, timezone,
 * country/governorate coordinates, calculation method, and Asr jurisprudence method.
 */
export function calculatePrayerScheduleForDate(params: {
  dateStr: string;
  timezone?: string;
  countryCode?: string | null;
  governorate?: string | null;
  prayerCalc?: string | null;
  asrMethod?: string | null;
}): PrayerScheduleMap {
  const timezone = params.timezone || getDefaultTimezone();
  const [year, month, day] = String(params.dateStr || "")
    .split("-")
    .map(Number);

  if (!year || !month || !day) {
    return { ...FALLBACK_PRAYER_SCHEDULE };
  }

  const { lat, lng } = resolveCoordinates({
    countryCode: params.countryCode,
    governorate: params.governorate,
    timezone,
  });
  const method = resolveMethodParams(params.prayerCalc);
  const asrFactor = params.asrMethod === "hanafi" ? 2 : 1;
  const tzOffsetHours = computeTimezoneOffsetHours(params.dateStr, timezone);

  // Iterative two-pass refinement at local solar noon for accuracy
  const baseJd = toJulianDate(year, month, day) - lng / (15 * 24);
  const sunNoon = sunPosition(baseJd + 0.5);
  const dhuhrHours = fixHour(12 + tzOffsetHours - lng / 15 - sunNoon.eqTime);

  const sunFajr = sunPosition(baseJd + 5 / 24);
  const fajrOffset = computeSunAngleHourOffset(
    lat,
    sunFajr.decl,
    method.fajrAngle,
  );
  const fajrNoon = fixHour(12 + tzOffsetHours - lng / 15 - sunFajr.eqTime);
  const fajrHours = fajrOffset !== null ? fajrNoon - fajrOffset : NaN;

  const sunAsr = sunPosition(baseJd + 15 / 24);
  const asrOffset = computeAsrHourOffset(lat, sunAsr.decl, asrFactor);
  const asrNoon = fixHour(12 + tzOffsetHours - lng / 15 - sunAsr.eqTime);
  const asrHours = asrOffset !== null ? asrNoon + asrOffset : NaN;

  const sunMaghrib = sunPosition(baseJd + 18 / 24);
  const maghribOffset = computeSunAngleHourOffset(lat, sunMaghrib.decl, 0.833);
  const maghribNoon = fixHour(
    12 + tzOffsetHours - lng / 15 - sunMaghrib.eqTime,
  );
  const maghribHours =
    maghribOffset !== null ? maghribNoon + maghribOffset : NaN;

  let ishaHours = NaN;
  if (method.ishaMinutesAfterMaghrib) {
    ishaHours = Number.isFinite(maghribHours)
      ? maghribHours + method.ishaMinutesAfterMaghrib / 60
      : NaN;
  } else if (method.ishaAngle) {
    const sunIsha = sunPosition(baseJd + 19.5 / 24);
    const ishaOffset = computeSunAngleHourOffset(
      lat,
      sunIsha.decl,
      method.ishaAngle,
    );
    const ishaNoon = fixHour(12 + tzOffsetHours - lng / 15 - sunIsha.eqTime);
    ishaHours = ishaOffset !== null ? ishaNoon + ishaOffset : NaN;
  }

  const formatOrFallback = (hours: number, key: PrayerKey): string => {
    if (!Number.isFinite(hours)) {
      return FALLBACK_PRAYER_SCHEDULE[key].scheduledTime;
    }
    return formatMinutesToHHMM(hours * 60);
  };

  return {
    fajr: {
      name: PRAYER_NAMES_ARABIC.fajr,
      scheduledTime: formatOrFallback(fajrHours, "fajr"),
    },
    dhuhr: {
      name: PRAYER_NAMES_ARABIC.dhuhr,
      scheduledTime: formatOrFallback(dhuhrHours, "dhuhr"),
    },
    asr: {
      name: PRAYER_NAMES_ARABIC.asr,
      scheduledTime: formatOrFallback(asrHours, "asr"),
    },
    maghrib: {
      name: PRAYER_NAMES_ARABIC.maghrib,
      scheduledTime: formatOrFallback(maghribHours, "maghrib"),
    },
    isha: {
      name: PRAYER_NAMES_ARABIC.isha,
      scheduledTime: formatOrFallback(ishaHours, "isha"),
    },
  };
}

function isValidPrayerScheduleMap(raw: any): boolean {
  if (!raw || typeof raw !== "object") return false;
  return PRAYER_ORDER.every((k) => {
    const entry = raw[k];
    const time = typeof entry === "string" ? entry : entry?.scheduledTime;
    return parseHHMMToMinutes(time) !== null;
  });
}

function normalizePrayerScheduleMap(
  raw: any,
  fallback: PrayerScheduleMap = FALLBACK_PRAYER_SCHEDULE,
): PrayerScheduleMap {
  const result = {} as PrayerScheduleMap;
  for (const key of PRAYER_ORDER) {
    const entry = raw?.[key];
    const rawTime = typeof entry === "string" ? entry : entry?.scheduledTime;
    const valid = parseHHMMToMinutes(rawTime) !== null;
    result[key] = {
      name: entry?.name || PRAYER_NAMES_ARABIC[key],
      scheduledTime: valid
        ? String(rawTime).trim().padStart(5, "0")
        : fallback[key].scheduledTime,
    };
  }
  return result;
}

export function resolvePrayerScheduleForDate(params: {
  dateStr: string;
  timezone?: string;
  userPreferences?: {
    countryCode?: string | null;
    governorate?: string | null;
    prayerCalc?: string | null;
    asrMethod?: string | null;
    customPrayerSchedule?: any;
  } | null;
  fallbackSchedule?: any;
}): { schedule: PrayerScheduleMap; isCustom: boolean } {
  const calculated = calculatePrayerScheduleForDate({
    dateStr: params.dateStr,
    timezone: params.timezone,
    countryCode: params.userPreferences?.countryCode,
    governorate: params.userPreferences?.governorate,
    prayerCalc: params.userPreferences?.prayerCalc,
    asrMethod: params.userPreferences?.asrMethod,
  });

  if (isValidPrayerScheduleMap(params.userPreferences?.customPrayerSchedule)) {
    return {
      schedule: normalizePrayerScheduleMap(
        params.userPreferences?.customPrayerSchedule,
        calculated,
      ),
      isCustom: true,
    };
  }

  if (isValidPrayerScheduleMap(params.fallbackSchedule)) {
    return {
      schedule: normalizePrayerScheduleMap(params.fallbackSchedule, calculated),
      isCustom: false,
    };
  }

  return { schedule: calculated, isCustom: false };
}

/**
 * Evaluate which prayers are eligible/visible on the Home screen at the current
 * local time: a prayer enters visibility at `scheduledMinutes - leadMinutes`
 * (default 15 minutes before adhan) and stays visible for the rest of the day
 * until decided (`isCompleted: true` or `location: "missed"`).
 */
export function evaluateVisiblePrayersForTime(params: {
  dateStr: string;
  now?: Date;
  nowMinutesOverride?: number;
  timezone?: string;
  schedule: PrayerScheduleMap;
  records?: any[];
  leadMinutes?: number;
}): EvaluatedPrayersSummary {
  const timezone = params.timezone || getDefaultTimezone();
  const leadMinutes =
    typeof params.leadMinutes === "number" && params.leadMinutes >= 0
      ? params.leadMinutes
      : PRAYER_LEAD_MINUTES;
  const currentMinutes =
    typeof params.nowMinutesOverride === "number"
      ? Math.max(0, Math.min(1439, Math.floor(params.nowMinutesOverride)))
      : getCurrentLocalMinutes(params.now || new Date(), timezone);

  const byKey = new Map<string, any>();
  for (const r of params.records || []) {
    if (r?.prayerKey) byKey.set(r.prayerKey, r);
  }

  const eligiblePrayers: EvaluatedPrayerItem[] = [];
  const pendingPrayers: EvaluatedPrayerItem[] = [];
  let completedCount = 0;
  let missedCount = 0;
  let nextUpcomingPrayer: EvaluatedPrayersSummary["nextUpcomingPrayer"] = null;

  for (const key of PRAYER_ORDER) {
    const schedEntry =
      params.schedule?.[key] || FALLBACK_PRAYER_SCHEDULE[key];
    const scheduledTime =
      parseHHMMToMinutes(schedEntry?.scheduledTime) !== null
        ? schedEntry.scheduledTime
        : FALLBACK_PRAYER_SCHEDULE[key].scheduledTime;
    const scheduledMinutes =
      parseHHMMToMinutes(scheduledTime) ??
      parseHHMMToMinutes(FALLBACK_PRAYER_SCHEDULE[key].scheduledTime) ??
      0;

    const rec = byKey.get(key);
    const status = getPrayerStatus(rec);
    const entryThreshold = scheduledMinutes - leadMinutes;
    const isEligible = currentMinutes >= entryThreshold;
    const hasEntered = currentMinutes >= scheduledMinutes;
    const isApproaching = isEligible && !hasEntered;
    const minutesUntil = scheduledMinutes - currentMinutes;

    if (!isEligible) {
      if (!nextUpcomingPrayer) {
        nextUpcomingPrayer = {
          prayerKey: key,
          nameArabic: PRAYER_NAMES_ARABIC[key],
          scheduledTime,
          minutesUntil: Math.max(0, minutesUntil),
        };
      }
      continue;
    }

    const item: EvaluatedPrayerItem = {
      prayerKey: key,
      nameArabic: PRAYER_NAMES_ARABIC[key],
      scheduledTime,
      scheduledMinutes,
      hasEntered,
      isApproaching,
      minutesUntil,
      status,
      record: rec,
    };

    eligiblePrayers.push(item);

    if (status === "prayed") {
      completedCount += 1;
    } else if (status === "missed") {
      missedCount += 1;
    } else {
      pendingPrayers.push(item);
    }
  }

  return {
    currentMinutes,
    eligiblePrayers,
    pendingPrayers,
    completedCount,
    missedCount,
    eligibleCount: eligiblePrayers.length,
    nextUpcomingPrayer,
  };
}

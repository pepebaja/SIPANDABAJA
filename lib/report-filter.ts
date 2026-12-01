/** Filter laporan Rekapitulasi Anggaran dan Realisasi: Program / Kegiatan / Sub Kegiatan / Sumber Dana / PPTK. Murni: tanpa akses database. */
export type ReportFilter = { program: string; kegiatan: string; sub: string; dana: string; pptk: string };
export const EMPTY_REPORT_FILTER: ReportFilter = { program: "", kegiatan: "", sub: "", dana: "", pptk: "" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Nilai khusus PPTK: rekening anggaran yang belum ditetapkan PPTK-nya. */
export const TANPA_PPTK = "kosong";

type Input = Record<string, string | string[] | undefined> | URLSearchParams;
const read = (sp: Input, k: string): string | undefined => {
  if (sp instanceof URLSearchParams) return sp.get(k) ?? undefined;
  const v = sp[k]; return Array.isArray(v) ? v[0] : v;
};

/** Membaca & memvalidasi parameter URL; nilai tidak sah dibuang (dianggap kosong). */
export function parseReportFilter(sp: Input): ReportFilter {
  const id = (v?: string) => (v && UUID.test(v) ? v : "");
  const pptk = read(sp, "pptk");
  return { program: id(read(sp, "program")), kegiatan: id(read(sp, "kegiatan")), sub: id(read(sp, "sub")), dana: id(read(sp, "dana")), pptk: pptk === TANPA_PPTK ? TANPA_PPTK : id(pptk) };
}
/** Parameter URL dari filter (hanya yang terisi). */
export function reportFilterParams(f: ReportFilter): Record<string, string> {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v));
}
export const hasReportFilter = (f: ReportFilter): boolean => Object.keys(reportFilterParams(f)).length > 0;
export const reportFilterQuery = (f: ReportFilter): string => { const q = new URLSearchParams(reportFilterParams(f)).toString(); return q ? `?${q}` : ""; };

/** Baris rekening anggaran minimal yang diperlukan untuk menyaring (id relasi). */
export type FilterableEntry = { pptk_id: string | null; funding_source_id: string | null; subactivity_id: string | null; subactivities?: { activity_id?: string | null; activities?: { program_id?: string | null } | null } | null };
/** Paling spesifik menang untuk Program/Kegiatan/Sub Kegiatan; Sumber Dana dan PPTK ikut menyaring bersamaan (AND). */
export function matchesReportFilter(e: FilterableEntry, f: ReportFilter): boolean {
  if (f.sub) { if (e.subactivity_id !== f.sub) return false; }
  else if (f.kegiatan) { if (e.subactivities?.activity_id !== f.kegiatan) return false; }
  else if (f.program) { if (e.subactivities?.activities?.program_id !== f.program) return false; }
  if (f.dana && e.funding_source_id !== f.dana) return false;
  if (f.pptk) { if (f.pptk === TANPA_PPTK ? e.pptk_id !== null : e.pptk_id !== f.pptk) return false; }
  return true;
}
/** Teks ringkas filter aktif untuk subjudul laporan cetak/Excel. `names` berisi nama tampilan per id. */
export function describeReportFilter(f: ReportFilter, names: { program?: string; kegiatan?: string; sub?: string; dana?: string; pptk?: string }): string[] {
  const out: string[] = [];
  if (f.program) out.push(`Program: ${names.program ?? "-"}`);
  if (f.kegiatan) out.push(`Kegiatan: ${names.kegiatan ?? "-"}`);
  if (f.sub) out.push(`Sub Kegiatan: ${names.sub ?? "-"}`);
  if (f.dana) out.push(`Sumber Dana: ${names.dana ?? "-"}`);
  if (f.pptk) out.push(`PPTK: ${f.pptk === TANPA_PPTK ? "Belum ditetapkan" : (names.pptk ?? "-")}`);
  return out;
}

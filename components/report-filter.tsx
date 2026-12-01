"use client";
import { useState } from "react";
import Link from "next/link";
import { TANPA_PPTK, type ReportFilter } from "@/lib/report-filter";
type Item = { id: string; code: string; name: string }; type Act = Item & { program_id: string }; type Sub = Item & { activity_id: string }; type Off = { id: string; name: string };
const short = (s: string, n = 70) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Filter laporan Rekapitulasi Anggaran dan Realisasi: Program → Kegiatan → Sub Kegiatan, Sumber Dana, PPTK. Dikirim sebagai GET (URL dapat dibagikan). */
export function ReportFilterForm({ slug, programs, activities, subs, funds, officials, value, active }: { slug: string; programs: Item[]; activities: Act[]; subs: Sub[]; funds: Item[]; officials: Off[]; value: ReportFilter; active: boolean }) {
  const [program, setProgram] = useState(value.program), [kegiatan, setKegiatan] = useState(value.kegiatan), [sub, setSub] = useState(value.sub);
  const acts = program ? activities.filter((a) => a.program_id === program) : activities;
  const actIds = new Set(kegiatan ? [kegiatan] : acts.map((a) => a.id));
  const subList = subs.filter((s) => actIds.has(s.activity_id));
  const onProgram = (v: string) => { setProgram(v); setKegiatan(""); setSub(""); };
  const onKegiatan = (v: string) => { setKegiatan(v); setSub(""); const a = activities.find((x) => x.id === v); if (a) setProgram(a.program_id); };
  const onSub = (v: string) => { setSub(v); const s = subs.find((x) => x.id === v), a = s && activities.find((x) => x.id === s.activity_id); if (a) { setKegiatan(a.id); setProgram(a.program_id); } };
  const lbl = "block text-xs font-semibold text-slate-700";
  return (
    <form method="get" action={`/laporan/${slug}`} className="no-print card space-y-3 p-4" aria-label="Filter laporan">
      <div className="grid gap-3 md:grid-cols-3">
        <label className={lbl}>Program
          <select name="program" value={program} onChange={(e) => onProgram(e.target.value)} className="mt-1 w-full"><option value="">Semua program</option>
            {programs.map((p) => <option key={p.id} value={p.id}>{p.code} · {short(p.name)}</option>)}</select></label>
        <label className={lbl}>Kegiatan
          <select name="kegiatan" value={kegiatan} onChange={(e) => onKegiatan(e.target.value)} className="mt-1 w-full"><option value="">Semua kegiatan{program ? " pada program ini" : ""}</option>
            {acts.map((a) => <option key={a.id} value={a.id}>{a.code} · {short(a.name)}</option>)}</select></label>
        <label className={lbl}>Sub kegiatan
          <select name="sub" value={sub} onChange={(e) => onSub(e.target.value)} className="mt-1 w-full"><option value="">Semua sub kegiatan{kegiatan || program ? " pada pilihan ini" : ""}</option>
            {subList.map((s) => <option key={s.id} value={s.id}>{s.code} · {short(s.name)}</option>)}</select></label>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <label className={lbl}>Sumber dana
          <select name="dana" defaultValue={value.dana} className="mt-1 w-full"><option value="">Semua sumber dana</option>
            {funds.map((f) => <option key={f.id} value={f.id}>{f.code} · {short(f.name)}</option>)}</select></label>
        <label className={lbl}>PPTK
          <select name="pptk" defaultValue={value.pptk} className="mt-1 w-full"><option value="">Semua PPTK</option>
            {officials.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}<option value={TANPA_PPTK}>(Belum ditetapkan PPTK)</option></select></label>
      </div>
      <div className="flex flex-wrap items-center gap-2"><button className="btn btn-dark btn-sm">Terapkan filter</button>
        {active && <Link href={`/laporan/${slug}`} className="btn btn-ghost btn-sm">Reset filter</Link>}
        {active && <span className="text-xs text-slate-600">Filter aktif: tabel, total, cetak, dan Excel mengikuti pilihan ini.</span>}</div>
    </form>);
}

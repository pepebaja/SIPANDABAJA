-- Unggah realisasi: kolom uraian disimpan sebagai uraian transaksi, dan dua baris dengan tanggal, rekening, RUP, dan nilai yang sama tetapi uraian
-- berbeda dikenali sebagai dua transaksi (bukan dianggap baris yang sudah tercatat). Baris tanpa tanggal SPM/SP2D tetap diterima (belum diakui).
-- Tidak mengubah data yang ada. Aman dijalankan ulang. Jalankan setelah 20260124 (membutuhkan kolom transactions.description dari 20260122).
create or replace function public.apply_transaction_import(p_job uuid, p_commit boolean, p_skip_errors boolean default false)
returns jsonb language plpgsql as $$
declare j public.import_jobs; r record; c record; nid uuid; claimed uuid[] := '{}'; n_ok int := 0; n_up int := 0; n_ex int := 0;
  rows_ok int[] := '{}'; rows_up int[] := '{}'; rows_ex int[] := '{}'; failed jsonb := '[]'::jsonb; res jsonb; moving boolean; changed boolean;
begin
  select * into j from public.import_jobs where id = p_job for update;
  if not found then raise exception 'Job impor tidak ditemukan'; end if;
  if j.kind <> 'transactions' then raise exception 'Jenis impor tidak sesuai'; end if;
  if j.status <> 'staged' then raise exception 'Job impor sudah diproses'; end if;
  if p_commit and j.error_rows > 0 and not p_skip_errors then raise exception 'Masih ada baris bermasalah; perbaiki file atau pilih terapkan baris valid saja'; end if;
  if jsonb_array_length(j.staged_rows) = 0 then raise exception 'Tidak ada baris valid untuk diterapkan'; end if;

  begin
    for r in select s.*, o.ord from jsonb_array_elements(j.staged_rows) with ordinality as o(x, ord),
        lateral jsonb_to_record(o.x) as s(row int, version_id uuid, entry_id uuid, sub_id uuid, acc_id uuid, fund_id uuid, rup_package_id uuid, rup_code text,
          method_id uuid, transaction_date date, payment_date date, payment_number text, amount numeric, notes text, description text)
        order by s.transaction_date, o.ord loop
      select t.id, t.verification_status as vs, t.payment_date as pdate, t.payment_number as pno, t.procurement_method_id as mid, t.budget_version_id as vid, t.description as descr into c
        from public.transactions t join public.budget_entries e on e.id = t.budget_entry_id left join public.rup_packages rp on rp.id = t.rup_package_id
       where t.transaction_date = r.transaction_date and t.amount = r.amount and e.subactivity_id = r.sub_id and e.account_id = r.acc_id
         and e.funding_source_id is not distinct from r.fund_id and rp.rup_code is not distinct from r.rup_code and t.id <> all (claimed)
         and (t.description is null or r.description is null or t.description = r.description)
       order by (coalesce(t.payment_number, '') = coalesce(r.payment_number, '')) desc, (t.payment_number is null) desc, t.created_at, t.id limit 1;
      if found then
        claimed := claimed || c.id;
        moving := r.payment_date is not null and r.version_id <> c.vid;
        changed := moving or (r.payment_date is not null and r.payment_date is distinct from c.pdate)
                   or (r.payment_number is not null and r.payment_number is distinct from c.pno) or (r.method_id is not null and r.method_id is distinct from c.mid)
                   or (r.description is not null and r.description is distinct from c.descr);
        if not changed then n_ex := n_ex + 1; rows_ex := rows_ex || r.row; continue; end if;
        begin
          update public.transactions set payment_date = coalesce(r.payment_date, payment_date), payment_number = coalesce(r.payment_number, payment_number),
            procurement_method_id = coalesce(r.method_id, procurement_method_id), description = coalesce(r.description, description),
            budget_version_id = case when moving then r.version_id else budget_version_id end,
            budget_entry_id = case when moving then r.entry_id else budget_entry_id end,
            rup_package_id = case when moving then r.rup_package_id else rup_package_id end
          where id = c.id;
          n_up := n_up + 1; rows_up := rows_up || r.row;
        exception when others then failed := failed || jsonb_build_object('row', r.row, 'message', sqlerrm); end;
        continue;
      end if;
      begin
        insert into public.transactions (budget_version_id, budget_entry_id, rup_package_id, procurement_method_id, kind, transaction_date, payment_date, payment_number, amount, notes, description, import_job_id)
        values (r.version_id, r.entry_id, r.rup_package_id, r.method_id, case when r.amount < 0 then 'koreksi' else 'pembayaran' end, r.transaction_date, r.payment_date, r.payment_number, r.amount, r.notes, r.description, j.id)
        returning id into nid;
        claimed := claimed || nid;          -- baris yang baru disisipkan tidak boleh dicocokkan lagi oleh baris identik berikutnya pada file yang sama
        n_ok := n_ok + 1; rows_ok := rows_ok || r.row;
      exception when others then failed := failed || jsonb_build_object('row', r.row, 'message', sqlerrm);
      end;
    end loop;
    res := jsonb_build_object('inserted', n_ok, 'updated', n_up, 'existing', n_ex, 'failed', failed, 'preview', not p_commit,
      'inserted_rows', to_jsonb(rows_ok), 'updated_rows', to_jsonb(rows_up), 'existing_rows', to_jsonb(rows_ex));
    if not p_commit then raise exception using errcode = 'P0900', message = res::text; end if;     -- batalkan semua; hasil dibawa lewat pesan
    if jsonb_array_length(failed) > 0 and not p_skip_errors then
      raise exception 'Ada % baris ditolak penjaga database; tidak ada yang disimpan. Perbaiki file atau pilih terapkan baris valid saja.', jsonb_array_length(failed);
    end if;
  exception when sqlstate 'P0900' then
    return sqlerrm::jsonb;
  end;
  update public.import_jobs set status = 'confirmed', confirmed_by = auth.uid(), confirmed_at = now() where id = p_job;
  return res;
end $$;
revoke all on function public.apply_transaction_import(uuid, boolean, boolean) from public, anon;
grant execute on function public.apply_transaction_import(uuid, boolean, boolean) to authenticated;

-- 0097: three ways a pay run could pay the wrong amount (console audit, 2026-12-31).
--
--   1. Releasing a withheld salary never recorded its advance recovery, nor closed
--      its claims and back-dated revisions, so the same instalment was deducted
--      again the next month. Paying a run and releasing one salary now settle a
--      payslip through the same function, payroll_settle_slip().
--   2. A regular run calculated BEFORE its attendance was locked could be submitted,
--      approved and paid on days that were corrected in between.
--   3. An advance repaid by hand after the run was calculated was recovered again,
--      beyond its balance.
--
-- payroll_run_transition is the 0065 definition with the checks marked 0097 added and
-- its settlement loop moved out. Nothing already paid is changed.

-- What follows from ONE payslip being paid. Internal: called by the two functions
-- below, never by a client.
create or replace function public.payroll_settle_slip(p_slip uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  s record;
  d jsonb;
  v_left numeric;
  v_amount numeric;
begin
  select p.*, r.month into s from public.payslips p join public.pay_runs r on r.id = p.run_id where p.id = p_slip;
  for d in select * from jsonb_array_elements(coalesce(s.data -> 'deductions', '[]'::jsonb)) loop
    if d ->> 'code' = 'LOAN' and d ? 'loanId' then
      select l.amount - coalesce((select sum(v.amount) from public.loan_recoveries v where v.loan_id = l.id), 0)
        into v_left from public.loans l where l.id = (d ->> 'loanId')::uuid for update of l;
      -- A salary withheld for months can meet an advance that was repaid meanwhile:
      -- never more than the balance, and the difference goes in the payroll history.
      v_amount := least((d ->> 'amount')::numeric, greatest(coalesce(v_left, 0), 0));
      if v_amount > 0 then
        insert into public.loan_recoveries (loan_id, run_id, amount, note)
        values ((d ->> 'loanId')::uuid, s.run_id, v_amount, 'Pay run ' || to_char(s.month, 'Mon YYYY'));
      end if;
      if v_amount < (d ->> 'amount')::numeric then
        perform public.payroll_log('loan.over_deducted', s.run_id, s.user_id,
          jsonb_build_object('loan', d ->> 'loanId', 'deducted', (d ->> 'amount')::numeric, 'recorded', v_amount));
      end if;
    end if;
  end loop;
  for d in select * from jsonb_array_elements(coalesce(s.data -> 'reimbursements', '[]'::jsonb)) loop
    if d ? 'claimId' then
      update public.reimbursement_claims set status = 'paid', run_id = s.run_id where id = (d ->> 'claimId')::uuid;
    end if;
  end loop;
  -- Back-dated revisions paid out in this run are done.
  update public.salary_revisions v set arrears_paid = true
   where v.payout_month = s.month and v.effective_from < s.month and v.user_id = s.user_id;
end $$;

revoke all on function public.payroll_settle_slip(uuid) from public, anon, authenticated;

create or replace function public.payroll_run_transition(p_run uuid, p_action text, p_note text default null,
                                                         p_pay_date date default null, p_mode text default null, p_ref text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
  s record;
  v_name text;
begin
  if not public.is_payroll() then
    raise exception 'Only payroll can do that.';
  end if;
  select * into r from public.pay_runs where id = p_run for update;
  if not found then
    raise exception 'That pay run no longer exists.';
  end if;
  -- 0065: a regular run pays the month's attendance, so it goes forward only
  -- once that attendance is locked and can no longer change under it. Off-cycle
  -- runs and settlements are not tied to a month's register. Paying too (24):
  -- an approved run would otherwise be paid after its month was unlocked.
  if p_action in ('submit', 'approve', 'pay') and r.kind = 'regular' and not public.attendance_month_locked(r.month) then
    raise exception 'Lock attendance for % first (Attendance, Register), then submit, approve or pay this pay run.',
      to_char(r.month, 'FMMonth YYYY');
  end if;
  -- 0097: and only if it was calculated on that locked attendance. One worked out
  -- before the lock may rest on days that were corrected in between.
  if p_action in ('submit', 'approve', 'pay') and r.kind = 'regular' and exists (
    select 1 from public.payslips p join public.attendance_months m on m.month = r.month
     where p.run_id = p_run and p.updated_at < m.locked_at
  ) then
    raise exception 'This pay run was calculated before attendance for % was locked. %Calculate it again.',
      to_char(r.month, 'FMMonth YYYY'), case when r.status = 'draft' then '' else 'Recall it and ' end;
  end if;
  -- 0097: an advance repaid by hand after the run was calculated would otherwise be
  -- recovered a second time from this salary.
  if p_action in ('submit', 'approve', 'pay') then
    select coalesce(p.data -> 'employee' ->> 'name', 'someone') into v_name
      from public.payslips p
      cross join lateral jsonb_array_elements(coalesce(p.data -> 'deductions', '[]'::jsonb)) x
      join public.loans l on x ->> 'code' = 'LOAN' and x ? 'loanId' and l.id = (x ->> 'loanId')::uuid
     where p.run_id = p_run and p.status = 'included'
       and (x ->> 'amount')::numeric > l.amount - coalesce((select sum(v.amount) from public.loan_recoveries v where v.loan_id = l.id), 0)
     limit 1;
    if found then
      raise exception 'The advance of % has a smaller balance than this pay run recovers. %Calculate it again.',
        v_name, case when r.status = 'draft' then '' else 'Recall it and ' end;
    end if;
  end if;

  if p_action = 'submit' then
    if r.status <> 'draft' then raise exception 'Only a draft can be submitted.'; end if;
    if not exists (select 1 from public.payslips where run_id = p_run) then
      raise exception 'Calculate the payslips first.';
    end if;
    update public.pay_runs set status = 'pending_approval', submitted_by = auth.uid(), submitted_at = now() where id = p_run;

  elsif p_action = 'approve' then
    if r.status <> 'pending_approval' then raise exception 'Only a submitted pay run can be approved.'; end if;
    -- A second pair of eyes, unless it is the Super Admin.
    if r.submitted_by = auth.uid() and not public.is_super_admin() then
      raise exception 'Someone other than the person who submitted it must approve, or the Super Admin.';
    end if;
    update public.pay_runs set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_run;

  elsif p_action = 'recall' then
    if r.status not in ('pending_approval', 'approved') then raise exception 'Only a submitted or approved run can be recalled.'; end if;
    update public.pay_runs set status = 'draft', approved_by = null, approved_at = null, submitted_by = null, submitted_at = null,
           note = coalesce(nullif(trim(coalesce(p_note, '')), ''), note) where id = p_run;

  elsif p_action = 'pay' then
    if r.status <> 'approved' then raise exception 'Approve the pay run before recording payment.'; end if;
    update public.pay_runs set status = 'paid', paid_by = auth.uid(), paid_at = now(),
           pay_date = coalesce(p_pay_date, pay_date), payment_mode = nullif(trim(coalesce(p_mode, '')), ''),
           payment_ref = nullif(trim(coalesce(p_ref, '')), '') where id = p_run;
    -- Payslips reach their people; loans and claims are settled from them.
    update public.payslips set released_at = now() where run_id = p_run and status = 'included';
    for s in select id from public.payslips where run_id = p_run and status = 'included' loop
      perform public.payroll_settle_slip(s.id);
    end loop;

  elsif p_action = 'cancel' then
    if r.status not in ('draft', 'pending_approval') then raise exception 'A paid or approved run cannot be cancelled.'; end if;
    update public.pay_runs set status = 'cancelled', note = coalesce(nullif(trim(coalesce(p_note, '')), ''), note) where id = p_run;
  else
    raise exception 'Unknown action %.', p_action;
  end if;

  perform public.payroll_log('run.' || p_action, p_run, null,
    jsonb_strip_nulls(jsonb_build_object('note', p_note, 'mode', p_mode, 'ref', p_ref)));
end $$;

create or replace function public.payroll_release_withheld(p_slip uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  s record;
begin
  if not public.is_payroll() then
    raise exception 'Only payroll can release a salary.';
  end if;
  -- Locked, so two people pressing Release cannot settle it twice.
  select p.*, r.status as run_status into s from public.payslips p join public.pay_runs r on r.id = p.run_id where p.id = p_slip for update of p;
  if not found or s.status <> 'withheld' or s.run_status <> 'paid' then
    raise exception 'Only a withheld salary in a paid run can be released.';
  end if;
  update public.payslips set status = 'included', released_at = now() where id = p_slip;
  -- The run's net pay is what was paid: a released salary joins it. Runs saved before
  -- the totals carried withheldPay already counted it.
  update public.pay_runs r
     set totals = r.totals || jsonb_build_object(
       'gross', coalesce((r.totals ->> 'gross')::numeric, 0) + s.gross,
       'deductions', coalesce((r.totals ->> 'deductions')::numeric, 0) + coalesce((s.data ->> 'totalDeductions')::numeric, 0),
       'netPay', coalesce((r.totals ->> 'netPay')::numeric, 0) + s.net_pay,
       'withheld', greatest(coalesce((r.totals ->> 'withheld')::int, 0) - 1, 0),
       'withheldPay', greatest(coalesce((r.totals ->> 'withheldPay')::numeric, 0) - s.net_pay, 0))
   where r.id = s.run_id and r.totals ? 'withheldPay';
  perform public.payroll_settle_slip(p_slip);
  perform public.payroll_log('payslip.release', s.run_id, s.user_id, '{}'::jsonb);
end $$;

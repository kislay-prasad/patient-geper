import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { patients } from "../../services/staff";
import { errorMessage } from "../../services/api-client";
import { useSubmit } from "../../components/hooks";
import { ConfirmDialog, ErrorBanner, Field, PageHeader } from "../../components/ui";
import { formatDate, isValidPastIsoDate, SEX_OPTIONS, sexLabel } from "../../utils/format";

export function RegisterPatient() {
  const nav = useNavigate();
  const [name, setName] = useState(""); const [dob, setDob] = useState(""); const [sex, setSex] = useState("");
  const [errs, setErrs] = useState<{ name?: string; dob?: string; sex?: string }>({});
  const [confirming, setConfirming] = useState(false);
  const [apiErr, setApiErr] = useState<string | null>(null);
  const { busy, run } = useSubmit();

  const validate = () => {
    const e: typeof errs = {};
    if (!name.trim()) e.name = "Enter the patient's full name.";
    if (!dob) e.dob = "Enter the date of birth."; else if (!isValidPastIsoDate(dob)) e.dob = "Enter a real date that is not in the future.";
    if (!sex) e.sex = "Choose a value.";
    setErrs(e); return Object.keys(e).length === 0;
  };
  const submit = (e: FormEvent) => { e.preventDefault(); if (validate()) setConfirming(true); };
  const create = () => void run(async () => {
    setApiErr(null);
    try {
      const { patient_id } = await patients.register({ name: name.trim(), dob, sex });
      nav(`/hospital/patients/${patient_id}`, { replace: true, state: { justRegistered: true } });
    } catch (e) {
      setApiErr(errorMessage(e, "Only users with the Orderer role can register patients."));
    }
  });

  return (
    <>
      <PageHeader title="Register patient" subtitle="The organisation is set by the server from your session." />
      <form className="card form-narrow" onSubmit={submit} noValidate>
        {apiErr && !confirming && <ErrorBanner message={apiErr} />}
        <Field label="Full name" htmlFor="name" error={errs.name}><input id="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errs.name} autoComplete="off" /></Field>
        <Field label="Date of birth" htmlFor="dob" error={errs.dob} hint="Format: YYYY-MM-DD"><input id="dob" type="date" max={new Date().toISOString().slice(0, 10)} value={dob} onChange={(e) => setDob(e.target.value)} aria-invalid={!!errs.dob} /></Field>
        <Field label="Sex" htmlFor="sex" error={errs.sex}>
          <select id="sex" value={sex} onChange={(e) => setSex(e.target.value)} aria-invalid={!!errs.sex}>
            <option value="">Select…</option>{SEX_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Field>
        <button className="btn btn-primary" type="submit">Review and register</button>
      </form>
      {confirming && (
        <ConfirmDialog title="Register this patient?" confirmLabel="Register patient" busy={busy} error={apiErr}
          onConfirm={create} onCancel={() => { setConfirming(false); setApiErr(null); }}>
          <dl className="dl"><dt>Name</dt><dd>{name.trim()}</dd><dt>Date of birth</dt><dd>{formatDate(dob)}</dd><dt>Sex</dt><dd>{sexLabel(sex)}</dd></dl>
          <p className="hint">Demographics cannot be edited after registration, so please check them.</p>
        </ConfirmDialog>
      )}
    </>
  );
}

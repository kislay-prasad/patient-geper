import { Staff } from "../../services/sessions";
import { staffAuth } from "../../services/staff";
import { PageHeader } from "../../components/ui";
import { ChangePasswordForm } from "../ChangePassword";

export function StaffAccount() {
  const { status, clear } = Staff.useSession();
  return (
    <>
      <PageHeader title="My account" />
      <div className="card">
        <h2>Change password</h2>
        <ChangePasswordForm change={staffAuth.changePassword} afterTo="/login" onDone={clear} required={status === "password_change_required"} />
      </div>
    </>
  );
}

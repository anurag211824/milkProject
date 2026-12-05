import { ROLE_LABELS } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { Form, useLoaderData } from "react-router";
import { Button } from "../../../components/ui/Button";
import { PageHeader } from "../../../components/ui/PageHeader";
import { ChangePasswordForm } from "../components/ChangePasswordForm";
import { attendanceQuery } from "../../staff/api/staff.queries";
import { AttendanceActivity } from "../../staff/components/AttendanceActivity";
import { ThemePicker } from "../components/ThemePicker";
import type { profileLoader } from "../routes";
import "./ProfilePage.css";

export function ProfilePage() {
  const { user } = useLoaderData<typeof profileLoader>();
  const { data: attendance } = useSuspenseQuery(attendanceQuery(user.id));

  return (
    <div className="profile-page">
      <PageHeader title="My account" description="Your details, your password and how the screens look." />

      <section className="profile-page__panel" aria-labelledby="profile-details">
        <h2 id="profile-details">Details</h2>
        <dl className="profile-page__details">
          <div>
            <dt>Name</dt>
            <dd>{user.name}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>{ROLE_LABELS[user.role]}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{user.email ?? "Not set"}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd className="num">{user.phone}</dd>
          </div>
        </dl>
        <p className="profile-page__note">To change these details, ask the owner.</p>
      </section>

      {attendance.totals.marked_days > 0 && (
        <section className="profile-page__panel profile-page__panel--wide" aria-labelledby="profile-attendance">
          <h2 id="profile-attendance">My attendance, last 12 months</h2>
          <AttendanceActivity history={attendance} />
        </section>
      )}

      <section className="profile-page__panel" aria-labelledby="profile-password">
        <h2 id="profile-password">Change password</h2>
        <ChangePasswordForm />
      </section>

      <section className="profile-page__panel" aria-labelledby="profile-display">
        <h2 id="profile-display">Screen colours</h2>
        <ThemePicker />
      </section>

      <Form method="post" action="/logout">
        <Button type="submit" variant="secondary" size="lg" icon={LogOut} block>
          Sign out
        </Button>
      </Form>
    </div>
  );
}

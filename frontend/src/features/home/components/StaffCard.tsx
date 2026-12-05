import { ROLE_LABELS, type DashboardEmployeeSummary } from "@milk/shared";
import { CheckCheck, ChevronRight, CircleCheck } from "lucide-react";
import { Link } from "react-router";
import { useCan } from "../../../app/usePermissions";
import { ButtonLink } from "../../../components/ui/Button";
import "./StaffCard.css";

const PARTS = [
  { key: "present", label: "Present" },
  { key: "half_day", label: "Half day" },
  { key: "leave", label: "Leave" },
  { key: "absent", label: "Absent" },
  { key: "not_marked", label: "Not marked" },
] as const;

/** Staff at a glance: today's attendance as one bar, who still needs marking, and who works here. */
export function StaffCard({ staff }: { staff: DashboardEmployeeSummary }) {
  const can = useCan();
  const canOpenPeople = can("employees:read", "employees:read-basic");
  const canMark = can("attendance:write");
  const total = PARTS.reduce((sum, part) => sum + staff.today[part.key], 0);
  const marked = total - staff.today.not_marked;
  const summary = PARTS.filter((part) => staff.today[part.key] > 0).map((part) => `${staff.today[part.key]} ${part.label.toLowerCase()}`).join(", ");

  return (
    <section className="staff-card" aria-labelledby="dash-staff">
      <header className="staff-card__head">
        <div>
          <h2 id="dash-staff">Staff</h2>
          <p>
            {staff.working} working{staff.month_rate !== null && <>&nbsp;· <strong className="num">{staff.month_rate}%</strong> attendance this month</>}
          </p>
        </div>
        {can("attendance:read") && (
          <Link to="/attendance" className="staff-card__more" viewTransition>
            Attendance <ChevronRight aria-hidden="true" size={16} />
          </Link>
        )}
      </header>

      {total > 0 && (
        <div className="staff-card__today">
          <p className="staff-card__count">
            Today <strong className="num">{marked} of {total}</strong> marked
          </p>
          <div className="staff-card__bar" role="img" aria-label={`Today: ${summary}`}>
            {PARTS.map((part) =>
              staff.today[part.key] > 0 ? (
                <span key={part.key} data-part={part.key} style={{ flexGrow: staff.today[part.key] }} title={`${part.label}: ${staff.today[part.key]}`} />
              ) : null,
            )}
          </div>
          <ul className="staff-card__legend">
            {PARTS.map((part) => (
              <li key={part.key} data-part={part.key} data-zero={staff.today[part.key] === 0 || undefined}>
                <span className="staff-card__dot" aria-hidden="true" />
                {part.label} <strong className="num">{staff.today[part.key]}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      {staff.not_marked_today.length > 0 ? (
        <div className="staff-card__pending">
          <p className="staff-card__subhead">Not marked yet</p>
          <ul className="staff-card__people">
            {staff.not_marked_today.map((person) => {
              const body = (
                <>
                  <span className="staff-card__avatar" aria-hidden="true">{person.employee_name.slice(0, 1).toUpperCase()}</span>
                  {person.employee_name}
                </>
              );
              return (
                <li key={person.employee_id}>
                  {canOpenPeople ? (
                    <Link to={`/staff/${person.employee_id}`} className="staff-card__person" viewTransition>{body}</Link>
                  ) : (
                    <span className="staff-card__person">{body}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {canMark && <ButtonLink to="/attendance" variant="primary" icon={CheckCheck} className="staff-card__mark">Mark attendance</ButtonLink>}
        </div>
      ) : (
        total > 0 && (
          <p className="staff-card__done">
            <CircleCheck aria-hidden="true" size={18} /> Everyone is marked for today
          </p>
        )
      )}

      <div className="staff-card__roles-block">
        <p className="staff-card__subhead">Who works here</p>
        <ul className="staff-card__roles">
          {staff.by_role.map((r) => (
            <li key={r.role}>
              {ROLE_LABELS[r.role]} <span className="num">{r.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

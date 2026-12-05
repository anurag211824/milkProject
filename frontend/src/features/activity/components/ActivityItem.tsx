import type { AuditLog } from "@milk/shared";
import { ChevronDown } from "lucide-react";
import { Link } from "react-router";
import { actionLabel, entityLabel, entityLink } from "../activityWords";
import "./ActivityItem.css";

const WHEN = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

type Plain = Record<string, unknown>;
const isPlain = (value: unknown): value is Plain => typeof value === "object" && value !== null && !Array.isArray(value);

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "–";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

/** The fields that differ between before and after (or every field when only one side exists). */
function changes(before: unknown, after: unknown): { field: string; from: string; to: string }[] {
  const left = isPlain(before) ? before : {};
  const right = isPlain(after) ? after : {};
  const fields = [...new Set([...Object.keys(left), ...Object.keys(right)])];
  return fields
    .filter((field) => show(left[field]) !== show(right[field]))
    .map((field) => ({ field: field.replaceAll("_", " "), from: show(left[field]), to: show(right[field]) }));
}

/** One change: who, what and when; tap to see the values before and after. */
export function ActivityItem({ log }: { log: AuditLog }) {
  const link = entityLink(log.entity, log.entity_id);
  const diff = changes(log.before, log.after);
  return (
    <li className="activity-item">
      <details>
        <summary>
          <span className="activity-item__what">
            <strong>{actionLabel(log.action, log.entity)}</strong>
            <span>
              {log.actor_name ?? "System"} · {WHEN.format(new Date(log.created_at))}
              {log.entity_id && <> · {entityLabel(log.entity)} #{log.entity_id}</>}
            </span>
          </span>
          <ChevronDown aria-hidden="true" size={18} className="activity-item__chevron" />
        </summary>
        <div className="activity-item__body">
          {diff.length === 0 ? (
            <p className="activity-item__muted">No field details were recorded.</p>
          ) : (
            <table>
              <caption className="visually-hidden">Values before and after</caption>
              <thead>
                <tr><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr>
              </thead>
              <tbody>
                {diff.map((row) => (
                  <tr key={row.field}><th scope="row">{row.field}</th><td>{row.from}</td><td>{row.to}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {link && <Link to={link}>Open this {entityLabel(log.entity).toLowerCase()}</Link>}
        </div>
      </details>
    </li>
  );
}

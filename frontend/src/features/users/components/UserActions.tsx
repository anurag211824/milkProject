import type { SystemUser } from "@milk/shared";
import { KeyRound, UserMinus, UserPlus } from "lucide-react";
import { useRouteLoaderData } from "react-router";
import type { appLoader } from "../../../app/appLoader";
import { Button } from "../../../components/ui/Button";
import "./UserActions.css";

/** The one or two actions that make sense for this staff member right now. */
export function UserActions({ user, onGive, onRemove }: { user: SystemUser; onGive: () => void; onRemove: () => void }) {
  const session = useRouteLoaderData<typeof appLoader>("app");
  const isMe = session?.user.id === user.id;

  if (!user.can_have_login) return <span className="user-actions__note">Helpers do not sign in</span>;
  if (!user.is_active) return <span className="user-actions__note">Not working here</span>;
  if (!user.has_login) {
    return (
      <Button variant="primary" icon={UserPlus} onClick={onGive}>
        Give login
      </Button>
    );
  }
  return (
    <span className="user-actions">
      <Button variant="secondary" icon={KeyRound} onClick={onGive}>
        New password
      </Button>
      {!isMe && (
        <Button variant="ghost" icon={UserMinus} onClick={onRemove}>
          Remove
        </Button>
      )}
    </span>
  );
}

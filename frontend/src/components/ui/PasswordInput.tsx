import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { TextInput, type TextInputProps } from "./TextInput";
import "./PasswordInput.css";

/** Password field with a big Show/Hide button, so people can check what they typed. */
export function PasswordInput(props: Omit<TextInputProps, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="ui-password-input">
      <TextInput {...props} type={visible ? "text" : "password"} />
      <button
        type="button"
        className="ui-password-input__toggle"
        onClick={() => setVisible((value) => !value)}
        aria-pressed={visible}
        aria-label={visible ? "Hide password" : "Show password"}
      >
        {visible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
        <span>{visible ? "Hide" : "Show"}</span>
      </button>
    </div>
  );
}

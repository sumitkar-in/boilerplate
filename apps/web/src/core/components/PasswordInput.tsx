import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";

/** A password field with a button to show what was typed. Hidden again on every visit. */
export function PasswordInput(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">,
) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const label = t(shown ? "password.hide" : "password.show");
  return (
    <span className="relative block">
      <input
        {...props}
        type={shown ? "text" : "password"}
        autoCapitalize="none"
        spellCheck={false}
        style={{ width: "100%", paddingRight: "2.75rem" }}
      />
      <button
        type="button"
        aria-label={label}
        aria-pressed={shown}
        title={label}
        onClick={() => setShown(!shown)}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)]"
      >
        {shown ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </span>
  );
}

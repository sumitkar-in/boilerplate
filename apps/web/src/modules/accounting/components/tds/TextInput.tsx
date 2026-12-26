type Props = {
  label: string;
  value: string;
  type?: "text" | "date" | "number";
  maxLength?: number;
  onChange: (value: string) => void;
};

export function TextInput({ label, onChange, type = "text", ...rest }: Props) {
  return (
    <label>
      {label}
      <input
        {...rest}
        type={type}
        className="ui-input"
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

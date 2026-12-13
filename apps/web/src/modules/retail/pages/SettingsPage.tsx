import { PaymentModes } from "../components/PaymentModes";
import { RetailSettingsForm } from "../components/RetailSettingsForm";

export function SettingsPage() {
  return (
    <div className="flex flex-col gap-4">
      <RetailSettingsForm />
      <PaymentModes />
    </div>
  );
}

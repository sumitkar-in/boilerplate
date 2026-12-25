import { GatewaySettings } from "../components/GatewaySettings";
import { CouponSettings } from "../components/CouponSettings";
import { InvoiceSettings } from "../components/InvoiceSettings";
import { SeriesSettings } from "../components/SeriesSettings";
import { PaymentModes } from "../components/PaymentModes";
import { RetailSettingsForm } from "../components/RetailSettingsForm";

export function SettingsPage() {
  return (
    <div className="flex flex-col gap-4">
      <RetailSettingsForm />
      <PaymentModes />
      <GatewaySettings />
      <InvoiceSettings />
      <SeriesSettings />
      <CouponSettings />
    </div>
  );
}

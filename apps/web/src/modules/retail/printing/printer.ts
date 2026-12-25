import { apiFetch } from "../../../core/api-client";
import { openPdf } from "../../../core/pdf";

/** This machine's own printer choice; nothing about it is kept on the server. */
export type PrinterSetup = {
  kind: "serial" | "usb";
  columns: 32 | 42 | 48;
  baudRate: number;
};
/** The parts of Web Serial and WebUSB used here; TypeScript's DOM library has neither. */
type SerialPortLike = {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array>;
};
type UsbInterface = {
  interfaceNumber: number;
  alternate: {
    interfaceClass: number;
    endpoints: Array<{ direction: "in" | "out"; endpointNumber: number }>;
  };
};
type UsbDeviceLike = {
  open(): Promise<void>;
  close(): Promise<void>;
  configuration: { interfaces: UsbInterface[] } | null;
  selectConfiguration(value: number): Promise<void>;
  claimInterface(number: number): Promise<void>;
  transferOut(endpoint: number, data: Uint8Array): Promise<unknown>;
};
type Devices = {
  serial: {
    requestPort(): Promise<SerialPortLike>;
    getPorts(): Promise<SerialPortLike[]>;
  };
  usb: {
    requestDevice(options: {
      filters: Array<{ classCode: number }>;
    }): Promise<UsbDeviceLike>;
    getDevices(): Promise<UsbDeviceLike[]>;
  };
};
const devices = () => navigator as unknown as Devices;

const KEY = "retail.printer";

export const printerSetup = (): PrinterSetup | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
};
export const forgetPrinter = () => localStorage.removeItem(KEY);

export const printerSupport = () => ({
  serial: "serial" in navigator,
  usb: "usb" in navigator,
});

/** The browser shows its own device list; this must run from a click. */
export async function choosePrinter(setup: PrinterSetup) {
  if (setup.kind === "serial") await devices().serial.requestPort();
  else await devices().usb.requestDevice({ filters: [{ classCode: 7 }] });
  localStorage.setItem(KEY, JSON.stringify(setup));
}

async function sendSerial(data: Uint8Array, baudRate: number) {
  const [port] = await devices().serial.getPorts();
  if (!port) throw new Error("printer");
  await port.open({ baudRate });
  try {
    const writer = port.writable.getWriter();
    await writer.write(data);
    writer.releaseLock();
  } finally {
    await port.close();
  }
}

async function sendUsb(data: Uint8Array) {
  const [device] = await devices().usb.getDevices();
  if (!device) throw new Error("printer");
  await device.open();
  try {
    if (!device.configuration) await device.selectConfiguration(1);
    for (const face of device.configuration!.interfaces) {
      const out = face.alternate.endpoints.find((e) => e.direction === "out");
      if (face.alternate.interfaceClass !== 7 || !out) continue;
      await device.claimInterface(face.interfaceNumber);
      await device.transferOut(out.endpointNumber, data);
      return;
    }
    throw new Error("printer");
  } finally {
    await device.close();
  }
}

export async function sendToPrinter(base64: string) {
  const setup = printerSetup();
  if (!setup) throw new Error("printer");
  const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  if (setup.kind === "serial") await sendSerial(data, setup.baudRate);
  else await sendUsb(data);
}

/** Prints on the thermal printer when this machine has one, else opens the PDF receipt. */
export async function printReceipt(billId: string, fresh: boolean) {
  const setup = printerSetup();
  if (setup) {
    try {
      const { data } = await apiFetch<{ data: string }>(
        `/retail/bills/${billId}/escpos?columns=${setup.columns}&drawer=${fresh}`,
      );
      await sendToPrinter(data);
      return true;
    } catch {
      await openPdf(`/retail/bills/${billId}/pdf`).catch(() => undefined);
      return false;
    }
  }
  await openPdf(`/retail/bills/${billId}/pdf`).catch(() => undefined);
  return true;
}

export async function openDrawer() {
  const { data } = await apiFetch<{ data: string }>("/retail/register/drawer", {
    method: "POST",
  });
  await sendToPrinter(data);
}

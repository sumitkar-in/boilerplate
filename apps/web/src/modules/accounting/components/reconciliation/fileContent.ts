const base64Of = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

/** A chosen .csv or .xlsx file in the shape the import endpoints take. */
export const fileContent = async (file: File) =>
  file.name.toLowerCase().endsWith(".xlsx")
    ? { xlsx: await base64Of(file) }
    : { csv: await file.text() };

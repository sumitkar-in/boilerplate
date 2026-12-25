export async function saveBlob(load: () => Promise<Blob>, name: string) {
  const url = URL.createObjectURL(await load());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

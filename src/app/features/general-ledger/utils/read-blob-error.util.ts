/** Al descargar un archivo, el mensaje de error llega como Blob: se lee para mostrarlo. */
export async function readBlobError(error: any): Promise<unknown> {
  if (!(error?.error instanceof Blob)) return error;
  try {
    return { status: error.status, error: JSON.parse(await error.error.text()) };
  } catch {
    return error;
  }
}

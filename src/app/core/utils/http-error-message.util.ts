/**
 * Mensajes HTTP amigables para UI (sin URLs, sin "tenant", sin texto técnico de Angular).
 */

const TECHNICAL_HTTP_RE =
  /http failure response|unknown error|progressEventError|HttpErrorResponse|lacks the required permission/i;
const URL_OR_API_PATH_RE = /https?:\/\/|\/api\/|\blocalhost\b/i;
const TENANT_WORD_RE = /\btenant\b/i;
/** Texto interno del servidor que nunca se muestra (stack traces, SQL, errores genéricos de Nest/Node). */
const SERVER_INTERNAL_RE =
  /\n\s*at\s|\bat\s+\S+\s+\(|\.(?:ts|js):\d+|internal server error|QueryFailedError|EntityNotFound|TypeError|ReferenceError|SyntaxError|Cannot read propert|is not a function|\bundefined\b|null value in column|violates|duplicate key|relation ".*" does not exist|column ".*" does not exist|ECONNREFUSED|ETIMEDOUT|SQLSTATE/i;

/** Mensaje del backend apto para el cliente (sin texto técnico, URLs ni "tenant"). */
function isClientFriendly(raw: string | null): raw is string {
  return (
    !!raw &&
    raw.length <= 300 &&
    !TECHNICAL_HTTP_RE.test(raw) &&
    !URL_OR_API_PATH_RE.test(raw) &&
    !TENANT_WORD_RE.test(raw) &&
    !SERVER_INTERNAL_RE.test(raw)
  );
}

function mapStatusToMessage(status: number): string | null {
  if (status === 0) {
    return 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
  }
  if (status === 401) {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  }
  if (status === 403) {
    return 'No tienes permisos para ver esta información.';
  }
  if (status === 404) {
    return 'No encontramos lo que buscabas.';
  }
  if (status === 408 || status === 504) {
    return 'La solicitud tardó demasiado. Inténtalo de nuevo.';
  }
  if (status === 429) {
    return 'Hay demasiadas solicitudes. Espera un momento e inténtalo de nuevo.';
  }
  if (status >= 500) {
    return 'El servidor tuvo un problema. Inténtalo de nuevo en unos minutos.';
  }
  return null;
}

function extractStatus(error: unknown): number | null {
  if (!error || typeof error !== 'object') {
    return null;
  }
  const status = (error as { status?: unknown }).status;
  return typeof status === 'number' ? status : null;
}

function extractRawMessage(error: unknown): string | null {
  if (!error || typeof error !== 'object') {
    return null;
  }

  const httpError = error as {
    error?: { message?: string | string[]; error?: string; data?: { message?: string | string[] } };
    message?: string;
    response?: { data?: { message?: string | string[] } };
  };

  const msg =
    httpError.error?.message ??
    httpError.response?.data?.message ??
    httpError.error?.data?.message ??
    httpError.message;

  if (Array.isArray(msg)) {
    const joined = msg.filter((item) => typeof item === 'string' && item.trim()).join(', ');
    return joined || null;
  }

  if (typeof msg === 'string' && msg.trim()) {
    return msg.trim();
  }

  return null;
}

/** Solo el mensaje que mandó el backend en el body (ignora `HttpErrorResponse.message`). */
function extractBackendMessage(error: unknown): string | null {
  if (!error || typeof error !== 'object') {
    return null;
  }
  const body = (error as { error?: unknown }).error;
  if (!body || typeof body !== 'object') {
    return null;
  }
  const b = body as { message?: unknown; data?: { message?: unknown } };
  const msg = b.message ?? b.data?.message;
  if (Array.isArray(msg)) {
    const joined = msg.filter((item) => typeof item === 'string' && item.trim()).join(', ');
    return joined || null;
  }
  return typeof msg === 'string' && msg.trim() ? msg.trim() : null;
}

/** Limpia un mensaje ya resuelto para que sea presentable al cliente. */
export function sanitizeClientErrorMessage(message: string | null | undefined, fallback: string): string {
  const raw = (message ?? '').trim();
  if (!raw) {
    return fallback;
  }

  if (TECHNICAL_HTTP_RE.test(raw) || URL_OR_API_PATH_RE.test(raw)) {
    const statusMatch = raw.match(/:\s*(\d{3})\b/) ?? raw.match(/\b(\d{3})\s+Unknown Error\b/i);
    if (statusMatch) {
      const byStatus = mapStatusToMessage(Number(statusMatch[1]));
      if (byStatus) {
        return byStatus;
      }
    }
    if (/:\s*0\b/.test(raw) || /\b0\s+Unknown Error\b/i.test(raw)) {
      return mapStatusToMessage(0)!;
    }
    return fallback;
  }

  if (TENANT_WORD_RE.test(raw)) {
    return fallback;
  }

  return raw;
}

export function resolveHttpErrorMessage(error: unknown, fallback: string): string {
  const status = extractStatus(error);
  if (status !== null) {
    const byStatus = mapStatusToMessage(status);
    // Status 0: sin respuesta del servidor, siempre el texto de conexión.
    if (status === 0) {
      return byStatus!;
    }
    // 5xx: si el backend mandó un mensaje presentable se muestra; si no, el genérico.
    if (status >= 500 && byStatus) {
      const raw = extractBackendMessage(error);
      return isClientFriendly(raw) ? raw : byStatus;
    }
    if ((status === 401 || status === 403 || status === 404) && byStatus) {
      const raw = extractRawMessage(error);
      // Keep backend message only if it's already client-friendly
      if (isClientFriendly(raw)) {
        return raw;
      }
      return byStatus;
    }
  }

  const raw = extractRawMessage(error);
  return sanitizeClientErrorMessage(raw, fallback);
}

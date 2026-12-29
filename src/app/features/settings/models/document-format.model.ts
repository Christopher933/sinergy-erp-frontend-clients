export type FormatOptionType = 'color' | 'text' | 'textarea' | 'number' | 'toggle' | 'select';
export type FormatOptions = Record<string, string | number | boolean>;

export interface FormatOption {
  key: string;
  label: string;
  type: FormatOptionType;
  default: string | number | boolean;
  hint?: string;
  max?: number;
  choices?: Array<{ value: number; label: string }>;
  /** Solo se muestra si esa otra opción está encendida. */
  when?: string;
}

export interface FormatDefinition {
  key: string;
  label: string;
  hint: string;
  options: FormatOption[];
}

export interface DocumentDefinition {
  key: string;
  label: string;
  formats: FormatDefinition[];
}

export interface ChosenFormat {
  format: string;
  options: FormatOptions;
  updated_at: string | null;
  updated_by: string | null;
}

export interface FormatIssuer {
  id: string;
  name: string;
  rfc: string;
  has_logo: boolean;
  /** Por clave de documento. */
  formats: Record<string, ChosenFormat>;
}

export interface DocumentFormats {
  documents: DocumentDefinition[];
  issuers: FormatIssuer[];
}

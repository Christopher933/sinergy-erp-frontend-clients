/** Reloj checador (ZKTeco ADMS) registrado en la organización. */
export interface AttendanceDevice {
  id: string;
  serial_number: string;
  name: string;
  location: string | null;
  /** Zona horaria IANA del reloj (ej. America/Tijuana). */
  timezone: string;
  timezone_offset: number;
  is_active: boolean;
  last_seen_at: string | null;
  last_ip: string | null;
  device_info: Record<string, string> | null;
  total_punches: number;
  last_punch_at: string | null;
  /** Segundos desde la última conexión del reloj (null = nunca se ha conectado). */
  seconds_since_seen: number | null;
}

export interface SaveAttendanceDeviceDto {
  serial_number?: string;
  name?: string;
  location?: string | null;
  timezone?: string;
  is_active?: boolean;
}

/** Checadas de un empleado en un día. */
export interface AttendanceDay {
  punch_date: string; // YYYY-MM-DD
  employee_id: string | null;
  employee_code: string | null;
  employee_name: string | null;
  device_pin: string;
  first_punch: string; // YYYY-MM-DD HH:mm:ss
  last_punch: string;
  punch_count: number;
  times: string[]; // HH:mm
  devices: string | null;
}

export interface AttendanceDailyResponse {
  data: AttendanceDay[];
  total: number;
  page: number;
  limit: number;
  stats: { punches: number; employees: number; unlinked: number; days: number };
  range: { from: string; to: string };
}

export interface AttendanceFilters {
  from: string;
  to: string;
  search?: string;
  device_id?: string;
  employee_id?: string;
  unlinked?: boolean;
  page: number;
  limit: number;
}

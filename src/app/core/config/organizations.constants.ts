/** Madereria Zona Norte — no usa lotes ni contratos inmobiliarios. */
export const MADERERIA_ZONA_NORTE_ORGANIZATION_ID =
  'afff1757-dbcf-4715-a756-6b22bb2c59d5';

/** Verdulería. */
export const VERDULERIA_ORGANIZATION_ID = 'a9c67ebf-715f-4cec-9af5-ba233e9f8e05';

/** Costa Campestre Divino — inmobiliario, sin inventario, cotizaciones ni punto de venta. */
export const COSTA_CAMPESTRE_DIVINO_ORGANIZATION_ID =
  '54481b63-5516-458d-9bb3-d4e5cb028864';

/** Inmobiliaria Demo — copia de Divino con nombres cambiados; usa las mismas pantallas. */
export const INMOBILIARIA_DEMO_ORGANIZATION_ID =
  'd3e0a5c1-7b2f-4c8e-9a61-5f0b2c4d8e17';

/** Organizaciones con el paquete inmobiliario de Divino (dashboard, reservaciones, menú). */
export const DIVINO_SUITE_ORGANIZATION_IDS: readonly string[] = [
  COSTA_CAMPESTRE_DIVINO_ORGANIZATION_ID,
  INMOBILIARIA_DEMO_ORGANIZATION_ID,
];

/** Nombre del proyecto que ve el usuario (la copia no muestra "Divino"). */
export function divinoSuiteBrand(organizationId: string | null | undefined): string {
  return organizationId === INMOBILIARIA_DEMO_ORGANIZATION_ID ? 'Arboleda' : 'Divino';
}

export function isVerduleria(organizationId: string | null | undefined): boolean {
  return organizationId === VERDULERIA_ORGANIZATION_ID;
}

export function isMadereriaZonaNorte(
  organizationId: string | null | undefined,
): boolean {
  return organizationId === MADERERIA_ZONA_NORTE_ORGANIZATION_ID;
}

export function isCostaCampestreDivino(
  organizationId: string | null | undefined,
): boolean {
  return !!organizationId && DIVINO_SUITE_ORGANIZATION_IDS.includes(organizationId);
}

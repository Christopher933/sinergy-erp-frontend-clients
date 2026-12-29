import type { CostMethod, LedgerFiscal } from '../models/general-ledger.model';

export type StartHelpTopic = 'cost' | 'parties' | 'numbering';

export interface StartHelp {
  title: string;
  lead: string;
  example: {
    intro: string;
    head: string[];
    /** La primera columna es el nombre del renglón. */
    rows: string[][];
    note: string;
  };
  /** Bloques de texto: qué significa y cuándo elegir cada opción. */
  sections: Array<{ title: string; text?: string; items?: Array<{ name: string; text: string }> }>;
  later: string;
}

const REGIMES: Record<string, string> = {
  '601': 'General de Ley Personas Morales',
  '603': 'Personas Morales con Fines no Lucrativos',
  '612': 'Personas Físicas con Actividad Empresarial',
  '621': 'Incorporación Fiscal',
  '626': 'Simplificado de Confianza',
};

/** En estos regímenes la compra se deduce al pagarla (LISR 105, 208 y 210) o no se lleva costo de lo vendido. */
const PURCHASE_REGIMES = ['612', '621', '626'];

export function regimeName(fiscal: LedgerFiscal | null): string {
  const code = fiscal?.fiscal_regime?.trim() ?? '';
  return REGIMES[code] ? `${code} · ${REGIMES[code]}` : '';
}

/** Régimen general: costo de lo vendido (LISR 25 y 39). Es también lo que pide la norma contable. */
export function recommendedCost(fiscal: LedgerFiscal | null): CostMethod {
  return PURCHASE_REGIMES.includes(fiscal?.fiscal_regime?.trim() ?? '') ? 'purchases' : 'inventory';
}

/** Explicación de cada decisión de la pantalla inicial de Contabilidad. */
export const START_HELP: Record<StartHelpTopic, StartHelp> = {
  cost: {
    title: 'Costo de la mercancía',
    lead: 'Tu utilidad es lo que vendes menos lo que te costó. Aquí eliges en qué mes se resta ese costo: cuando vendes la mercancía o cuando la compras.',
    example: {
      intro: 'En enero compras tomate por $100,000. Vendes la mitad en enero y la otra mitad en febrero, a $80,000 cada una.',
      head: ['Tu utilidad', 'Enero', 'Febrero', 'Total'],
      rows: [
        ['Cuando la vendes', '$30,000', '$30,000', '$60,000'],
        ['Cuando la compras', '−$20,000', '$80,000', '$60,000'],
      ],
      note: 'Al final ganas lo mismo. Lo que cambia es que, con la segunda opción, enero parece un mes malo aunque vendiste bien.',
    },
    sections: [
      {
        title: '¿Qué tiene que ver con las deducciones?',
        text: 'Deducir es restar un gasto de tus ingresos para pagar menos impuesto sobre la renta. El momento en que puedes restar la mercancía depende de tu régimen:',
        items: [
          { name: 'Régimen General (personas morales)', text: 'La deduces cuando la vendes. En el ejemplo, en enero restas $50,000, no los $100,000 que compraste. Elige «Cuando la vendes».' },
          { name: 'Régimen Simplificado de Confianza de personas morales y personas físicas con actividad empresarial', text: 'La deduces cuando la pagas. Lo más parecido es «Cuando la compras».' },
          { name: 'Régimen Simplificado de Confianza de personas físicas', text: 'El impuesto sobre la renta se paga sobre lo cobrado, sin restar compras. Elige según cómo quieras ver tu utilidad.' },
        ],
      },
      {
        title: 'Qué hace el sistema',
        text: 'Ordena tus pólizas y tu estado de resultados. No calcula ni presenta impuestos: eso lo hace tu contador, quien puede confirmarte la opción.',
      },
    ],
    later: 'Sí, en Configuración. El cambio aplica a las pólizas que generes después.',
  },
  parties: {
    title: '¿Cómo quieres ver los saldos?',
    lead: 'Aquí eliges si la contabilidad muestra cuánto te debe cada cliente y cuánto le debes a cada proveedor, o solo los totales.',
    example: {
      intro: 'Dos clientes te deben: un restaurante, $10,000, y una tienda, $5,000. Así se ve tu catálogo de cuentas:',
      head: ['Cuenta', 'Uno por uno', 'Todo junto'],
      rows: [
        ['Clientes', '$15,000', '$15,000'],
        ['Restaurante', '$10,000', '—'],
        ['Tienda', '$5,000', '—'],
      ],
      note: 'El total es el mismo. Con «Uno por uno» también ves de quién es cada parte.',
    },
    sections: [
      {
        title: '¿Cuál elegir?',
        items: [
          { name: 'Uno por uno', text: 'Es lo más usado. El sistema crea la cuenta de cada cliente y proveedor; tú no capturas nada.' },
          { name: 'Todo junto', text: 'Sirve si tienes muchísimos clientes y tu contador prefiere un catálogo corto. El nombre sigue apareciendo en cada movimiento.' },
        ],
      },
    ],
    later: 'Sí, en Configuración. Ahí puedes elegir distinto para clientes y para proveedores.',
  },
  numbering: {
    title: '¿Cómo se numeran las pólizas?',
    lead: 'Una póliza es el registro contable de una operación, como las ventas de un día o un pago a proveedor. Cada una lleva un número para poder encontrarla.',
    example: {
      intro: 'Haces tres pólizas de ingresos en enero y tres en febrero. Sus números serían:',
      head: ['Numeración', 'Enero', 'Febrero'],
      rows: [
        ['Desde 1 cada mes', '1, 2, 3', '1, 2, 3'],
        ['Corrida todo el año', '1, 2, 3', '4, 5, 6'],
      ],
      note: 'Solo cambia el número. No afecta tus importes, tu utilidad ni tus impuestos.',
    },
    sections: [
      {
        title: '¿Cuál elegir?',
        items: [
          { name: 'Desde 1 cada mes', text: 'Es lo más usado, porque los contadores revisan y archivan por mes.' },
          { name: 'Corrida todo el año', text: 'Sirve si prefieres que ningún número se repita durante el año.' },
        ],
      },
    ],
    later: 'Solo antes de contabilizar la primera póliza. Después queda fija para que no haya números duplicados.',
  },
};

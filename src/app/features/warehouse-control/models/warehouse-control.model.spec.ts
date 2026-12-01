import { describe, expect, it } from 'vitest';
import {
  bayPhase,
  buildAssemblyColumns,
  buildAssemblySteps,
  deskOrderStatus,
  matchesPickPosition,
  matchesPickStatus,
  resolveWarehouseControlView,
  salesQtyToBase,
  WarehouseControlTask,
} from './warehouse-control.model';

describe('resolveWarehouseControlView', () => {
  it('Admin sin almacenes ve tablero admin', () => {
    expect(resolveWarehouseControlView([], true)).toBe('admin');
  });

  it('Jefe con almacenes ve warehouse', () => {
    expect(resolveWarehouseControlView([{ id: 'w1' }], false)).toBe('warehouse');
  });

  it('Admin con almacenes puede pedir view=warehouse', () => {
    expect(resolveWarehouseControlView([{ id: 'w1' }], true, 'warehouse')).toBe('warehouse');
  });

  it('Sin almacenes no puede forzar warehouse', () => {
    expect(resolveWarehouseControlView([], false, 'warehouse')).toBe('admin');
  });
});

describe('filtros de surtido del jefe', () => {
  it('filtra por estado de la tarea', () => {
    expect(matchesPickStatus('pending', 'all')).toBe(true);
    expect(matchesPickStatus('in_progress', 'in_progress')).toBe(true);
    expect(matchesPickStatus('pending', 'picked')).toBe(false);
  });

  it('filtra por posición y por sin posición', () => {
    expect(matchesPickPosition('B6', 'all')).toBe(true);
    expect(matchesPickPosition('B6', 'B6')).toBe(true);
    expect(matchesPickPosition('', 'none')).toBe(true);
    expect(matchesPickPosition('A1', 'none')).toBe(false);
  });
});

describe('salesQtyToBase', () => {
  it('convierte la UOM de la OV a la base que pide complete', () => {
    expect(salesQtyToBase({ id: 'l1', quantity: 2, quantity_base_ordered: 2000 }, 1)).toBe(1000);
  });

  it('deja igual cuando pedido y base coinciden', () => {
    expect(salesQtyToBase({ id: 'l1', quantity: 8, quantity_base_ordered: 8 }, 8)).toBe(8);
  });
});

describe('deskOrderStatus', () => {
  it('la orden sin tarima y en selección se lee como Creada PEPS', () => {
    expect(deskOrderStatus({ sales_order: { general_status: 'En Selección' } })).toBe('peps');
  });

  it('con tarima queda en selección', () => {
    expect(
      deskOrderStatus({
        sales_order: { general_status: 'En Selección' },
        position: { id: 'p1' },
      }),
    ).toBe('selecting');
  });

  it('lista para entrega y en camino usan los nombres nuevos', () => {
    expect(deskOrderStatus({ sales_order: { general_status: 'Lista para entrega' } })).toBe('ready');
    expect(deskOrderStatus({ sales_order: { general_status: 'En Camino' } })).toBe('truck');
  });
});

describe('color de la tarima', () => {
  it('azul si está en tarima y nadie ha empezado', () => {
    expect(
      bayPhase({
        status: 'picking',
        sales_order: { general_status: 'En Selección' },
        tasks: [{ status: 'pending' }],
      }),
    ).toBe('idle');
  });

  it('amarillo cuando un almacén ya surte', () => {
    expect(
      bayPhase({
        status: 'picking',
        sales_order: { general_status: 'En Selección' },
        tasks: [{ status: 'in_progress' }],
      }),
    ).toBe('working');
  });

  it('verde cuando ya está lista para el camión', () => {
    expect(bayPhase({ status: 'assembled', sales_order: { general_status: 'Lista para envío' } })).toBe('ready');
  });
});

describe('armado por almacén', () => {
  const tasks: WarehouseControlTask[] = [
    {
      id: 'cold',
      status: 'pending',
      warehouse_name: 'Almacén Frío',
      lines: [{ id: 'l1', product_name: 'Lechuga', quantity: 7, quantity_picked: 0 }],
    },
    {
      id: 'dry',
      status: 'pending',
      warehouse_name: 'Bodega Seca',
      lines: [{ id: 'l2', product_name: 'Camote', quantity: 8, quantity_picked: 0 }],
    },
  ];

  it('pone Frío a la izquierda y no cuenta como surtido lo que falta', () => {
    const columns = buildAssemblyColumns(tasks);
    expect(columns.map((column) => column.title)).toEqual(['Frío', 'Seco']);
    expect(columns[0].stageLabel).toBe('Pendiente');
    expect(columns[0].productsDone).toBe(0);
    expect(columns[0].productsTotal).toBe(1);
    expect(columns[0].piecesOrdered).toBe(7);
    expect(columns[1].piecesOrdered).toBe(8);
  });

  it('el surtido de la tarima muestra almacenes cerrados sobre el total', () => {
    const steps = buildAssemblySteps({
      status: 'picking',
      sales_order: { general_status: 'En Selección' },
      position: { id: 'p1', code: 'A2' },
      tasks,
    });
    expect(steps.find((step) => step.key === 'pallet')?.state).toBe('done');
    expect(steps.find((step) => step.key === 'pick')).toMatchObject({ detail: '0/2', state: 'current' });
    expect(steps.find((step) => step.key === 'pack')?.state).toBe('todo');
  });
});

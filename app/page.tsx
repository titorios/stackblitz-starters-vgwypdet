'use client';
import { useState } from 'react';

type Request = {
  id: string;
  requestNumber: string;
  chasis: string;
  seller: string;
  deliveryPoint: string;
  tint: boolean;
  createdAt: Date;
  dueDate: Date;
  plannedDate: Date | null;
  slaState: 'OK' | 'RISK' | 'BREACH';
};

function addBusinessDays(startDate: Date, days: number) {
  const date = new Date(startDate);
  let addedDays = 0;

  while (addedDays < days) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();

    // 0 = domingo, 6 = sábado
    if (day !== 0 && day !== 6) {
      addedDays++;
    }
  }

  return date;
}
function nextBusinessDay(d: Date) {
  const x = new Date(d);
  x.setDate(x.getDate() + 1);
  x.setHours(0, 0, 0, 0);

  // Saltar domingos (0 = domingo)
  while (x.getDay() === 0) {
    x.setDate(x.getDate() + 1);
  }
  return x;
}
function capacityForDate(date: Date) {
  const day = date.getDay();
  if (day >= 1 && day <= 5) return 60; // Lunes a Viernes
  if (day === 6) return 40;            // Sábado
  return 0;                             // Domingo
}

export default function Home() {
  const [chasis, setChasis] = useState('');
  const [requestNumber, setRequestNumber] = useState('');
  const [seller, setSeller] = useState('');
  const [deliveryPoint, setDeliveryPoint] = useState('');
  const [tint, setTint] = useState(false);
  const [requestDate, setRequestDate] = useState('');
  const [requests, setRequests] = useState<Request[]>([]);

  function dateKey(d: Date) {
    // YYYY-MM-DD (clave estable)
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function prevDay(d: Date) {
    const x = new Date(d);
    x.setDate(x.getDate() - 1);
    x.setHours(0, 0, 0, 0);
    return x;
  }
  function isBusinessDay(d: Date) {
    const day = d.getDay(); // 0 dom, 6 sáb
    return day !== 0; // hábil = Lun-Sáb (como tu capacidad)
  }
  
  function prevBusinessDay(d: Date) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    do {
      x.setDate(x.getDate() - 1);
    } while (!isBusinessDay(x));
    return x;
  }
  function nextDay(d: Date) {
    const x = new Date(d);
    x.setDate(x.getDate() + 1);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function sameDay(a: Date, b: Date) {
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  function schedule(input: Request[]) {
    // Copia
    const requests = input.map((r) => ({ ...r }));

    // Mapa de capacidad usada por día, basado en lo ya planificado
    const capacityMap = new Map<string, number>();
    for (const r of requests) {
      if (r.plannedDate) {
        const k = dateKey(r.plannedDate);
        capacityMap.set(k, (capacityMap.get(k) ?? 0) + 1);
      }
    }

    // Ordenar por SLA (dueDate) primero: el que vence antes se asigna primero
    const sorted = requests.sort(
      (a, b) => a.dueDate.getTime() - b.dueDate.getTime()
    );

    for (const r of sorted) {

      if (r.plannedDate) continue;
    
      const slaProgramLimit = prevBusinessDay(r.dueDate);
      let target = new Date(slaProgramLimit);
    
      let assigned: Date | null = null;

      // Buscamos desde target hacia atrás hasta encontrar cupo
      // (limitamos búsqueda a 120 días hacia atrás para evitar loops infinitos)
      let cursor = new Date(target);
      for (let i = 0; i < 120; i++) {
        const cap = capacityForDate(cursor);
        if (cap > 0) {
          const k = dateKey(cursor);
          const used = capacityMap.get(k) ?? 0;
          if (used + 1 <= cap) {
            assigned = new Date(cursor);
            capacityMap.set(k, used + 1);
            break;
          }
        }
        cursor = prevDay(cursor);
      }
      // Si no hubo cupo antes/en el SLA, proponemos fecha posterior
if (!assigned) {
  let cursorFwd = new Date(target);
  for (let i = 0; i < 120; i++) {
    const cap = capacityForDate(cursorFwd);
    if (cap > 0) {
      const k = dateKey(cursorFwd);
      const used = capacityMap.get(k) ?? 0;
      if (used + 1 <= cap) {
        assigned = new Date(cursorFwd);
        capacityMap.set(k, used + 1);
        break;
      }
    }
    cursorFwd = nextDay(cursorFwd);
  }
}

if (assigned) {
  r.plannedDate = assigned;

  const slaLimit = new Date(r.dueDate);
  slaLimit.setHours(0, 0, 0, 0);

  if (r.tint) {
    // para polarizado, el límite es 1 día antes del SLA
    const limit = prevDay(slaLimit);
    r.slaState = assigned.getTime() > limit.getTime() ? 'BREACH' : 'OK';
  } else {
    if (assigned.getTime() > slaLimit.getTime()) r.slaState = 'BREACH';
    else if (sameDay(assigned, slaLimit)) r.slaState = 'RISK';
    else r.slaState = 'OK';
  }
} else {
  r.plannedDate = null;
  r.slaState = 'BREACH';
}
    }

    return sorted;
  }

  function createRequest() {
    if (!chasis) return;
  
    if (!requestDate) {
      alert('Selecciona la fecha de solicitud');
      return;
    }
  
    const [y, m, d] = requestDate.split('-').map(Number);
    const created = new Date(y, m - 1, d);
    created.setHours(0, 0, 0, 0);
  
    // SLA automático: 3 días hábiles desde la solicitud
    const due = addBusinessDays(created, 3);
  
    const newRequest: Request = {
      id: crypto.randomUUID(),
      requestNumber,
      chasis,
      seller,
      deliveryPoint,
      tint,
      createdAt: created,
      dueDate: due,
      plannedDate: null,
      slaState: 'OK',
    };
  
    const updated = schedule([newRequest, ...requests]);
const createdItem = updated.find((x) => x.id === newRequest.id);

if (createdItem?.slaState === 'RISK') {
  alert('⚠️ Riesgo: se programó el mismo día del SLA.');
}

if (createdItem?.slaState === 'BREACH') {
  alert(
    `🚨 Incumplimiento: SLA vence ${createdItem.dueDate.toDateString()} y se programó ${createdItem.plannedDate?.toDateString()}`
  );
}
  
    setRequests(updated);
    setRequestNumber('');
    setChasis('');
    setSeller('');
    setDeliveryPoint('');
    setTint(false);
    setRequestDate('');
  }
// ===== CAPACIDAD PRÓXIMOS 7 DÍAS =====

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

// Mapa de usados por día
const usedMap = new Map<string, number>();
for (const r of requests) {
  if (r.plannedDate) {
    const key = dateKey(r.plannedDate);
    usedMap.set(key, (usedMap.get(key) ?? 0) + 1);
  }
}

const capacityRows: {
  date: Date;
  cap: number;
  used: number;
  free: number;
}[] = [];

let cursor = startOfDay(new Date());

// Si hoy es domingo, arrancamos mañana (lunes)
if (cursor.getDay() === 0) cursor = nextBusinessDay(cursor);

for (let i = 0; i < 7; i++) {
  const cap = capacityForDate(cursor);
  const used = usedMap.get(dateKey(cursor)) ?? 0;
  const free = Math.max(cap - used, 0);

  capacityRows.push({
    date: new Date(cursor),
    cap,
    used,
    free,
  });

  cursor = nextBusinessDay(cursor); // 👈 avanza al siguiente día hábil (salta domingo)
}
// cuenta por estados SLA (poner justo antes del `return`)
const slaCounts = requests.reduce(
  (acc, r) => {
    acc[r.slaState] = (acc[r.slaState] ?? 0) + 1;
    return acc;
  },
  {} as Record<'OK' | 'RISK' | 'BREACH', number | undefined>
);

const okCount = slaCounts['OK'] ?? 0;
const riskCount = slaCounts['RISK'] ?? 0;
const breachCount = slaCounts['BREACH'] ?? 0;
const totalCount = requests.length;

function pct(n: number) {
  if (totalCount === 0) return '0%';
  return `${Math.round((n / totalCount) * 100)}%`;
}
  return (
    <div className="p-8 space-y-6">
     <div className="flex items-center gap-6 mb-6 border-b pb-4">
     <img 
  src="data:image/png;base64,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"
  alt="Casa Pellas"
  className="h-16"
/>
  <h1 className="text-xl font-bold text-gray-800">
    Programación de Alistamientos Autos Nuevos
  </h1>
</div>
{/* --- KPI cards: poner aquí, entre header y formulario --- */}
<div className="mb-6">
  <div className="flex gap-4 flex-wrap">
    {/* OK */}
    <div className="flex-1 min-w-[160px] bg-white border rounded-lg p-4 shadow-sm flex items-center gap-4">
      <div className="w-12 h-12 flex items-center justify-center rounded-full bg-green-100 text-green-700 font-bold">
        ✓
      </div>
      <div>
        <div className="text-xs text-gray-500">OK</div>
        <div className="text-2xl font-bold text-green-600">{okCount}</div>
        <div className="text-xs text-green-600">{pct(okCount)} del total</div>
      </div>
    </div>

    {/* RISK */}
    <div className="flex-1 min-w-[160px] bg-white border rounded-lg p-4 shadow-sm flex items-center gap-4">
      <div className="w-12 h-12 flex items-center justify-center rounded-full bg-yellow-100 text-yellow-700 font-bold">
        !
      </div>
      <div>
        <div className="text-xs text-gray-500">RISK</div>
        <div className="text-2xl font-bold text-yellow-600">{riskCount}</div>
        <div className="text-xs text-yellow-600">{pct(riskCount)} del total</div>
      </div>
    </div>

    {/* BREACH */}
    <div className="flex-1 min-w-[160px] bg-white border rounded-lg p-4 shadow-sm flex items-center gap-4">
      <div className="w-12 h-12 flex items-center justify-center rounded-full bg-red-100 text-red-700 font-bold">
        ✕
      </div>
      <div>
        <div className="text-xs text-gray-500">BREACH</div>
        <div className="text-2xl font-bold text-red-600">{breachCount}</div>
        <div className="text-xs text-red-600">{pct(breachCount)} del total</div>
      </div>
    </div>
  </div>
</div>
{/* --- end KPI cards --- */}
      <div className="border p-4 rounded space-y-3">
      <input
  className="border p-2 w-full"
  placeholder="Número de Solicitud de Alistamiento"
  value={requestNumber}
  onChange={(e) => setRequestNumber(e.target.value)}
/>
        <input
  className="border p-2 w-full"
  placeholder="Chasis"
  value={chasis}
  onChange={(e) => setChasis(e.target.value)}
/>

        <input
          className="border p-2 w-full"
          placeholder="Vendedor"
          value={seller}
          onChange={(e) => setSeller(e.target.value)}
        />

        <input
          className="border p-2 w-full"
          placeholder="Punto de entrega"
          value={deliveryPoint}
          onChange={(e) => setDeliveryPoint(e.target.value)}
        />
        <div className="text-sm font-semibold text-gray-700">
  Selecciona Fecha de Ingreso de Solicitud de Alistamiento
</div>
<input
  type="date"
  className="border p-2 w-full"
  value={requestDate}
  onChange={(e) => setRequestDate(e.target.value)}
/>

        <label className="flex gap-2 items-center">
          <input
            type="checkbox"
            checked={tint}
            onChange={(e) => setTint(e.target.checked)}
          />
          Lleva polarizado
        </label>

        <button
          className="bg-blue-600 text-white px-4 py-2 rounded"
          onClick={createRequest}
        >
          Crear solicitud
        </button>
      </div>
      <div className="border rounded p-4 mb-6 shadow-sm bg-white">
  <div className="text-lg font-semibold mb-3">Capacidad próximos 7 días hábiles</div>

  <div className="grid grid-cols-4 text-sm font-semibold border-b pb-2">
    <div>Fecha</div>
    <div className="text-center">Capacidad</div>
    <div className="text-center">Usado</div>
    <div className="text-center">Disponible</div>
  </div>

  <div className="space-y-2 mt-2">
    {capacityRows.map((row) => (
      <div key={row.date.toISOString()} className="grid grid-cols-4 text-sm">
        <div>{row.date.toDateString()}</div>
        <div className="text-center">{row.cap}</div>
        <div className="text-center">{row.used}</div>
        <div
          className={`text-center font-bold ${
            row.free === 0 ? 'text-red-600' : 'text-green-600'
          }`}
        >
          {row.free}
        </div>
      </div>
    ))}
  </div>
</div>
      <div className="space-y-3">
      {requests.map((r) => (
  <div key={r.id} className="border p-3 rounded">
    
    <div className="font-bold text-lg">{r.chasis}</div>

    <div className="text-sm">
      <span className="font-semibold">SLA vence:</span>{' '}
      {isNaN(r.dueDate.getTime()) ? 'N/A' : r.dueDate.toDateString()}
    </div>

    <div className="text-sm">
      <span className="font-semibold">Planificado:</span>{' '}
      {r.plannedDate ? r.plannedDate.toDateString() : 'SIN CUPO'}
    </div>

    <div
      className={
        r.slaState === 'OK'
          ? 'text-green-600 font-bold'
          : r.slaState === 'RISK'
          ? 'text-yellow-600 font-bold'
          : 'text-red-600 font-bold'
      }
    >
      {r.slaState}
    </div>

  </div>
))}
      </div>
    </div>
  );
}

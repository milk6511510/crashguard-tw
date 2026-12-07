export const LIMITS = {
  roomPerDay: 1500,
  foodPerDay: 180,
  carePerDay: 1200,
  careMaxDays: 30,
  transport: 20000,
  aids: 20000,
  medicalMax: 200000,
  disabilityLevel1: 3000000,
};

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function compulsoryMedical({
  room = 0,
  food = 0,
  days = 0,
  care = 0,
  careDays = 0,
  transport = 0,
  aids = 0,
  copay = 0,
} = {}) {
  const hDays = num(days);
  const cDays = Math.min(LIMITS.careMaxDays, num(careDays));
  const items = {
    room: Math.min(num(room), LIMITS.roomPerDay * hDays),
    food: Math.min(num(food), LIMITS.foodPerDay * hDays),
    care: Math.min(num(care), LIMITS.carePerDay * cDays, LIMITS.carePerDay * LIMITS.careMaxDays),
    transport: Math.min(num(transport), LIMITS.transport),
    aids: Math.min(num(aids), LIMITS.aids),
    copay: num(copay),
  };
  const raw = Object.values(items).reduce((a, b) => a + b, 0);
  const total = Math.min(raw, LIMITS.medicalMax);
  const overCap = Math.max(0, raw - LIMITS.medicalMax);
  return {
    items,
    raw,
    total,
    overCap,
    disabilityLevel1: LIMITS.disabilityLevel1,
  };
}

export function depreciation({
  kind = 'car',
  months = 0,
  parts = 0,
  labor = 0,
} = {}) {
  const rate = kind === 'bike' ? 0.536 : 0.369;
  const maxYears = kind === 'bike' ? 3 : 5;
  const rawMonths = num(months);
  const ageMonths = rawMonths === 0 ? 0 : Math.ceil(rawMonths);
  const years = ageMonths / 12;
  const factor = ageMonths === 0 ? 1 : Math.max(0.1, (1 - rate) ** years);
  const partsOriginal = num(parts);
  const partsValue = Math.round(
    ageMonths === 0 ? partsOriginal : Math.max(partsOriginal * 0.1, partsOriginal * factor)
  );
  const laborUndepreciated = Math.round(num(labor));
  return {
    kind,
    rate,
    maxYears,
    ageMonths,
    years,
    factor,
    partsOriginal,
    partsValue,
    laborUndepreciated,
    amount: partsValue + laborUndepreciated,
    note: '依行政院耐用年數表定率遞減法試算（最低殘值 1/10；工資與烤漆不折舊），僅供資訊參考。',
  };
}

export function workLoss({ monthlySalary = 0, leaveDays = 0 } = {}) {
  return Math.round((num(monthlySalary) / 30) * num(leaveDays));
}

export function claim({ amount = 0, opponentFault = 0 } = {}) {
  const gross = num(amount);
  const faultPct = Math.min(100, num(opponentFault));
  const ratio = faultPct / 100;
  const net = Math.round(gross * ratio);
  return {
    gross,
    faultPct,
    ratio,
    net,
    rangeLow: Math.round(net * 0.85),
    rangeHigh: Math.round(net * 1.15),
    note: '肇責比例為使用者自行輸入假設，尚非警方初判表、車鑑會或法院認定。',
  };
}
import { addMonths, format, isAfter, parseISO, startOfMonth } from 'date-fns'
import { id } from 'date-fns/locale'
import { formatWibDateTime } from '../../lib/utils'
import type {
  DuesCategory,
  DuesHouse,
  DuesHouseRow,
  DuesPeriodRate,
  DuesSnapshot,
  DuesSummary,
  PaymentPeriodOption,
} from './types'

const currencyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

export const combinedFrom = '2027-01-01'

export function restrictionFor(data: DuesSnapshot, houseId: string, period: string) {
  if (period < combinedFrom) return undefined
  if (!data.combinedExemptIds) return 'Menunggu rapat'
  return data.combinedExemptIds.includes(houseId) ? 'Bebas iuran' : undefined
}

export function currentPeriod(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit'}).format(date) + '-01'
}

export function formatCurrency(value: number) {
  return currencyFormatter.format(value)
}

export function formatPeriod(period: string) {
  const label = format(parseISO(period), 'MMMM yyyy', { locale: id })
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}`
}

export function formatPaidAt(value: string) {
  return formatWibDateTime(value)
}

export function enumeratePeriods(from: string, through: string) {
  const periods: string[] = []
  let cursor = startOfMonth(parseISO(from))
  const end = startOfMonth(parseISO(through))

  while (!isAfter(cursor, end)) {
    periods.push(format(cursor, 'yyyy-MM-dd'))
    cursor = addMonths(cursor, 1)
  }

  return periods
}

export function getApplicableRate(
  category: DuesCategory,
  rates: DuesPeriodRate[],
  period: string,
) {
  const applicable = rates
    .filter((rate) => rate.categoryId === category.id && rate.period <= period)
    .sort((left, right) => right.period.localeCompare(left.period))[0]

  return applicable?.amount ?? category.defaultAmount
}

export function isHouseEligible(house: DuesHouse, category: DuesCategory) {
  if (house.status === 'inactive') return false
  return category.type === 'monthly_cash' || house.participatesWasteFee
}

function paymentKey(houseId: string, categoryId: string, period: string) {
  return `${houseId}:${categoryId}:${period}`
}

export function buildDuesRows(
  snapshot: DuesSnapshot,
  category: DuesCategory,
  period: string,
  asOfPeriod = currentPeriod(),
) {
  const combined = period >= combinedFrom
  if (period < category.activeFrom || (combined && category.type === 'waste')) return []

  const payments = new Map(
    snapshot.payments.map((payment) => [
      paymentKey(payment.houseId, payment.categoryId, payment.period),
      payment,
    ]),
  )
  const waste = combined ? snapshot.categories.find(c=>c.type==='waste') : undefined
  const through = combined ? format(addMonths(parseISO(asOfPeriod), -1), 'yyyy-MM-dd') : asOfPeriod
  const arrearsThrough = period < through ? period : through
  const obligationPeriods = category.type === 'monthly_cash' && arrearsThrough >= category.activeFrom
    ? enumeratePeriods(combined && category.activeFrom < combinedFrom ? combinedFrom : category.activeFrom, arrearsThrough)
    : []

  return snapshot.houses
    .filter((house) => isHouseEligible(house, category))
    .map<DuesHouseRow>((house) => {
      const payment = payments.get(paymentKey(house.id, category.id, period)) ?? null
      const restriction = restrictionFor(snapshot, house.id, period)
      const missingPeriods = restriction ? [] : obligationPeriods.filter(
        (obligationPeriod) => !payments.has(paymentKey(house.id, category.id, obligationPeriod)),
      )

      return {
        house,
        restriction,
        wasteAdvance: waste ? payments.get(paymentKey(house.id,waste.id,period))?.amount : undefined,
        expectedAmount: restriction ? 0 : getApplicableRate(category, snapshot.rates, period),
        payment,
        arrearsMonths: missingPeriods.length,
        arrearsAmount: missingPeriods.reduce(
          (total, obligationPeriod) => total + getApplicableRate(category, snapshot.rates, obligationPeriod),
          0,
        ),
      }
    })
    .sort((left, right) => left.house.houseNumber.localeCompare(
      right.house.houseNumber,
      'id',
      { numeric: true },
    ))
}

export function rowAmount(row: DuesHouseRow) {
  return (row.payment?.amount ?? row.expectedAmount) + (row.wasteAdvance ?? 0)
}

export function summarizeDues(rows: DuesHouseRow[], category: DuesCategory): DuesSummary {
  const eligible = rows.filter(row => !row.restriction)
  const paidRows = eligible.filter((row) => row.payment)
  return {
    eligibleHouses: eligible.length,
    paidHouses: paidRows.length,
    unpaidHouses: category.type === 'monthly_cash' ? eligible.length - paidRows.length : 0,
    recordedAmount: rows.reduce((total, row) => total + (row.payment?.amount ?? 0) + (row.wasteAdvance ?? 0), 0),
    arrearsAmount: category.type === 'monthly_cash'
      ? rows.reduce((total, row) => total + row.arrearsAmount, 0)
      : 0,
  }
}

export function buildPaymentPeriodOptions(
  snapshot: DuesSnapshot,
  category: DuesCategory,
  houseId: string,
  selectedPeriod: string,
): PaymentPeriodOption[] {
  const selectedDate = parseISO(selectedPeriod)
  const windowStart = format(addMonths(selectedDate, -5), 'yyyy-MM-dd')
  const windowEnd = format(addMonths(selectedDate, 6), 'yyyy-MM-dd')
  const from = category.activeFrom > windowStart ? category.activeFrom : windowStart
  const paidPeriods = new Set(
    snapshot.payments
      .filter((payment) => payment.houseId === houseId && payment.categoryId === category.id)
      .map((payment) => payment.period),
  )

  return enumeratePeriods(from, windowEnd)
    .filter(period => (period >= combinedFrom) === (selectedPeriod >= combinedFrom))
    .filter(period => period < combinedFrom || (category.type === 'monthly_cash' && !restrictionFor(snapshot, houseId, period)))
    .map((period) => ({
    period,
    label: formatPeriod(period),
    amount: getApplicableRate(category, snapshot.rates, period),
    isPaid: paidPeriods.has(period),
  }))
}

export function latestPayments(snapshot: DuesSnapshot, limit = 6) {
  return [...snapshot.payments]
    .sort((left, right) => right.paidAt.localeCompare(left.paidAt))
    .slice(0, limit)
}

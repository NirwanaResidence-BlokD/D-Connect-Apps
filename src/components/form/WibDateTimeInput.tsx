import { CalendarDays, Clock3 } from 'lucide-react'
import './wib-date-time-input.css'

type Props = {
  label: string
  value: string
  disabled?: boolean
  required?: boolean
  onChange: (value: string) => void
}

function splitValue(value: string) {
  const [date = '', time = ''] = value.split('T')
  return { date, time: time.slice(0, 5) }
}

function normalizeTime(value: string) {
  const colonParts = value.trim().split(':')
  if (colonParts.length === 2 && colonParts[0] && colonParts[1]) {
    return `${colonParts[0].replace(/\D/g, '').slice(0, 2).padStart(2, '0')}:${colonParts[1].replace(/\D/g, '').slice(0, 2).padStart(2, '0')}`
  }
  const digits = value.replace(/[^0-9]/g, '').slice(0, 4)
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits
}

function isValidTime(value: string) {
  if (!/^\d{2}:\d{2}$/.test(value)) return false
  const [hour, minute] = value.split(':').map(Number)
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59
}

export function WibDateTimeInput({ label, value, disabled = false, required = false, onChange }: Props) {
  const { date, time } = splitValue(value)
  const timeDraft = time

  function updateDate(nextDate: string) {
    if (!nextDate) {
      onChange('')
      return
    }
    const nextTime = isValidTime(timeDraft) ? timeDraft : '00:00'
    onChange(`${nextDate}T${nextTime}`)
  }

  function updateTime(rawValue: string) {
    const combinedValue = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(rawValue)
    if (combinedValue) {
      onChange(rawValue)
      return
    }

    const nextTime = normalizeTime(rawValue)
    if (date) onChange(`${date}T${nextTime}`)
  }

  return (
    <div className="wib-date-time-input">
      <div className="wib-date-time-input__control">
        <CalendarDays aria-hidden="true" size={16} />
        <input
          aria-label={`${label} tanggal`}
          disabled={disabled}
          onChange={(event) => updateDate(event.target.value)}
          required={required}
          type="date"
          value={date}
        />
      </div>
      <div className="wib-date-time-input__control wib-date-time-input__time">
        <Clock3 aria-hidden="true" size={16} />
        <input
          aria-label={label}
          autoComplete="off"
          disabled={disabled || !date}
          inputMode="numeric"
          maxLength={5}
          onChange={(event) => updateTime(event.target.value)}
          pattern={'(?:[01]\\d|2[0-3]):[0-5]\\d'}
          placeholder="HH:mm"
          required={required}
          type="text"
          value={timeDraft}
        />
        <span className="wib-date-time-input__zone">WIB</span>
      </div>
      <span className="wib-date-time-input__hint">WIB (GMT+7) · format 24 jam</span>
    </div>
  )
}

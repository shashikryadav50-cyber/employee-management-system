/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Calculates attendance periods, hours, and policy outcomes.
 */
export const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000

function getLocalParts(value, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value)
  return Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]))
}

export function isValidDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

export function getDateKey(value, timeZone) {
  const parts = getLocalParts(value, timeZone)
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function addCalendarDays(dateKey, numberOfDays) {
  const date = new Date(`${dateKey}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + numberOfDays)
  return date.toISOString().slice(0, 10)
}

export function getMonthDateRange(year, month) {
  const start = `${year}-${String(month).padStart(2, '0')}-01`
  const endDate = new Date(Date.UTC(year, month, 0))
  return { start, end: endDate.toISOString().slice(0, 10) }
}

export function localDateTimeToUtc(dateKey, time, timeZone) {
  if (!isValidDateKey(dateKey) || typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new TypeError('A valid local date and HH:mm time are required.')
  }
  const [year, month, day] = dateKey.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const desired = Date.UTC(year, month - 1, day, hour, minute)
  let candidate = desired
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = getLocalParts(new Date(candidate), timeZone)
    const represented = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    )
    candidate += desired - represented
  }
  const result = new Date(candidate)
  const parts = getLocalParts(result, timeZone)
  if (
    parts.year !== String(year).padStart(4, '0')
    || parts.month !== String(month).padStart(2, '0')
    || parts.day !== String(day).padStart(2, '0')
    || parts.hour !== String(hour).padStart(2, '0')
    || parts.minute !== String(minute).padStart(2, '0')
  ) {
    throw new TypeError('The selected local time does not exist in the organization timezone.')
  }
  return result
}

export function formatLocalTime(value, timeZone) {
  if (!value) return null
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value))
}

export function getAttendanceStatus(workDurationMinutes, policy, hasApprovedLeave = false, isHoliday = false) {
  if (isHoliday) return 'Holiday'
  if (hasApprovedLeave) return 'On Leave'
  if (workDurationMinutes >= policy.fullDayThresholdMinutes) return 'Present'
  if (workDurationMinutes >= policy.halfDayThresholdMinutes) return 'Half Day'
  return 'Absent'
}

export function getAttendanceMetrics(checkIn, checkOut, dateKey, policy) {
  const checkInDate = new Date(checkIn)
  const checkOutDate = checkOut ? new Date(checkOut) : null
  if (Number.isNaN(checkInDate.valueOf()) || (checkOutDate && Number.isNaN(checkOutDate.valueOf()))) {
    throw new TypeError('Attendance timestamps must be valid.')
  }
  if (checkOutDate && checkOutDate <= checkInDate) {
    throw new TypeError('Check-out must be later than check-in.')
  }
  const workDurationMinutes = checkOutDate
    ? Math.floor((checkOutDate.getTime() - checkInDate.getTime()) / 60000)
    : 0
  let lateMinutes = 0
  if (policy.lateArrivalEnabled && policy.officeStartTime) {
    const start = localDateTimeToUtc(
      dateKey,
      policy.officeStartTime,
      policy.organizationTimeZone,
    ).getTime() + policy.gracePeriodMinutes * 60000
    lateMinutes = Math.max(0, Math.floor((checkInDate.getTime() - start) / 60000))
  }
  let overtimeMinutes = 0
  if (checkOutDate && policy.overtimeEnabled && policy.officeEndTime) {
    const end = localDateTimeToUtc(dateKey, policy.officeEndTime, policy.organizationTimeZone).getTime()
    overtimeMinutes = Math.max(0, Math.floor((checkOutDate.getTime() - end) / 60000))
  }
  return { workDurationMinutes, lateMinutes, overtimeMinutes }
}

export function isConfiguredHoliday(dateKey, policy) {
  return policy.holidays.some((holiday) => holiday.date === dateKey)
}

export function isWeeklyOff(dateKey, policy) {
  const day = new Date(`${dateKey}T00:00:00.000Z`).getUTCDay()
  return policy.weeklyOffDays.includes(day)
}

export function isWorkday(dateKey, policy) {
  return !isWeeklyOff(dateKey, policy) && !isConfiguredHoliday(dateKey, policy)
}

export function getDateKeys(start, end) {
  const dates = []
  for (let dateKey = start; dateKey <= end; dateKey = addCalendarDays(dateKey, 1)) {
    dates.push(dateKey)
  }
  return dates
}

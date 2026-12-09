import assert from 'node:assert/strict'
import test from 'node:test'
import Attendance from '../models/Attendance.js'
import AttendancePolicy from '../models/AttendancePolicy.js'
import {
  getAttendanceMetrics,
  getAttendanceStatus,
  getDateKey,
  getDateKeys,
  isConfiguredHoliday,
  isValidDateKey,
  isWorkday,
  localDateTimeToUtc,
} from '../services/attendanceCalculator.js'

const policy = {
  organizationTimeZone: 'Asia/Kolkata',
  officeStartTime: '09:00',
  officeEndTime: '17:00',
  gracePeriodMinutes: 10,
  halfDayThresholdMinutes: 240,
  fullDayThresholdMinutes: 480,
  lateArrivalEnabled: true,
  overtimeEnabled: true,
  weeklyOffDays: [0, 6],
  holidays: [{ date: '2026-01-26', name: 'Holiday' }],
}

test('calendar dates and local time conversions honor the configured timezone', () => {
  assert.equal(isValidDateKey('2026-02-28'), true)
  assert.equal(isValidDateKey('2026-02-30'), false)
  assert.equal(getDateKey(new Date('2026-01-01T19:00:00.000Z'), 'Asia/Kolkata'), '2026-01-02')
  assert.equal(localDateTimeToUtc('2026-01-02', '09:00', 'Asia/Kolkata').toISOString(), '2026-01-02T03:30:00.000Z')
  assert.deepEqual(getDateKeys('2026-01-30', '2026-02-01'), ['2026-01-30', '2026-01-31', '2026-02-01'])
})

test('nonexistent daylight-saving local times are rejected', () => {
  assert.throws(
    () => localDateTimeToUtc('2026-03-08', '02:30', 'America/New_York'),
    /does not exist/,
  )
})

test('attendance duration, grace period, overtime, and thresholds are calculated on the server', () => {
  const checkIn = localDateTimeToUtc('2026-01-05', '09:20', policy.organizationTimeZone)
  const checkOut = localDateTimeToUtc('2026-01-05', '17:30', policy.organizationTimeZone)
  const metrics = getAttendanceMetrics(checkIn, checkOut, '2026-01-05', policy)
  assert.deepEqual(metrics, { workDurationMinutes: 490, lateMinutes: 10, overtimeMinutes: 30 })
  assert.equal(getAttendanceStatus(metrics.workDurationMinutes, policy), 'Present')
  assert.equal(getAttendanceStatus(300, policy), 'Half Day')
  assert.equal(getAttendanceStatus(90, policy), 'Absent')
  assert.equal(getAttendanceStatus(90, policy, true), 'On Leave')
  assert.equal(getAttendanceStatus(90, policy, false, true), 'Holiday')
  assert.throws(() => getAttendanceMetrics(checkOut, checkIn, '2026-01-05', policy), /later than check-in/)
})

test('weekly offs and configured holidays are not normal working days', () => {
  assert.equal(isConfiguredHoliday('2026-01-26', policy), true)
  assert.equal(isWorkday('2026-01-26', policy), false)
  assert.equal(isWorkday('2026-01-25', policy), false)
  assert.equal(isWorkday('2026-01-27', policy), true)
})

test('attendance schema enforces one employee/date record and valid checkout order', async () => {
  const indexes = Attendance.schema.indexes()
  assert.ok(indexes.some(([keys, options]) => (
    keys.employee === 1 && keys.date === 1 && options.unique === true
  )))
  const checkIn = new Date('2026-01-01T10:00:00.000Z')
  const record = new Attendance({
    employee: '507f1f77bcf86cd799439011',
    date: '2026-01-01',
    timeZone: 'UTC',
    checkIn,
    checkOut: new Date('2026-01-01T09:00:00.000Z'),
    status: 'Present',
    source: 'Self',
    createdBy: '507f1f77bcf86cd799439012',
    updatedBy: '507f1f77bcf86cd799439012',
  })
  await assert.rejects(record.validate(), (error) => Boolean(error.errors.checkOut))
})

test('attendance policy validates thresholds and starts with configurable weekend days', async () => {
  const defaults = new AttendancePolicy()
  assert.deepEqual(defaults.weeklyOffDays, [0, 6])
  const invalid = new AttendancePolicy({
    organizationTimeZone: 'UTC',
    halfDayThresholdMinutes: 480,
    fullDayThresholdMinutes: 480,
  })
  await assert.rejects(invalid.validate(), (error) => Boolean(error.errors.fullDayThresholdMinutes))
})

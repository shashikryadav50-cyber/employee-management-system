import { CalendarCheck2, Clock3, Coffee, Timer, UserCheck } from 'lucide-react'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'

function formatHours(minutes = 0) {
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return `${hours}h ${remainingMinutes}m`
}

export default function AttendanceSummaryCards({ summary }) {
  const cards = [
    { label: 'Present days', value: summary.presentDays || 0, description: 'Full-day attendance', icon: UserCheck, tone: 'green' },
    { label: 'Half days', value: summary.halfDays || 0, description: 'Attendance below full-day threshold', icon: CalendarCheck2, tone: 'amber' },
    { label: 'Approved leave', value: summary.approvedLeaveDays || 0, description: 'Approved leave on working days', icon: Coffee, tone: 'blue' },
    { label: 'Working hours', value: formatHours(summary.totalWorkingMinutes), description: 'Recorded time this month', icon: Clock3, tone: 'blue' },
    { label: 'Late arrivals', value: summary.lateArrivals || 0, description: 'Arrivals beyond the configured grace period', icon: Timer, tone: 'amber' },
  ]
  return (
    <section aria-label="Monthly attendance summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((card) => <DashboardStatCard key={card.label} {...card} />)}
    </section>
  )
}

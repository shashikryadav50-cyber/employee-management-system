const PAID_LEAVE_TYPES = [
  { leaveType: 'Annual', description: 'Annual leave' },
  { leaveType: 'Sick', description: 'Sick leave' },
  { leaveType: 'Casual', description: 'Casual leave' },
]

export default function LeaveBalanceCards({ balance }) {
  return (
    <section aria-label="Leave balance" className="mb-7">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Leave balance</h2>
          <p className="text-sm text-slate-500">Calendar year {balance.year} · approved leave only</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {PAID_LEAVE_TYPES.map(({ leaveType, description }) => {
          const item = balance.balances[leaveType]
          return (
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={leaveType}>
              <p className="text-sm font-medium text-slate-500">{description}</p>
              <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
                {item.remainingDays}
                <span className="ml-1 text-sm font-medium text-slate-500">days remaining</span>
              </p>
              <p className="mt-3 text-xs text-slate-500">
                {item.usedDays} used of {item.allocatedDays} allocated
              </p>
            </article>
          )
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Unpaid leave has no allocation and does not deduct from paid leave balances.
      </p>
    </section>
  )
}

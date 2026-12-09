import Employee from '../models/Employee.js'

export async function getDashboardStats(_request, response) {
  const [employeeCounts] = await Employee.aggregate([
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        active: { $sum: { $cond: [{ $eq: ['$employmentStatus', 'Active'] }, 1, 0] } },
        inactive: { $sum: { $cond: [{ $ne: ['$employmentStatus', 'Active'] }, 1, 0] } },
      },
    },
    { $project: { _id: 0, total: 1, active: 1, inactive: 1 } },
  ])

  return response.status(200).json({
    success: true,
    data: {
      employees: employeeCounts || { total: 0, active: 0, inactive: 0 },
    },
    message: 'Dashboard statistics loaded.',
  })
}

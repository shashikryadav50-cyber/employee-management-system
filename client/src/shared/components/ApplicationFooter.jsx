/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Ownership footer for authenticated application pages.
 */
const PORTFOLIO_URL = 'https://shashikryadav50-cyber.github.io/Shashi-Portfolio/'

export default function ApplicationFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 text-center text-xs text-slate-500 sm:flex-row sm:text-left">
        <p>© 2026 Shashi Kumar. All Rights Reserved.</p>
        <p>
          Designed &amp; Developed by{' '}
          <a
            className="font-medium text-slate-600 hover:text-brand-700 hover:underline"
            href={PORTFOLIO_URL}
            rel="noopener noreferrer"
            target="_blank"
          >
            Shashi Kumar
          </a>
        </p>
        <a
          className="font-medium text-brand-700 hover:text-brand-600 hover:underline"
          href={PORTFOLIO_URL}
          rel="noopener noreferrer"
          target="_blank"
        >
          Portfolio
        </a>
      </div>
    </footer>
  )
}

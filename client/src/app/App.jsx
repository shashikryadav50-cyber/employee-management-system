/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Composes application authentication and browser routing providers.
 */
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '../shared/context/AuthContext.jsx'
import AppRoutes from './routes/AppRoutes.jsx'

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
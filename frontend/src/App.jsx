import { useEffect } from 'react'
import AppRoutes from './routes/AppRoutes'
import ErrorBoundary from './components/ErrorBoundary'
import { FeedbackProvider } from './context/FeedbackContext'
import { getBackendBaseUrl } from './utils/mediaUrl'
import { checkSessionValidity, clearSession, touchSessionActivity } from './utils/sessionManager'
import './assets/styles/FeedbackAndExtras.css'
import './App.css'

function App() {
  useEffect(() => {
    const backendUrl = getBackendBaseUrl().replace(/\/+$/, '');
    const pingHealth = () => {
      fetch(`${backendUrl}/health`).catch(() => {});
    };
    pingHealth();
    const interval = setInterval(pingHealth, 4 * 60 * 1000); // Ping every 4 minutes to keep backend awake
    return () => clearInterval(interval);
  }, []);

  // Automatic Session Expiry & Inactivity Auto-Logout Monitor
  useEffect(() => {
    const enforceSession = () => {
      const result = checkSessionValidity();
      if (!result.valid && result.authenticated) {
        clearSession();
        if (window.showToast) {
          window.showToast(
            result.reason || "Your session has expired. Please sign in again.",
            "warning",
            { title: "Session Expired", duration: 5000 }
          );
        }
        const currentPath = window.location.pathname;
        if (currentPath !== '/' && currentPath !== '/signin' && currentPath !== '/signup') {
          if (window.navigateTo) {
            window.navigateTo('/signin');
          } else {
            window.location.href = '/signin';
          }
        }
      }
    };

    const handleActivity = () => {
      touchSessionActivity();
    };

    enforceSession();
    const sessionInterval = setInterval(enforceSession, 20000); // Check every 20 seconds

    window.addEventListener('click', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    window.addEventListener('mousemove', handleActivity, { passive: true });
    window.addEventListener('touchstart', handleActivity, { passive: true });
    window.addEventListener('focus', enforceSession);

    return () => {
      clearInterval(sessionInterval);
      window.removeEventListener('click', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('focus', enforceSession);
    };
  }, []);

  return (
    <ErrorBoundary>
      <FeedbackProvider>
        <AppRoutes />
      </FeedbackProvider>
    </ErrorBoundary>
  )
}

export default App

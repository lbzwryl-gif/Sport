import { BrowserRouter } from 'react-router';
import { ToastProvider } from '../design/ui';
import { UpdatePrompt } from '../pwa/UpdatePrompt';
import { ErrorBoundary } from './ErrorBoundary';
import { Gate } from './Gate';

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
        <UpdatePrompt />
      </ToastProvider>
    </ErrorBoundary>
  );
}

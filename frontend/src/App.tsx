import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { onSessionEnd } from './api/axiosClient';
import { AuthProvider } from './context/AuthContext';
import { Look } from './context/Look';
import { ToastProvider } from './context/ToastContext';
import { AppRoutes } from './routes/AppRoutes';
import { forgetOpenOrder } from './utils/openOrder';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Removes the data of the last user, and stops its waiting repeats, before someone else signs in.
onSessionEnd(() => {
  queryClient.clear();
  forgetOpenOrder();
});

export function App() {
  // This kind of router can also stop a page with unsaved work from being left. See useLeaveQuestion.
  const [router] = useState(() => createBrowserRouter([{ path: '*', element: <AppRoutes /> }]));
  return (
    <Look>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </Look>
  );
}

export default App;

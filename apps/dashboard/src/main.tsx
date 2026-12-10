import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import './index.css';
import { App } from './App';
import { refreshSession } from './api/session';
import { store } from './app/store';

// Ask the API whether this browser is still logged in (the refresh cookie). It starts here,
// outside React, so it runs exactly once even though StrictMode renders components twice.
// Until it finishes the route guards show "Checking your session…".
void refreshSession(store.dispatch);

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

createRoot(container).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);

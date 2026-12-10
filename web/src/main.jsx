import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import DebugAdmin from './DebugAdmin.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(location.pathname.replace(/\/$/, '').endsWith('/admin') ? <DebugAdmin/> : <App/>);

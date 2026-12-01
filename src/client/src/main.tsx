import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import PrintJobView from './components/print/PrintJobView.tsx'
import './index.css'

// /?printJob=TOKEN is opened only by the server's headless browser to render a PDF.
const printJob = new URLSearchParams(window.location.search).get('printJob')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {printJob ? <PrintJobView token={printJob} /> : <App />}
  </React.StrictMode>,
)

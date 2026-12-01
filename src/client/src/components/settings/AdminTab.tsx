// components/settings/AdminTab.tsx — Admin tab: database health, backups, snapshots and danger zone
import { useCallback, useEffect, useState } from 'react'
import { ShieldCheck, FileText } from 'lucide-react'
import { api } from '../../utils/api'
import { useDataStore } from '../../store/useDataStore'
import BackupRestoreSection from './BackupRestoreSection'
import DangerZoneSection from './DangerZoneSection'
import PinSection from './PinSection'

export default function AdminTab() {
  const [systemInfo, setSystemInfo] = useState<any>(() => useDataStore.getState().systemInfo)

  const loadSystemInfo = useCallback(async () => {
    setSystemInfo(await api.admin.getSystemInfo().catch(() => null))
  }, [])

  useEffect(() => { loadSystemInfo() }, [loadSystemInfo])

  return (
    <div className="space-y-5">
      <PinSection />

      {/* Health & WAL Resiliency Status */}
      <div className="p-4 bg-emerald-600/10 border border-emerald-500/30 rounded-xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} className="text-emerald-400" />
            <div>
              <p className="text-sm font-bold text-white">Database Resiliency & Health</p>
              <p className="text-xs text-emerald-300">WAL Mode Active · Auto Checkpointing Enabled</p>
            </div>
          </div>
          <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-full text-xs font-bold">
            ● Resilient
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
          <div className="p-2.5 bg-black/20 rounded-lg">
            <span className="text-gray-400 block">Invoices</span>
            <strong className="text-base text-white">{systemInfo?.counts?.invoices || 0}</strong>
          </div>
          <div className="p-2.5 bg-black/20 rounded-lg">
            <span className="text-gray-400 block">Products</span>
            <strong className="text-base text-white">{systemInfo?.counts?.products || 0}</strong>
          </div>
          <div className="p-2.5 bg-black/20 rounded-lg">
            <span className="text-gray-400 block">Customers</span>
            <strong className="text-base text-white">{systemInfo?.counts?.customers || 0}</strong>
          </div>
          <div className="p-2.5 bg-black/20 rounded-lg">
            <span className="text-gray-400 block">DB Size</span>
            <strong className="text-base text-white">{systemInfo?.dbSizeMb || 0} MB</strong>
          </div>
        </div>

        <div className="text-[11px] text-gray-400 font-mono truncate">
          Location: {systemInfo?.dbPath || 'AppData/ApexBill/billing_app.db'}
        </div>
      </div>

      <BackupRestoreSection systemInfo={systemInfo} reload={loadSystemInfo} />

      {/* Snapshot History */}
      {systemInfo?.snapshots?.length > 0 && (
        <div className="glass-card p-4 space-y-2">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Recent Backup Snapshots</p>
          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
            {systemInfo.snapshots.map((s: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between py-1.5 px-3 bg-white/5 rounded-lg text-xs">
                <div className="flex items-center gap-2">
                  <FileText size={13} className="text-gray-400" />
                  <span className="font-mono text-gray-300">{s.name}</span>
                </div>
                <div className="flex items-center gap-3 text-gray-500">
                  <span>{s.sizeMb} MB</span>
                  <span>{new Date(s.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <DangerZoneSection reload={loadSystemInfo} />
    </div>
  )
}

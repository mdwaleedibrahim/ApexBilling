// components/settings/BackupRestoreSection.tsx — Backup export, snapshot, restore and backup-copy trimming
import React, { useState } from 'react'
import { Download, Upload, Camera, RefreshCw, AlertTriangle } from 'lucide-react'
import { api } from '../../utils/api'
import { useDialogStore } from '../../store/useDialogStore'

interface BackupRestoreSectionProps {
  systemInfo: any
  reload: () => Promise<void>
}

export default function BackupRestoreSection({ systemInfo, reload }: BackupRestoreSectionProps) {
  const [loading, setLoading] = useState(false)
  const [restoreMsg, setRestoreMsg] = useState({ type: '', text: '' })
  const [selectedBackupFile, setSelectedBackupFile] = useState<any>(null)

  const handleExportBackup = async () => {
    try {
      const data = await api.admin.exportBackup()
      const jsonStr = JSON.stringify(data, null, 2)
      const blob = new Blob([jsonStr], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `ApexBill_Full_Backup_${new Date().toLocaleDateString('en-CA')}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Export failed:', err)
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string)
        if (!json || (!json.data && !json.profile)) {
          setRestoreMsg({ type: 'error', text: 'Invalid backup file format' })
          return
        }
        setSelectedBackupFile(json)
        setRestoreMsg({ type: 'info', text: `Backup file validated: Contains ${json.data?.documents?.length || json.documents?.length || 0} documents.` })
      } catch (err) {
        setRestoreMsg({ type: 'error', text: 'Failed to parse JSON backup file' })
      }
    }
    reader.readAsText(file)
  }

  const handleRestore = async () => {
    if (!selectedBackupFile) return
    const ok = await useDialogStore.getState().show('WARNING: Restoring will replace current database records with the backup data. Continue?', true, 'Restore Database')
    if (!ok) return
    setLoading(true)
    try {
      await api.admin.restoreBackup(selectedBackupFile)
      setRestoreMsg({ type: 'success', text: 'System successfully restored from backup! Reloading app...' })
      setSelectedBackupFile(null)
      await reload()
      setTimeout(() => {
        window.location.reload()
      }, 1500)
    } catch (err: any) {
      setRestoreMsg({ type: 'error', text: err?.message || 'Restore failed' })
    } finally {
      setLoading(false)
    }
  }

  const handleCreateSnapshot = async () => {
    try {
      const res = await api.admin.createSnapshot()
      setRestoreMsg({ type: 'success', text: `Snapshot created: ${res.snapshot}` })
      await reload()
    } catch (err: any) {
      setRestoreMsg({ type: 'error', text: 'Snapshot creation failed' })
    }
  }

  const handleTrimBackups = async (months: number) => {
    const info = systemInfo?.backupSummary?.olderThan?.find((o: any) => o.months === months)
    if (!info?.count) return
    const ok = await useDialogStore.getState().show(
      `Delete ${info.count} backup cop${info.count === 1 ? 'y' : 'ies'} older than ${months} month${months === 1 ? '' : 's'} (${info.sizeMb} MB)?\n\nThe newest backup is always kept.`,
      true, 'Clear old backups')
    if (!ok) return
    try {
      const res = await api.admin.trimBackups(months)
      setRestoreMsg({ type: 'success', text: `Deleted ${res.deleted} old backup cop${res.deleted === 1 ? 'y' : 'ies'}, freed ${res.freedMb} MB.` })
      await reload()
    } catch {
      setRestoreMsg({ type: 'error', text: 'Could not clear old backups' })
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* 1-Click Backup Export */}
        <div className="glass-card p-4 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Download size={16} className="text-brand-400" />
              <h3 className="text-sm font-bold text-gray-100">Full System Backup</h3>
            </div>
            <p className="text-xs text-gray-400">
              Export complete database (invoices, inventory, seller profiles, settings, customers) as a standalone JSON backup file.
            </p>
          </div>
          <button
            onClick={handleExportBackup}
            className="btn-primary w-full justify-center text-xs py-2.5"
          >
            <Download size={14} /> Export Backup (.json)
          </button>
        </div>

        {/* Instant DB Snapshot */}
        <div className="glass-card p-4 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Camera size={16} className="text-amber-400" />
              <h3 className="text-sm font-bold text-gray-100">Instant DB Snapshot</h3>
            </div>
            <p className="text-xs text-gray-400">
              Create an immediate redundant copy of SQLite database file in AppData backup directory.
            </p>
          </div>
          <button
            onClick={handleCreateSnapshot}
            className="btn-secondary w-full justify-center text-xs py-2.5 !bg-amber-500/20 !text-amber-300 border border-amber-500/40 hover:!bg-amber-500/30"
          >
            <Camera size={14} /> Create Snapshot Copy
          </button>
        </div>
      </div>

      {/* Restore Section */}
      <div className="glass-card p-5 space-y-3 border-brand-500/20">
        <div className="flex items-center gap-2">
          <Upload size={18} className="text-brand-400" />
          <h3 className="text-sm font-bold text-gray-100">Restore Data & Configuration</h3>
        </div>
        <p className="text-xs text-gray-400">
          Upload a previously saved <code className="text-brand-300 bg-black/30 px-1 py-0.5 rounded">ApexBill_Full_Backup_*.json</code> file to restore all system records.
        </p>

        <div className="flex items-center gap-3">
          <input
            type="file"
            accept=".json"
            onChange={handleFileSelect}
            className="block w-full text-xs text-gray-400 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-white/10 file:text-white hover:file:bg-white/20"
          />
          {selectedBackupFile && (
            <button
              onClick={handleRestore}
              disabled={loading}
              className="btn-primary flex-shrink-0 text-xs px-4 py-2 bg-emerald-600 hover:bg-emerald-500"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              {loading ? 'Restoring…' : 'Restore Now'}
            </button>
          )}
        </div>

        {restoreMsg.text && (
          <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
            restoreMsg.type === 'error' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
            restoreMsg.type === 'success' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
            'bg-brand-500/20 text-brand-300 border border-brand-500/30'
          }`}>
            {restoreMsg.type === 'error' && <AlertTriangle size={14} />}
            <span>{restoreMsg.text}</span>
          </div>
        )}
      </div>

      {/* Backup copies: count and trimming */}
      {systemInfo?.backupSummary && (
        <div className="glass-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-gray-400">Backup copies</p>
            <p className="text-xs text-gray-500">
              {systemInfo.backupSummary.total} total · {systemInfo.backupSummary.totalSizeMb} MB
              {systemInfo.backupSummary.oldest && <> · oldest {new Date(systemInfo.backupSummary.oldest).toLocaleDateString()}</>}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {([['auto', 'Daily auto'], ['snapshot', 'Manual snapshots'], ['pre_restore', 'Before restore'], ['pre_cleanup', 'Before cleanup']] as const).map(([k, label]) => (
              <div key={k} className="p-2 bg-white/5 rounded-lg">
                <strong className="text-base text-white">{systemInfo.backupSummary.byKind?.[k] || 0}</strong>
                <p className="text-gray-500">{label}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400">Clear copies older than</span>
            {systemInfo.backupSummary.olderThan.map((o: any) => (
              <button
                key={o.months}
                onClick={() => handleTrimBackups(o.months)}
                disabled={!o.count}
                title={o.count ? `${o.count} copies, ${o.sizeMb} MB` : 'Nothing to clear'}
                className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-40"
              >
                {o.months} month{o.months === 1 ? '' : 's'} ({o.count})
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

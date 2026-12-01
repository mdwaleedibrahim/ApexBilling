// Four-digit PIN input (digits only, masked)
interface Props {
  value: string
  onChange: (v: string) => void
  label: string
  autoFocus?: boolean
  onEnter?: () => void
}

export default function PinField({ value, onChange, label, autoFocus, onEnter }: Props) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        autoFocus={autoFocus}
        value={value}
        onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
        onKeyDown={e => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter() } }}
        className="input w-full text-center font-mono text-xl tracking-[0.6em]"
        placeholder="••••"
      />
    </label>
  )
}

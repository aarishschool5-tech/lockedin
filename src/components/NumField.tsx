import { useEffect, useState } from 'react'

/** Number input that keeps its own text while typing (so unit conversion doesn't fight the cursor) */
export default function NumField({ value, onCommit, placeholder, className = '', step, dataReps }: { value: number | undefined; onCommit: (v: number | undefined) => void; placeholder?: string; className?: string; step?: number; dataReps?: string }) {
  const [txt, setTxt] = useState(value === undefined || Number.isNaN(value) ? '' : String(value))
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    if (!focus) setTxt(value === undefined || Number.isNaN(value) ? '' : String(value))
  }, [value, focus])
  return (
    <input
      type="number"
      inputMode="decimal"
      step={step}
      data-reps={dataReps}
      value={txt}
      placeholder={placeholder}
      onFocus={(e) => { setFocus(true); e.target.select() }}
      onBlur={() => setFocus(false)}
      onChange={(e) => {
        setTxt(e.target.value)
        const n = parseFloat(e.target.value)
        onCommit(Number.isNaN(n) ? undefined : n)
      }}
      className={`w-full rounded-lg bg-card2 border border-line px-1 py-2 text-center text-sm font-bold num outline-none focus:border-accent placeholder:text-zinc-600 placeholder:font-normal ${className}`}
    />
  )
}

/**
 * One of a few: buttons side by side, the chosen one filled.
 * `options`: [[value, label, title?]].
 */
export default function Segmented({ label, value, options, onChange, disabled = false, className = '' }) {
  return (
    <div role="group" aria-label={label} className={`segmented ${className}`}>
      {options.map(([key, text, title]) => (
        <button key={key} type="button" aria-pressed={key === value} disabled={disabled} title={title} onClick={() => onChange?.(key)}>{text}</button>
      ))}
    </div>
  )
}
